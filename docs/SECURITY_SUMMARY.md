# One-Page Security & Privacy Summary — The City I Remember

**Target Stack:** React + TypeScript + Vercel Edge/CDN + Supabase PostgreSQL/Auth/Storage + Cloudflare Turnstile.

## 1. Access Control & Privacy Architecture
- **Database Row Level Security (RLS)** enabled across all 13 tables (`districts`, `profiles`, `memories`, `buildings`, `media`, `memory_connections`, `saved_memories`, `reports`, `reactions`, `collections`, `collection_memories`, `moderation_actions`, `notifications`, `memory_chapters`, `tree_settings`, `city_landmarks`, `contact_requests`).
- **Anonymous Author Protection**: Public browsing queries ONLY `public.public_memories` (`security_invoker = true, security_barrier = true`), which projects `NULL` for `user_id` and author username whenever `privacy = 'anonymous'`. Edge OpenGraph endpoints (`/api/og`, `/api/memory-meta`) never accept or display author parameters.
- **Admin Privilege Isolation**: Admin rights live exclusively in `public.profiles.is_admin = true` (promoted strictly via authenticated SQL console, never an HTTP endpoint). Non-admins visiting `/admin` neither trigger client admin chunk download (`AdminModerationPage`) nor pass RLS (`public.is_admin()`).
- **Private-by-Default Media Bucket**: Uploaded photos are canvas-reencoded client-side to WebP (`processMemoryPhotograph`), stripping EXIF GPS and camera metadata, stored under random UUID filenames (`<user_id>/<uuid>.webp`) in private bucket `memory-media`, and served for anonymous stories via short-lived signed URLs from Edge Function `memory-media-url`.

## 2. Application & Transport Hardening
- **Security Headers (`vercel.json`)**: Enforces `Strict-Transport-Security`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` (camera/mic/geolocation/payment/usb disabled), and `Content-Security-Policy` with `frame-ancestors 'none'` and `object-src 'none'`.
- **Input Sanitization & Abuse Controls**: `sanitizePlainText` / `escapeHtmlForMeta` strip control chars and bidirectional overrides; PostgreSQL enforces profanity/length validation (`passes_content_check`), 5 memories/day per user, 10 reports/day per user (`enforce_report_rate_limit`), atomic creation + idempotency key (`idx_memories_user_idempotency`), and Cloudflare Turnstile (`TurnstileWidget`) gates sign-in and submissions when `VITE_TURNSTILE_SITE_KEY` is configured.
- **PII-Scrubbed Telemetry**: Client error monitoring (`src/lib/observability.ts`) strips `email`, `story`, `title`, `token`, `user_id`, JWTs, and inline emails before emitting payloads; analytics (`src/lib/analytics.ts`) is cookieless and forwards zero story content.

## 3. Secrets Checklist
- [ ] Only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` exist in frontend Vercel env vars; **`SUPABASE_SERVICE_ROLE_KEY` is NEVER placed in `VITE_*` variables, client source, or Git history**.
- [ ] `VITE_AUTO_APPROVE=false` set in Production Vercel Environment Variables.
- [ ] Supabase Auth redirect allowlist restricted to exact staging and production origins.
- [ ] Cloudflare Turnstile secret key configured in Supabase Auth / Edge verification when live.

## 4. Backups & Cascade Deletion
- **Backups**: Enable Supabase Daily Scheduled Backups (or Point-in-Time Recovery on Pro plans). Restore via Supabase Dashboard → *Database → Backups* or `pg_restore` against a staging branch before swapping production traffic.
- **Account & Memory Deletion**: `delete_own_account()` + `deleteAccountAndAllData()` deletes memories, buildings, chapters, notifications, saved items, tree settings, and removes associated files from Supabase Storage. Verified in `src/lib/__tests__/phase6.test.ts` and `supabase/tests/rls_verification_phase6.sql`.

## 5. Residual Risks
- **Moderation & Crisis Triage Delay**: With `VITE_AUTO_APPROVE=false`, stories wait until a human caretaker approves; high traffic requires staffing `/admin` queue daily. Care-flagged posts rely on volunteer review, not emergency dispatch.
- **Turnstile Key Optionality**: If `VITE_TURNSTILE_SITE_KEY` is omitted, submissions fall back to PostgreSQL daily quotas (5 memories/day, 10 reports/day) without interactive challenge UI.
- **Server-Side Storage Edge Latency**: Uploaded images belonging to deleted accounts depend on client/RPC cascade removal completion; periodic Storage orphan sweeps are recommended quarterly.
