# The City I Remember

> *"Every memory deserves a place to live."*  
> *"A city where memories never disappear."*

An interactive living isometric 3D city where every building holds a real human memory. Explore six night-lit districts plus **The Grove**, read handwritten diary stories, trace shared emotional constellations, travel across eras, and build a memory home of your own. Built without likes, follower counts, or popularity algorithms.

---

## Visual Tour *(Preview Slots)*

- **Entrance & Fog Arrival**: `[Add screenshot: docs/media/entrance.png]`
- **Six Districts & Constellation View**: `[Add screenshot: docs/media/constellation.png]`
- **Diary Story Panel & Unfinished Chapters**: `[Add screenshot: docs/media/story-panel.png]`
- **Build Your Memory Live 3D Flow**: `[Add screenshot: docs/media/create-flow.png]`

---

## Architecture

```mermaid
flowchart LR
  Visitor["Visitor Browser (React 19 + R3F / Accessible List View)"]
  PWA["PWA Shell & Offline Fallback (/sw.js + /offline.html)"]
  Edge["Vercel Edge (/api/og, /api/memory-meta, /api/sitemap)"]
  Auth["Supabase Auth + Cloudflare Turnstile"]
  DB["PostgreSQL + RLS (public_memories view masking anonymous user_id)"]
  Storage["Private 'memory-media' Bucket + memory-media-url Edge Function"]

  Visitor --> PWA
  Visitor --> Edge
  Visitor --> Auth
  Visitor --> DB
  Visitor --> Storage
  Edge --> DB
```

---

## Tech Stack

- **Frontend**: React 19, TypeScript 5.9, Vite 8, Tailwind CSS 4, TanStack Query
- **3D & Motion**: Three.js, React Three Fiber (`@react-three/fiber`), `@react-three/drei`, GSAP, Framer Motion
- **Backend & Security**: Supabase (Auth, PostgreSQL with Row Level Security, Storage, Edge Functions), Cloudflare Turnstile
- **Deployment & SEO**: Vercel Edge Functions (`/api/og`, `/api/memory-meta`, `/api/sitemap`), Security Headers (CSP/HSTS/Permissions-Policy)
- **Testing & QA**: Vitest, `axe-core` (WCAG 2.2 AA), Playwright E2E, GitHub Actions CI

---

## Folder Structure

```text
├── api/                         # Vercel Edge endpoints (og SVG cards, memory-meta SSR tags, sitemap)
├── docs/                        # Phase 6 Audit Report, Security Summary, Launch Checklist & Runbook
├── e2e/                         # Playwright end-to-end browser tests
├── public/                      # robots.txt, fallback sitemap, favicon SVG, webmanifest, offline SW
├── src/
│   ├── components/
│   │   ├── auth/                # Themed Magic Link / Google sign-in modal
│   │   ├── city/                # Lazy-loaded R3F 3D city, blueprints, instancing, constellations, tree
│   │   ├── common/              # Global/Route ErrorBoundary & styled 404/500 pages
│   │   ├── create/              # 8-step "Build Your Memory" flow with EXIF-free image upload
│   │   ├── experience/          # Entrance sequence & quiet floating HUD
│   │   ├── explore/             # Search bar, Discover drawer, Layers & Time Travel dock
│   │   ├── layout/              # Consistent legal & stewardship SiteFooter
│   │   ├── security/            # Cloudflare Turnstile verification wrapper
│   │   ├── story/               # Diary-style Story Panel with Echoes, edits, & chapters
│   │   └── views/               # Accessible List View, Archive, My Memories, Admin, Recap, Legal/Support
│   ├── config/                  # District coordinates, catalog metadata, weather presets, collections
│   ├── context/                 # URL state, WebGL fallback, camera flight, analytics & query orchestration
│   ├── data/                    # 40 original fictional seed stories & deterministic SQL generator
│   └── lib/                     # Supabase APIs, layout math, EXIF scrubber, PII-scrubbed telemetry, tests
└── supabase/
    ├── migrations/              # Ordered schema migrations 0001 through 0006
    ├── functions/               # memory-media-url Edge Function for signed URLs
    ├── tests/                   # RLS & Phase 6 index/cascade verification SQL checklists
    ├── seed.sql                 # Idempotent seed dataset + starter collections
    └── staging_reset.sql        # Safe Staging-only truncate & re-seed script
```

---

## Local Setup & Scripts

1. **Install dependencies** (`Node 20+` recommended):
   ```bash
   npm install
   ```
2. **Start development server** (runs offline immediately with the 40-story seed dataset and local preview auth):
   ```bash
   npm run dev
   ```
   *(In local preview mode without Supabase env vars, signing in with any email starting with `admin`, e.g. `admin@example.com`, enables `/admin` Caretaker Studio testing.)*

| Script | Purpose |
|---|---|
| `npm run dev` | Run Vite dev server locally |
| `npm run lint` | Strict TypeScript type-check across app + edge `api/` |
| `npm test` | Run Vitest unit, RLS/privacy isolation, `axe-core` WCAG 2.2 AA & 5,000-memory stress tests |
| `npm run build` | Type-check and compile production Vite bundle |
| `npm run preview` | Serve compiled production `dist/` build locally |
| `npx playwright test` | Run Playwright E2E browser journeys |
| `npm run assets:optimize` | Dedupe, prune, resize, Meshopt/KTX2-optimize `.glb` files (backs up originals to `/assets-src`) |
| `npm run assets:textures` | Convert source PBR texture sets from `/assets-src/textures/` into 1k/2k KTX2 or WebP |
| `npm run assets:check` | Validate runtime decoders, budgets, licences (rejects NC/ND), and `CREDITS.md` coverage |

---

## Ultra Realistic Mode

The app ships with an optional **Realistic** quality tier that upgrades the procedural city with real glTF/GLB models, photographic PBR textures, and Poly Haven HDRI skies whenever assets are placed under `public/assets/`. **With an empty `public/assets/` folder, the site renders identically using the built-in procedural fallbacks with zero console errors.**

- **Quality tiers**:
  - `standard` (default on phones, low-core/Save-Data devices, or software WebGL): lightweight procedural city.
  - `realistic` (default on capable desktops with WebGL2 and ≥ 4 CPU cores; toggled via the cube icon on the left toolbar and persisted in `localStorage`).
- **How to add assets**:
  1. Download CC0 / CC-BY / Mixamo assets using the shopping list in [`docs/ASSETS.md`](docs/ASSETS.md).
  2. Drop raw source files under `/assets-src/` (git-ignored) and optimized outputs under `public/assets/` (each subfolder has its own `README.md`).
  3. Record author, source URL, licence, and attribution in [`CREDITS.md`](CREDITS.md) (also visible in-app at `/credits` via the footer **Credits** link).
  4. Run `npm run assets:textures`, `npm run assets:optimize`, and `npm run assets:check`.
- **Performance budgets**: ≤ 2 MB per model, ≤ 4 MB per texture set, ≤ 25 MB initial download, < 600 draw calls, < 1.5M visible triangles, 60 fps overhead / 45+ fps walking on desktop.
- **Licence rules**: CC0, CC-BY (with attribution), MIT/Apache-2.0 decoders, and Mixamo (in-app use only). NonCommercial (NC) and No-Derivatives (ND) licences are strictly disallowed.

---

## Environment Variables

Copy `.env.example` to `.env.local` for local customization. Never expose `SUPABASE_SERVICE_ROLE_KEY` in `VITE_*` variables or client code.

| Variable | Scope | Required | Description |
|---|---|---|---|
| `VITE_SUPABASE_URL` | Client / Edge | Prod & Staging | Supabase project URL (empty triggers local seed mode) |
| `VITE_SUPABASE_ANON_KEY` | Client / Edge | Prod & Staging | Supabase public anon key (strictly protected by RLS) |
| `VITE_AUTO_APPROVE` | Client | Yes (`false` in Prod) | `true` for instant demo approval; **`false`** in Production |
| `VITE_ADMIN_EMAILS` | Client UI hint | No | Optional UI hint; authoritative checks use `profiles.is_admin` |
| `VITE_TURNSTILE_SITE_KEY` | Client | Recommended | Cloudflare Turnstile site key for Auth & Submission |
| `VITE_SENTRY_DSN` | Client | Optional | Sentry DSN for PII-scrubbed crash reporting |
| `VITE_APP_RELEASE` | Client | Optional | Release identifier attached to error telemetry |
| `VITE_PLAUSIBLE_DOMAIN` | Client | Optional | Cookieless domain identifier for aggregate event analytics |
| `VITE_PLAUSIBLE_API` | Client | Optional | Plausible ingest endpoint |

---

## Deployment, Security & Operations

- **Audit Report (Before & After Metrics)**: [docs/PHASE6_AUDIT_REPORT.md](docs/PHASE6_AUDIT_REPORT.md)
- **One-Page Security Summary & Secrets Checklist**: [docs/SECURITY_SUMMARY.md](docs/SECURITY_SUMMARY.md)
- **Vercel + Supabase Deployment Guide, Launch Checklist & Post-Launch Runbook**: [docs/LAUNCH_AND_RUNBOOK.md](docs/LAUNCH_AND_RUNBOOK.md)

### Contribution Notes
Keep all UI free of likes, counts, streaks, or algorithmic ranking. New community PRs must pass `.github/workflows/ci.yml` (`lint`, `test`, `build`, and `playwright`).

---

## Credits & License Verification

All procedural 3D building geometry in this project (`src/components/city/buildingBlueprints.ts`) is original work authored in code — zero third-party commercial 3D assets require attribution.

| Component / Font / Package | Version / Source | Verified License | Commercial / Public Hosting Permitted |
|---|---|---|---|
| React & React DOM | `19.3.1` | MIT | Yes |
| Three.js | `0.183.2` | MIT | Yes |
| `@react-three/fiber` & `@react-three/drei` | `9.8.2` / `10.7.9` | MIT | Yes |
| `@supabase/supabase-js` & `@tanstack/react-query` | `2.120.0` / `5.108.7` | MIT | Yes |
| Framer Motion | `15.0.2` | MIT | Yes |
| Lucide Icons (`lucide-react`) | `1.89.0` | ISC | Yes |
| GSAP | `3.15.1` | Standard `"no charge"` license (`gsap.com/standard-license`) | Yes for free public web app (paid/paywalled Club plugins excluded) |
| Cormorant Garamond, Manrope, DM Sans | Google Fonts | SIL Open Font License (OFL 1.1) | Yes |

---

## Future Roadmap

1. **Embedding-Based Story Resonance**: Replace keyword/tag weights inside `src/lib/similarity.ts` (`scoreBuildingSimilarity`) and SQL `find_echo_memory` with pgvector semantic embeddings while preserving anonymity rules.
2. **Multi-Language Internationalization (i18n)**: Localize district lore, diary UI, and legal/care helpline directories cleanly across languages with RTL typography support.
3. **Native Mobile Companion**: Package the accessible reader, offline journal drafting, and gentle annual Festival notifications via Capacitor or React Native WebView.
4. **Collaborative Family Memories**: Optional invite-only shared buildings where trusted relatives contribute chapters toward a single household home.
5. **Participatory Accessibility Audits**: Commission paid usability testing sessions directly with regular NVDA, JAWS, and VoiceOver users before opening global submissions.


## New in this version: futuristic city layer

- **Neon FX** (toggle, left toolbar): bloom lighting, film grain and vignette, light-trailed drone traffic, drifting data motes, a slow radar pulse and holographic beacons over featured memories. Off by default on phones and for reduced-motion users; the choice is remembered.
- **Memory of the Day**: one public memory per day (same for everyone), marked with a taller gold beacon.
- **Guided City Tour**: visits public memories one by one every 9 seconds; stop with the button or Esc.
- **Photo Mode**: saves a PNG of the city with a caption.
- Code: `src/components/city/FuturisticLayer.tsx`, `src/components/experience/FuturisticControls.tsx`, `src/lib/futureFx.ts`.
- Dependency added: `@react-three/postprocessing`. Run `npm install` after unzipping.

## v3 additions

- **Realism:** physically based water (Fresnel sky reflection, sun glint, shoreline foam, depth tint), procedural image-based lighting, cinematic colour grading (ACES tone mapping, softer saturation, vignette), glossier roofs, and re-proportioned citizens with hip/shoulder-pivoted limbs, hands, shoes and natural clothing tones.
- **Animals you can pet:** cats and dogs in town, pigeons in the squares, cows and goats grazing in the Quiet Gardens. Tap an animal to pet it (hearts, tail wag, soft sound); tap a pigeon and the flock takes off. Code: `src/components/city/AnimalLife.tsx`, `src/lib/animalSounds.ts`.
- **Aria, the AI guide:** first-visit walkthrough with quick questions and optional voice. Add a portrait at `public/guide/aria.jpg` to replace the built-in illustration (see `public/guide/README.txt`). Code: `src/components/experience/AriaGuide.tsx`.
- **UI polish:** cleaner glass panels, minimal buttons and inputs, neon-glass tool buttons. Fonts are unchanged.
