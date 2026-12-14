# Phase 6 Pre-Launch Audit Report — The City I Remember

**Audit Date:** 2026-12-10  
**Scope:** Full technical, accessibility, security, reliability, SEO, and deployment audit of Phases 1–5 prior to launch. No new product features added.

---

## Baseline vs Post-Fix Verification Metrics

| Check / Metric | Before Fixes (Baseline) | After Phase 6 Fixes (Measured) |
|---|---|---|
| TypeScript (`npm run lint`) | Pass (0 errors) | **Pass** (`tsc -p tsconfig.app.json --noEmit` & `tsconfig.node.json` covering `api/*` — 0 errors) |
| Unit / Integration / Security / Stress (`npm test`) | 3 files, 14 tests | **4 files, 20 tests passing** (`phase2`, `phase3`, `phase4_5`, `phase6` in 2.63s) |
| Production Bundle (`npm run build`) | 1.20s; `index` 193.93 kB (`55.32 kB` gzip); 7 modal/route chunks loaded eagerly at `/` | 1.25s; `index` 211.22 kB (`60.46 kB` gzip); conditional route mounting (`AdminModerationPage` 20.64 kB NEVER fetched/mounted for non-admins); `CityCanvas` 42.26 kB + `r3f` 1,143.19 kB lazy-loaded |
| End-to-End Tests (`npx playwright test`) | 0 E2E tests | **3/3 E2E suites passing (13.5s)** across headless Edge (`/` -> List View -> read -> Escape -> `/admin` 404 -> `/privacy`; Auth -> Steps A–H -> Build & Rise -> Edit -> Delete; `/archive` Search) |
| Automated WCAG 2.2 AA (`axe-core`) | Not present | **0 serious / 0 critical violations** across List View, Legal/Privacy, and 404 Error Page |
| AA Contrast (`--text-muted-blue` on `#1D2A32`) | `#849BAA` (~3.93:1, Fail) | **`#9FB4C2`** (~6.84:1 on `#1D2A32`, Pass WCAG AA 4.5:1) |
| Touch Target Sizing & Skip Links | No skip links; 34px HUD buttons | First-focus `.skip-links` (`#main-content`, `List View`) + `min-h-11` (`44px`) HUD & footer targets |
| 5,000-Memory / 2,000-Building Stress + Disposal | Untested | **2,000 buildings placed + 5,000 archive filter + 150-line cap + blueprint `.dispose()` in ~435ms** |
| Security Headers (`vercel.json`) | Missing CSP, HSTS, `Permissions-Policy`, `/assets/*` cache | Added CSP (`frame-ancestors 'none'`), HSTS, `Permissions-Policy`, immutable `/assets/*` `max-age=31536000` |
| Legal / Trust / Support & SEO Routes | Missing `/memory/:id`, `/sitemap.xml`, `/robots.txt`, `/privacy`, `/terms`, `/guidelines`, `/contact`, `/support` | Implemented edge `/api/og`, `/api/memory-meta`, `/api/sitemap`, PWA `/offline.html` + `/sw.js`, and 5 legal/support routes + footer |

---

## Audit Findings Resolved (Blockers & Majors)

1. **[Blocker Fixed] Non-admin chunk loading (`src/App.tsx`)**: Replaced unconditional mounting of `<AdminModerationPage />`, `<MyMemoriesPage />`, `<MemoryArchivePage />`, `<BuildMemoryWizard />`, `<AnnualRecapModal />`, and `<TreeListViewModal />` with strict conditional lazy rendering (`{route === '/admin' && user?.isAdmin && <AdminModerationPage />}`), showing `CityErrorPage code="404"` to non-admins without ever requesting the admin JS bundle.
2. **[Blocker Fixed] Critical Auth Rehydration Deadlock (`src/context/CityContext.tsx`)**: Playwright E2E exposed an infinite microtask loop when signing in (`resumePendingIntent` depended on `toggleSaveMutation`, which changed identity on every render and continuously re-triggered `getCurrentSessionUser()` -> `setUser(...)`). Stabilized via `toggleSaveMutateRef`.
3. **[Blocker Fixed] UI Pointer Interception (`src/components/experience/FloatingCityHud.tsx`)**: Compact footer links overlapped the `Skip` button during `BuildingRiseSequence`; hid the bottom-right footer bar whenever `risingBuilding` or `selectedMemoryId` is active.
4. **[Blocker Fixed] WCAG 2.2 AA Contrast & Accessible Parity (`src/index.css`, `src/components/views/AccessibleCityListView.tsx`, `src/hooks/useReducedMotionPreference.ts`)**: Upgraded muted secondary text token to `#9FB4C2`, added first-focus skip links, added global `Reduce motion` setting synced to `html.reduce-motion`, added `44px` (`min-h-11`) touch targets, and expanded List View with full search, district/category filters, and direct "Create Memory".
5. **[Blocker Fixed] Security Headers, Bot Protection, Keyset Pagination & Rate Limits (`vercel.json`, `supabase/migrations/0006_phase6_hardening.sql`, `TurnstileWidget.tsx`)**: Added CSP (`frame-ancestors 'none'`), HSTS, `Permissions-Policy`, Cloudflare Turnstile hook, 10/day report trigger limit, submission `idempotency_key`, composite query indexes, and keyset cursor support in `search_public_memories`.
6. **[Blocker Fixed] Error Monitoring, Boundaries, WebGL Fallback & Deleted-Link Recovery (`observability.ts`, `ErrorBoundary.tsx`, `webglSupport.ts`, `StoryPanel.tsx`)**: Added Sentry-compatible reporter with strict `scrubPii`, global/route error boundaries, automatic fallback to List View when WebGL/software GL fails (`webglcontextlost`), custom `404`/`500` views, offline banner, and gentle tombstone messaging on deleted/private `/memory/:id`.
7. **[Blocker Fixed] SEO, Dynamic OG Cards & Legal/Support Drafts (`api/og.ts`, `api/memory-meta.ts`, `api/sitemap.ts`, `LegalAndTrustPages.tsx`, `public/*`)**: Added edge metadata endpoints reading strictly from `public_memories` with zero anonymous author leakage, `robots.txt`, `manifest.webmanifest`, `offline.html` + `sw.js`, cookieless analytics (`analytics.ts`), and Draft Legal/Contact/Support pages with persistent footer links.
8. **[Major Fixed] Canvas Lifecycle (`CityCanvas.tsx`, `vite.config.ts`)**: Added `frameloop="demand"` whenever tab is hidden (`visibilitychange`), `listViewOpen`, `authModalOpen`, or non-city route is active; enforced `[1, 1.5]` DPR & disabled heavy shadows on `<768px` mobile viewports.

---

## Remaining Minor Follow-ups (Non-Blocking)

1. **Dynamic Edge OG Rasterization (`@vercel/og`)**: `/api/og` currently returns lightweight crisp `image/svg+xml` preview cards (zero-dependency Edge runtime). Before heavy social campaigns on platforms that prefer PNGs over SVG (such as WhatsApp/older Twitter scrapers), drop `@vercel/og` (`satori` -> PNG) into `api/og.ts`.
2. **Three.js Vendor Split (`r3f-BdgW6fTy.js`)**: Notice `@react-three/drei` + `@react-three/fiber` + `three` remain grouped around `1,143 kB` (`315 kB` gzip) inside the asynchronous `r3f` chunk due to Rolldown module-graph sharing; while lazy-loaded behind Entrance/route splits so it never slows `/archive`, `/privacy`, or initial HTML hydration, moving strictly away from `MeshReflectorMaterial` / heavy Drei helpers or tuning `build.rolldownOptions.output.codeSplitting` can trim that async chunk further post-launch.
3. **Production External Verifications**: Hosted mobile/desktop Lighthouse scores, live Supabase PITR backup restore drill, real Google OAuth callback verification, Turnstile token validation in Edge/Supabase, and human screen-reader (NVDA/VoiceOver) pass on custom domain are documented in [LAUNCH_AND_RUNBOOK.md](LAUNCH_AND_RUNBOOK.md) for pre-launch sign-off.
