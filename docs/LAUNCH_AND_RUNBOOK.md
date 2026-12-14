# Deployment Guide, Launch Checklist & Post-Launch Runbook

## 1. Environment Separation (Dev / Staging / Production)
Never point Preview deployments at Production data.

| Environment | Supabase Project | Vercel Target | `VITE_AUTO_APPROVE` |
|---|---|---|---|
| Local Dev | Local preview or Dev Supabase | `npm run dev` | `true` |
| Staging / Preview | Separate **Staging** Supabase | Vercel Preview Branch | `true` or `false` (for queue QA) |
| Production | **Production** Supabase | Vercel Production (`main`) | **`false` (mandatory)** |

### Exact Vercel + Supabase Setup Steps
1. **Create two Supabase projects**: `city-staging` and `city-prod`.
2. **Run SQL migrations in order** (on both projects via SQL Editor or Supabase CLI):
   1. `supabase/migrations/0001_schema.sql`
   2. `supabase/migrations/0002_rls_and_views.sql`
   3. `supabase/migrations/0003_phase3_auth_create_storage.sql`
   4. `supabase/migrations/0004_phase4_search_collections_moderation.sql`
   5. `supabase/migrations/0005_phase5_connections_echoes_tree_recap.sql`
   6. `supabase/migrations/0006_phase6_hardening.sql`
   7. `supabase/migrations/0007_prd_v2_alignment.sql`
   8. `supabase/seed.sql` (populates the 40 canonical buildings + 4 collections safely idempotently)
   - *Rollback note*: Each migration cleanly namespaces new tables/columns/functions. Always take a snapshot backup before running `0006` on an existing project; restore from backup if rolling back schema signatures.
3. **Deploy Edge Function** (`memory-media-url`):
   ```bash
   supabase functions deploy memory-media-url
   ```
4. **Configure Supabase Auth & Storage**:
   - Under **Authentication → URL Configuration**: set Site URL to `https://<your-custom-domain>`, and add Redirect URLs: `https://<your-custom-domain>/**` and Vercel preview wildcard `https://*-<team>.vercel.app/**` on staging only.
   - Configure **Google OAuth** provider in Supabase Auth and register `https://<project-ref>.supabase.co/auth/v1/callback` in Google Cloud Console Authorized Redirect URIs.
   - Enable **Scheduled Backups** (or PITR) under **Database → Backups**.
5. **Configure Vercel Project**:
   - Import the repository in Vercel (`Framework Preset: Vite`).
   - Add **Production** env vars: `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_AUTO_APPROVE=false`, `VITE_TURNSTILE_SITE_KEY`, `VITE_SENTRY_DSN`, `VITE_APP_RELEASE`.
   - Add **Preview** env vars pointing to your **Staging** Supabase project.
   - Attach your custom domain under **Settings → Domains** (HTTPS provisions automatically via Let's Encrypt).

---

## 2. Go / No-Go Launch Checklist
- [ ] All 7 SQL migrations (`0001`–`0007`) + `seed.sql` executed cleanly on Production Supabase; `supabase/tests/rls_verification*.sql` verified.
- [ ] `VITE_AUTO_APPROVE=false` confirmed on Production Vercel env.
- [ ] At least one verified admin promoted via SQL (`update public.profiles set is_admin = true where id = '<uuid>';`).
- [ ] Legal placeholders replaced in `src/components/views/LegalAndTrustPages.tsx` (`[OPERATOR_NAME]`, `[PRIVACY_CONTACT_EMAIL]`, `[STEWARD_CONTACT_EMAIL]`, `[JURISDICTION_STATE_OR_COUNTRY]`) after counsel review.
- [ ] Accurate local helplines configured in `src/config/collectionsConfig.ts` (`CARE_HELPLINES`).
- [ ] Automated CI workflow (`.github/workflows/ci.yml`) green on `main`: `lint`, `vitest` (unit + axe + stress), `build`, Playwright E2E.
- [ ] Custom domain HTTPS live, `/robots.txt` and `/sitemap.xml` returning HTTP 200, and `/memory/<id>` OG metadata verified.
- [ ] Manual screen-reader & Lighthouse pass completed on live production URL (see Section 4).

---

## 3. Post-Launch Runbook

### A. Make Yourself or a Steward an Admin
Run in Supabase SQL Editor (never expose as a web route):
```sql
update public.profiles
set is_admin = true
where id = '<user-uuid-from-auth-users>';
```

### B. Approve, Redact, or Reject Content (`/admin`)
- Sign in with an admin account and visit `/admin` (Keyboard shortcuts: `J`/`K` navigate, `A` approve, `R` reject, `F` feature).
- **Approve**: Non-harmful human memories.
- **Edit-to-redact**: Mask accidental full names, street addresses, or phone numbers before approving.
- **Reject**: Spam, harassment, graphic violence, or non-consensual content—pick a preset reason and write a calm explanation.
- **Care Flag**: When a memory signals distress, click **Flag for care** rather than rejecting silently so private crisis resources appear gently to the author.

### C. Handle Reports & Content Removal (`/contact`)
- Review **Reports** tab in `/admin`; select **Hide** immediately for urgent harm/privacy complaints (`status = 'hidden'`), then inspect `public.contact_requests` in SQL/dashboard for external takedowns.

### D. Rotate Secrets
1. Rotate Supabase anon/service keys under **Supabase → Project Settings → API**, Cloudflare Turnstile keys, or Sentry DSN.
2. Update Vercel Environment Variables cleanly (`Production` & `Preview`), then trigger **Redeploy** so fresh builds adopt the new public keys (`VITE_*`).
3. Edge Function secrets update immediately via `supabase secrets set ...`.

### E. Restore a Backup & Reset Staging
- **Production Restore**: Open **Supabase Dashboard → Database → Backups**, choose timestamp prior to incident, restore to new branch first to verify row counts, then promote.
- **Reset Staging**: Run `supabase/staging_reset.sql` followed by `supabase/seed.sql` in Staging SQL Editor.

### F. Reading Error & Analytics Dashboards
- **Sentry**: Filter by `release` (`VITE_APP_RELEASE`) and `route`. Confirm `story`, `title`, and `email` appear strictly as `[redacted]`.
- **Cookieless Analytics**: Monitor `entered_city`, `opened_memory`, `started_create`, and `finished_create` drop-offs in Plausible (no individual user IDs or memory prose stored).

---

## 4. Manual Screen Reader Pass Script (NVDA / VoiceOver Verification)
Run on live deployment prior to marketing announcement:
1. **Browse (`/` → Skip Link)**: Press `Tab` once on initial load; confirm `"Skip to main content"` and `"Open accessible List View"` receive high-contrast gold focus outline. Activate `"Open accessible List View"` without touching mouse.
2. **Search & Read**: Tab into search input (`Search title, year, or feeling`), type `"school"`, verify live region announces filtered count, open story button, verify focus moves into Diary Sheet (`role="dialog"`), read heading + story, press `Escape`, confirm focus returns cleanly.
3. **Sign-in & Create**: Open `"Create Memory"`, sign in via dialog (verify errors announce via `aria-live`), advance steps A–H with `Tab`/`Enter`/`Arrow` controls, confirm `Build it` announcement cleanly announces status.
4. **Delete**: Open **My Memories**, trigger Delete on created test memory, confirm in-theme modal focus trap works and removal leaves clean state.
