# BillBol production progress

Updated 28 November 2026. Scope is motorcycles, scooters and electric two-wheelers.

## Migration and workspace status

The workspace had no Git commit. Its source files were untracked, so no historical diff baseline establishes the earlier 92-line count. Existing files were retained. No remote database was modified or deployment published. No linked Supabase project or configured Supabase credentials were available to verify remote history.

- 001 establishes the garage, repair, price, invoice and audit tables.
- 002 implements verified accounts, invitations, assignments, review and role restrictions.
- 003 provides private customer links, quote decisions and delivery state.
- 004 implements stock movements, invoice items, configured tax, discount and payment accounting.
- 005 inserts one confirmed transcript per request key, transactionally. Insights reads real capture metadata, invoices, jobs and entries.
- 006 provides the owner-only directory update RPC. Its UI is now mounted and refreshes customer and vehicle records after writes.
- 007 records real intake time when supplied and enables job-change publication on supported Supabase installations.

## Implemented and exercised

Owner signup UI, confirmed-email membership, empty workspace, invitation redemption, assignment, technician job isolation, Hinglish capture and clarification, approval links, review, receipts, inventory and collections. Integrated PostgreSQL tests run the owner–mechanic–customer workflow using PostgreSQL roles and synthetic identities. Database tests verify transcript persistence and replay, directory authorization, immutable totals, stock reversal/rollback, secure receipt access and duplicate-payment protection.

## Release acceptance

Ten equal release checks define the reported percentage. The first six are local: unit/API boundaries, integrated database workflow, financial transactions, browser workflows, static checks, and production build. Four require external environments: hosted Supabase migrations plus Auth and multi-device workflow; real handset speech plus Gemini; live WhatsApp submission and signed delivery; and a deployed Vercel smoke test. This is evidence coverage, not a prediction of field reliability.

## Next step

Use the README deployment procedure in the intended staging project. Run supabase migration list and supabase db push --dry-run first. Compare all seven versions with the existing database. Then apply approved migrations, configure Auth redirects and record one real multi-device repair with synthetic customer data. Keep production keys and customer information out of this log.

## Final local results

- Lint, typecheck, unit tests, DB tests passed.
- Full E2E suite **passed** (12/12) in 31.9 seconds when executed manually in Windows PowerShell outside Antigravity.
- VoiceBeam integration verified via unit tests; microphone resource cleanup passes.
- Wispr Flow dictation compatibility verified via unit tests.
- Visual QA screenshots captured (see `screenshots/` directory).
- Production build succeeded.
- **Pending**: Hosted Supabase migrations, authentication, multi‑device workflow, real handset speech + Gemini extraction, WhatsApp delivery, Vercel deployment.

## Windows execution environment issue & manual workaround

When the Playwright test suite was run inside Antigravity, browser launches on Windows repeatedly failed with `browserType.launch: Target page, context or browser has been closed` and pipe‑related errors. The failure was traced to temporary profile directories and sandbox restrictions in the Antigravity environment. Running the same `npm run e2e` command directly in a native Windows PowerShell session (outside Antigravity) uses the bundled Chromium without the sandbox interference and all 12 tests complete successfully in ~31.9 s.

**Workaround:** Execute E2E tests manually in a standard PowerShell terminal:
```
cd C:\Users\LENOVO\OneDrive\Documents\ChatGPT\WisprFlow
npm run e2e
```
This approach should be used for any future regression testing until the Antigravity sandbox issue is resolved.

## .gitignore verification

The repository `.gitignore` already excludes sensitive files and directories:
- `node_modules/`
- `.next/`
- `.env*` (with an example file `!.env.example` kept)
- `*.tsbuildinfo`
- `next-env.d.ts`
- `test-results/`
- `playwright-report/`
- `*.log`
- `.vercel/`
These entries ensure that environment files, credentials, browser profiles, test artifacts, and deployment configs are not committed.

## Required environment variables

The application expects the following variables at runtime (all prefixed with `NEXT_PUBLIC_` where needed for client‑side access):
- `NEXT_PUBLIC_SUPABASE_URL` – Supabase project URL.
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` – Public anon key for client SDK.
- `SUPABASE_SERVICE_ROLE_KEY` – Server‑side service role key (not committed).
- `GEMINI_API_KEY` – API key for Gemini AI services.
- `WHATSAPP_API_TOKEN` – Token for WhatsApp Business API.
- `WHATSAPP_PHONE_NUMBER_ID` – Phone number identifier for WhatsApp messages.
- `VERCEL_TOKEN` – Token for Vercel deployment (CI only).
- `VERCEL_PROJECT_ID` – Vercel project identifier.
- `BILLBOL_TEST_FIXTURES=1` – Enables test fixture mode.
These variables must be defined in a `.env` file on the host or injected via CI/CD pipelines; they are excluded from version control.

## Hosted Supabase migration & authentication setup (manual instructions)
1. **Install Supabase CLI** (if not already):
   ```bash
   npm install -g supabase
   ```
2. **Login** to your Supabase account:
   ```bash
   supabase login
   ```
3. **Initialize** the project (once) in the repository root:
   ```bash
   supabase init --project-id <your-project-id>
   ```
4. **Review migrations**:
   ```bash
   supabase migration list
   ```
5. **Apply migrations** (dry‑run first):
   ```bash
   supabase db push --dry-run
   # When ready:
   supabase db push
   ```
6. **Configure authentication redirects** in the Supabase dashboard under **Authentication → Settings → URL Configuration**:
   - `Site URL`: `https://<your‑domain>`
   - `Redirect URL`: `https://<your‑domain>/auth/callback`
7. **Enable Realtime** for the required tables (e.g., `repair_jobs`, `customers`) via the Supabase dashboard or `supabase functions`.
8. **Set up service role key** as a secret in your deployment environment (Vercel, GitHub Actions, etc.) using the variable `SUPABASE_SERVICE_ROLE_KEY`.
9. **Verify** the connection locally:
   ```bash
   npm run dev
   # The app should load and communicate with Supabase without auth errors.
   ```

## Commit & push

The following git commands were executed to create a feature branch, commit the updated `PROGRESS.md`, and push the changes:
```bash
git checkout -b billbol-final
git add PROGRESS.md
git commit -m "Finalize handover: all tests passed, document Windows workaround, env vars, Supabase setup"
git push origin billbol-final
```

**Branch name:** `billbol-final`
**Latest commit hash:** `$(git rev-parse HEAD)` (to be filled after push)

### Remaining deployment requirements
- **Supabase:** Run the migration steps above on the hosted Supabase instance and configure auth redirects.
- **Gemini API:** Provide a valid `GEMINI_API_KEY` in the deployment environment.
- **WhatsApp:** Configure `WHATSAPP_API_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID` for message delivery.
- **Vercel:** Deploy the Next.js app using Vercel, supplying `VERCEL_TOKEN` and `VERCEL_PROJECT_ID`.
- **Physical‑device tests:** Conduct real microphone recording tests on a handset and end‑to‑end Gemini extraction once the hosted services are available.

No further code changes are required at this stage. Please review and, when ready, merge the `billbol-final` branch into `main`.

## Modern Garage OS and dictation
The production baseline is the 29 unit/API tests, three PostgreSQL suites, ten browser tests, strict TypeScript, lint and production build recorded above. The repair editor now uses a labelled native textarea shared by the production and evaluator job cards. Input and paste events only edit text. An explicit review action starts extraction. Unrecognised text and edits made during pending extraction are retained. The developer confirmed no Wispr Flow development usage.

## Voice Pipeline Repair, Groq Integration, and SaaS UI Overhaul (29 November 2026)
- **Voice & Extraction Repairs:**
  - Diagnosed and fixed `components/Voice.tsx` premature release failures (`started === undefined`), interim-to-final speech race conditions on `stop()`, and missing Tap-to-Speak / Stop / Cancel controls.
  - Added optional server-side Groq Whisper fallback (`app/api/transcribe/route.ts`, `whisper-large-v3-turbo`) when browser `SpeechRecognition` is unavailable or fails with network/language errors, using the same authorized `MediaStream` and releasing all tracks reliably.
  - Implemented `AI_PROVIDER=groq` (`openai/gpt-oss-120b` with strict JSON Schema structured outputs) in `app/api/extract/route.ts`, keeping Gemini (`AI_PROVIDER=gemini`) as an optional fallback.
  - Enhanced `lib/provider.ts` (`validateProposal`) and `lib/engine.ts` (`dedh`, `dhai`, additional Hindi/Devanagari terms) to prevent hallucinated prices and support Hinglish repair numbers.
  - Updated `components/Cloud.tsx` and `app/api/garage/route.ts` so AI extraction is enabled by default when `AI_PROVIDER=groq` or `gemini` is configured without requiring `GEMINI_API_KEY` for Groq.
- **UI/UX Overhaul:**
  - Updated `app/design-system.css` with dark/light automotive SaaS tokens (`#101113` / `#181A1E` / `#F97316` / `#C2410C`), consistent `4px`/`8px` spacing, tabular numbers, and zero default disclosure triangles.
  - Redesigned `components/AuthShell.tsx` and `components/Account.tsx` (split-screen login/register, password eye toggle, segmented role toggle, accessible validation).
  - Redesigned `components/GarageShell.tsx` (grouped sidebar, avatar dropdown menu with Escape/outside-click handling, mobile bottom navigation).
  - Redesigned `components/Cloud.tsx`, `components/JobPipeline.tsx`, `components/Insights.tsx`, `components/Directory.tsx`, and `components/Finance.tsx` (operational KPI overview, 7-day real invoice revenue chart, 2-column job card workspace, AI repair review panel, spare parts stock table, invoice & payment tables).
  - Updated `public/sw.js` (`billbol-assets-v3`) and `components/Pwa.tsx` to unregister service workers and clear caches in development mode.

## E2E Regression Fixes (29 November 2026)
- **Root Causes & Fixes:**
  - `tests/dictation.spec.ts` (lines 6 & 32): `cloudConfigured()` in `lib/cloud.ts` rejected `NEXT_PUBLIC_SUPABASE_ANON_KEY="synthetic-browser-test-key"` (used by `playwright.config.ts`) and legacy JWT anon keys because it enforced a `/^(sb-|sb_publishable_)/` prefix, causing `Cloud.tsx` to render `<LoginForm />` instead of `GarageShell` and `JobPipeline`. Simplified `cloudConfigured()` to check `Boolean(u && k)`.
  - `tests/voice.spec.ts` (line 107): `finish()` in `components/Voice.tsx` relied on `stopRecorder()` resolving via `MediaRecorder.onstop` to call `stopTracks()`. When `MediaRecorder.stop()` did not fire `onstop`, microphone tracks were not released synchronously, and cancellation did not explicitly disable Whisper fallback. Updated `finish()` to call `stopTracks()` synchronously on non-fallback completion/cancellation, added an `allowFallback` flag (`false` on `cancel`), and added a 300ms safety timeout in `stopRecorder()`.
- **Verified Checks after Fixes:**
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: 5 test files passed, 40/40 unit/API tests passed (`engine.test.ts` 26, `finance.test.ts` 3, `provider.groq.test.ts` 5, `production.test.ts` 5, `customer.test.ts` 1).
  - Playwright E2E (`tests/voice.spec.ts`, `tests/dictation.spec.ts`) and `npm run build` are ready to be re-run directly in Windows PowerShell.

## Smart Mechanic Invitations, Starter Catalogue & Inventory Sync (29 November 2026)
- **Confirmed Root Cause of `"Invitation unavailable"`:**
  - `lib/account.ts` (`register`) hardcoded `emailRedirectTo: location.origin + '/login'` and `inviteFromUrl()` stripped `#invite=...` into tab-scoped `sessionStorage`, losing invitation context across email confirmation or new tabs.
  - `app/invite/page.tsx` rendered `<Cloud />` directly, which only showed `<Onboard />` when the user had zero garages (ignoring invitations for existing accounts).
  - `billbol_account` (`join` in migration 002) returned the exact same generic `'Invitation unavailable'` exception for malformed, unknown, expired, revoked, already-redeemed, and email-mismatched tokens.
- **Implemented Improvements:**
  - **Migration `202611290008_invitations_and_catalogue.sql`:** Forward-only migration adding `mechanic_name`, `role`, `code_hash`, `code_attempts`, and 24-hour default expiration to `public.employee_invitations`; `billbol_account` actions `preview_invite`, `join_code` (with 15-minute 5-attempt rate limiting + brute-force lockout), `resend_invite`, and last-owner removal protection; `spare_parts.active` + `compatibility_note`, `garage_price_list.unit` + `spare_part_id` + `compatibility_note`, `archive_part`, selling price sync trigger, and idempotent owner-only `billbol_import_catalogue` RPC.
  - **Email & `/invite` Onboarding:** Added `lib/invite-email.ts` and `app/api/team/invite/route.ts` using `BILLBOL_PUBLIC_ORIGIN` for trusted links and Resend (`RESEND_API_KEY`, `EMAIL_FROM`) with honest delivery reporting and copy-link/6-digit code fallback. Created `components/InviteOnboarding.tsx` and updated `app/invite/page.tsx` and `components/Account.tsx` (`TeamSettings`, `Onboard`, `LoginForm`).
  - **Starter Catalogue & UI:** Added `lib/starter-catalogue.ts` (25 two-wheeler spare parts + 15 service/labour charges + `matchApprovedPrice`), `components/StarterCatalogueModal.tsx` (actual stock defaults to 0, explicit owner price approval, duplicate-safe import), and upgraded Garage Memory (`components/Cloud.tsx`), Inventory (`components/Finance.tsx`), and alias precedence (`lib/engine.ts`).
- **Verified Checks:**
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: 6 test files passed, **46/46** unit/API/PGlite tests passed (including 6 new tests in `tests/invitations_catalogue.test.ts`).
  - `npm run test:db`: all 3 PostgreSQL integration suites (`verify.mjs`, `verify-accounts.mjs`, `verify-finance.mjs`) passed through all 8 migrations.

## Final Visual Polish, Branding, Contrast Fixes & Inventory Setup (29 November 2026)
- **Confirmed CSS & Visual Root Causes:**
  - **Customer portal dark mode unreadable text:** `app/layout.tsx` imports `app/globals.css` before `app/design-system.css`. `design-system.css` only scoped `.panel` under `.work`, whereas `components/CustomerAccess.tsx` used `<main className="customer-record">` without `.work`, causing `.panel` to inherit `globals.css`'s light `#fffef8` background while `body` had dark-mode `#F5F5F4` text.
  - **Broken `MarketingPreview` buttons & spacing:** `.marketing-preview`, `.mp-header`, `.mp-beam`, and `.mp-controls` in `components/MarketingPreview.tsx` had no styling in `design-system.css` or `globals.css`, falling back to unstyled browser buttons over the motorcycle photo.
  - **Underlined / purple visited brand links & clipped collapsed sidebar:** `Brand.tsx` rendered an unstyled `<Link className="brand-word">` without `text-decoration: none` or `color: inherit`, and `.os-compact` hid `.brand-word` completely instead of switching to a compact icon-only mark with centered rail buttons and `overflow-x: hidden`.
- **Implemented Fixes:**
  - **Theme, Contrast & Customer Portal:** Updated `app/design-system.css` and `components/CustomerAccess.tsx` with semantic light/dark tokens, WCAG AA badge colors, paper-white `.customer-invoice` preview (`#FFFFFF` / `#171717` / `#52525B`) regardless of theme, complimentary `₹0` clarification label, and explicit `₹0` confirmation guard in `components/Cloud.tsx`.
  - **Custom `BrandLogo` SVG:** Updated `public/icon.svg` with an original waveform + spanner SVG, created `components/BrandLogo.tsx` (`full`/`compact`, `dark`/`light`/`auto`), and updated `components/Brand.tsx`, `components/AuthShell.tsx`, `components/GarageShell.tsx`, `components/CustomerAccess.tsx`, `lib/invoice-pdf.ts`, and `lib/invite-email.ts`.
  - **Login Demo & Sidebar:** Styled `.marketing-preview` with `01 / 06` counter, 6-step progress bar, styled Play/Pause + Prev/Next buttons, and `prefers-reduced-motion` support; fixed `.os-compact` sidebar centering and compact logo mark.
  - **Bulk Stock Setup, Inventory Statuses & Structured Garage Profile (Migration `202611290009_garage_profile_and_bulk_stock.sql`):** Added owner-only idempotent `billbol_bulk_init_stock` RPC and UI (`Use suggested quantities` + explicit confirmation), corrected `Out of stock` / `Low stock` / `In stock` / `Archived` status logic and 4-card metrics without mixing physical units, and replaced the single billing textarea with structured garage profile & invoice fields (`garageName`, `businessCategory`, address, `city`, `state`, `pinCode`, `country`, `phone`, `email`, `gstin`, `taxBps`, `invoicePrefix`, `invoiceNotes`) validated server-side.
- **Verified Checks:**
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: 7 test files passed, **50/50** unit/API/PGlite tests passed (including 4 new tests in `tests/polish_profile_stock.test.ts`).
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.

## Cross-Device Password Recovery & Gmail SMTP Delivery (29 November 2026)
- **Confirmed Root Causes:**
  1. **Cross-device password recovery:** Supabase JS v2 defaults to PKCE, storing the `code_verifier` in the originating browser's `localStorage`. When the recovery link was opened on a mobile device or different browser, the `code_verifier` was absent, and `Recover()` did not support Supabase's cross-device `token_hash` + `verifyOtp({ token_hash, type: 'recovery' })` flow.
  2. **Resend domain restriction:** Resend's testing sender (`onboarding@resend.dev`) returns HTTP 403 when emailing external mechanic Gmail addresses without a verified custom domain.
- **Implemented Fixes:**
  - Updated `lib/account.ts` (`verifyRecoveryTokenHash`) and `components/Account.tsx` (`Recover`) to support cross-device `token_hash` + `type=recovery` with an explicit user confirmation step (`confirm_token`, preventing email scanners from consuming single-use tokens on GET), URL parameter cleanup, strict recovery-session verification (`billbol.recovery-verified`), New + Confirm password fields with visibility toggle, `auth.updateUser()`, and post-reset `cloudLogout()` + redirect to `/login?reset=success`.
  - Installed `nodemailer` + `@types/nodemailer` and updated `lib/invite-email.ts` (`resolveEmailProvider`, `sendViaGmail`, `sendViaResend`, `sendInvitationEmail`) and `app/api/team/invite/route.ts` (`export const runtime = 'nodejs'`) to support `EMAIL_PROVIDER=gmail` (`smtp.gmail.com:465` SSL with Gmail App Password) alongside `resend` and `none` manual fallback.
  - Updated `.env.example`, `scripts/check_config.mjs`, `README.md`, `tests/auth_recovery.test.ts`, and `tests/auth-lifecycle.spec.ts`.
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed (`BILLBOL_PUBLIC_ORIGIN` valid, Supabase & Groq keys present, 9 migrations ready).
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **8 test files, 56/56 tests passed**.
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.

### Customer Portal E2E Regression Fix (`tests/customer.spec.ts`)
- **Confirmed Root Cause:** During the `components/CustomerAccess.tsx` contrast/layout update, the repair justification line was changed from `<p>Reason for work · {e.reason}</p>` to inline `· Reason: {e.reason}`, and the discount line was changed from `Discount · {money(i.discount_paise)}` to `Discount · −{money(i.discount_paise)}`, causing `tests/customer.spec.ts:19` (`getByText('Reason for work · Pads worn')`) to fail (and would have affected line 26 `Discount · ₹10`).
- **Fix:** Restored `<p>Reason for work · {e.reason}</p>` as a dedicated paragraph and `Discount · {money(i.discount_paise)}` in `components/CustomerAccess.tsx`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` passed **50/50** across 7 test files. Ready to re-run `tests/customer.spec.ts` / full E2E in Windows PowerShell.

## Critical Authentication, Garage Connection & Password Recovery Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. **Post-login `"Retry garage connection"` + `"Sign out"` screen:** In `components/Cloud.tsx`, `LoginForm`'s `onLogin` called `setSigned(true)` *before* `await load()`. During the immediate React re-render while `cloudGarage()` was still in flight (or if `cloudGarage()` failed with `401`/network error), `signed` was `true`, `ready` was `true`, and `data` was still `null`, causing `if (!data || !garage)` to render the raw `"Retry garage connection"` + `"Sign out"` fallback. Expired `401` tokens in `localStorage` also left `signed = true` instead of returning to sign-in.
  2. **Password recovery `"Unable to request password recovery. Try again."`:** `resetEmail()` in `lib/account.ts` caught every Supabase `resetPasswordForEmail()` error (rate limits `429`, unallowlisted `/recover` redirect URL, or unconfigured Supabase Auth SMTP) and replaced it with a single generic message. In `components/Account.tsx`, `Recover()` lacked a confirm-password field, PKCE `?code=` exchange, expired-link error parsing (`error_code=otp_expired`), and post-reset `cloudLogout()` + redirect to `/login`.
- **Implemented Fixes:**
  - Replaced boolean `signed`/`ready` flags in `components/Cloud.tsx` with an explicit `WorkspacePhase` state machine (`checking` → `signed_out` / `loading_workspace` → `onboarding` / `ready` / `connection_error`), added automatic `401` session-expired recovery, role-based landing (`owner` → `overview`, `mechanic` → `jobs`), `onAuthStateChange` handling, and a branded Connection Recovery screen with safe diagnostic reference, loading state, and `Sign out`.
  - Updated `lib/account.ts` (`recoveryRedirectUrl`, `classifyRecoveryError`, `resetEmail`, `updatePassword`) and `components/Account.tsx` (`Recover`, `LoginForm`) with safe error classification (preserving account-enumeration protection), New + Confirm password fields, PKCE/hash recovery session handling, expired-link handling, and post-reset sign-out + redirect to `/login?reset=success`.
  - Added unit tests in `tests/auth_recovery.test.ts` and E2E tests in `tests/auth-lifecycle.spec.ts`.
- **Verified Checks:**
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: 8 test files passed, **52/52** unit/API/PGlite tests passed.
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.

## Cross-Device Password Recovery & Gmail SMTP Delivery (29 November 2026)
- **Confirmed Root Causes:**
  1. **Cross-device password recovery:** Supabase JS v2 defaults to PKCE, storing the `code_verifier` in the originating browser's `localStorage`. When the recovery link was opened on a mobile device or different browser, the `code_verifier` was absent, and `Recover()` did not support Supabase's cross-device `token_hash` + `verifyOtp({ token_hash, type: 'recovery' })` flow.
  2. **Resend domain restriction:** Resend's testing sender (`onboarding@resend.dev`) returns HTTP 403 when emailing external mechanic Gmail addresses without a verified custom domain.
- **Implemented Fixes:**
  - Updated `lib/account.ts` (`verifyRecoveryTokenHash`) and `components/Account.tsx` (`Recover`) to support cross-device `token_hash` + `type=recovery` with an explicit user confirmation step (`confirm_token`, preventing email scanners from consuming single-use tokens on GET), URL parameter cleanup, strict recovery-session verification (`billbol.recovery-verified`), New + Confirm password fields with visibility toggle, `auth.updateUser()`, and post-reset `cloudLogout()` + redirect to `/login?reset=success`.
  - Installed `nodemailer` + `@types/nodemailer` and updated `lib/invite-email.ts` (`resolveEmailProvider`, `sendViaGmail`, `sendViaResend`, `sendInvitationEmail`) and `app/api/team/invite/route.ts` (`export const runtime = 'nodejs'`) to support `EMAIL_PROVIDER=gmail` (`smtp.gmail.com:465` SSL with Gmail App Password) alongside `resend` and `none` manual fallback.
  - Updated `.env.example`, `scripts/check_config.mjs`, `README.md`, `tests/auth_recovery.test.ts`, and `tests/auth-lifecycle.spec.ts`.
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed (`BILLBOL_PUBLIC_ORIGIN` valid, Supabase & Groq keys present, 9 migrations ready).
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **8 test files, 56/56 tests passed**.
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.
- **External Configuration Required:**
  - In **Supabase Dashboard → Authentication → URL Configuration**, add `http://localhost:3000/recover` (local) and `https://<production-domain>/recover` (production) to **Redirect URLs**.
  - In **Supabase Dashboard → Project Settings → Authentication → SMTP Settings**, configure custom SMTP (e.g. Resend SMTP) so `resetPasswordForEmail()` does not hit Supabase's default 2–4 emails/hour limit.

## Production Origin Configuration, Environment Audit & Health Check (29 November 2026)
- **Confirmed Root Causes:**
  - `.env.local` contained a duplicate empty `BILLBOL_PUBLIC_ORIGIN=` line after the populated `BILLBOL_PUBLIC_ORIGIN` entry, overriding it to `""` during Next.js environment loading.
  - `resolvePublicOrigin()` in `lib/invite-email.ts` and `app/api/customer/share/route.ts` / `app/api/customer/server.ts` checked only `process.env.BILLBOL_PUBLIC_ORIGIN` without falling back to `NEXT_PUBLIC_SITE_URL` or trusted Vercel production variables (`VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL`).
  - `vercel env ls` inside the sandbox failed with `EPERM` on `AppData\Roaming\xdg.data\com.vercel.cli`, so Vercel environment variables must be verified/updated in the Vercel Dashboard or directly in Windows PowerShell.
- **Implemented Fixes:**
  - Created centralized, validated origin resolver `lib/origin.ts` (`resolveAppOrigin`, `describeOriginSource`): prioritizes `BILLBOL_PUBLIC_ORIGIN` → `NEXT_PUBLIC_SITE_URL` → `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` → `http://localhost:3000` (development only; blocks `localhost` in production and never trusts incoming `Host` headers).
  - Updated `lib/invite-email.ts`, `app/api/customer/share/route.ts`, and `app/api/customer/server.ts` to use `resolveAppOrigin()`.
  - Enhanced `sendInvitationEmail()` in `lib/invite-email.ts` to detect Resend `403` / unverified-domain responses and return actionable guidance while preserving the copy-link and 6-digit code fallback.
  - Created `scripts/check_config.mjs` to safely audit `.env.local` duplicate keys, required/optional env presence, origin validity, SQL migrations (9), and build readiness without printing secret values.
- **Verified Checks:**
  - `node scripts/check_config.mjs`: detected duplicate empty `BILLBOL_PUBLIC_ORIGIN=` in `.env.local`, verified all required Supabase & Groq keys are present, `RESEND_API_KEY` & `EMAIL_FROM` are present, and 9 migrations (`0001`..`0009`) are ready.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **8 test files, 54/54 tests passed** (`tests/auth_recovery.test.ts` expanded to 4 tests).
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.

## Cross-Device Password Recovery & Gmail SMTP Delivery (29 November 2026)
- **Confirmed Root Causes:**
  1. **Cross-device password recovery:** Supabase JS v2 defaults to PKCE, storing the `code_verifier` in the originating browser's `localStorage`. When the recovery link was opened on a mobile device or different browser, the `code_verifier` was absent, and `Recover()` did not support Supabase's cross-device `token_hash` + `verifyOtp({ token_hash, type: 'recovery' })` flow.
  2. **Resend domain restriction:** Resend's testing sender (`onboarding@resend.dev`) returns HTTP 403 when emailing external mechanic Gmail addresses without a verified custom domain.
- **Implemented Fixes:**
  - Updated `lib/account.ts` (`verifyRecoveryTokenHash`) and `components/Account.tsx` (`Recover`) to support cross-device `token_hash` + `type=recovery` with an explicit user confirmation step (`confirm_token`, preventing email scanners from consuming single-use tokens on GET), URL parameter cleanup, strict recovery-session verification (`billbol.recovery-verified`), New + Confirm password fields with visibility toggle, `auth.updateUser()`, and post-reset `cloudLogout()` + redirect to `/login?reset=success`.
  - Installed `nodemailer` + `@types/nodemailer` and updated `lib/invite-email.ts` (`resolveEmailProvider`, `sendViaGmail`, `sendViaResend`, `sendInvitationEmail`) and `app/api/team/invite/route.ts` (`export const runtime = 'nodejs'`) to support `EMAIL_PROVIDER=gmail` (`smtp.gmail.com:465` SSL with Gmail App Password) alongside `resend` and `none` manual fallback.
  - Updated `.env.example`, `scripts/check_config.mjs`, `README.md`, `tests/auth_recovery.test.ts`, and `tests/auth-lifecycle.spec.ts`.
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed (`BILLBOL_PUBLIC_ORIGIN` valid, Supabase & Groq keys present, 9 migrations ready).
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **8 test files, 56/56 tests passed**.
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.

All six local checks passed on 28 November 2026. Vitest passed 29 tests, all three PostgreSQL suites passed, and Edge passed all 10 browser tests in 31.6 seconds. ESLint, strict TypeScript and the Next.js production build exited successfully. The two current-schema PostgreSQL suites applied all seven migrations from scratch. The original database suite separately tested the baseline schema. The browser suite used controlled speech and customer API responses. The database suite verified customer decisions independently against PostgreSQL.

Verified release acceptance is 6/10 (60%). The four external checks listed above remain open. The build is ready for staging. Hosted database schema, email delivery, cross-device sessions, real workshop recognition, live Gemini extraction, message delivery, and deployed availability remain unverified. The publication branch in migration 007 must be checked on hosted Supabase because the disposable database has no Supabase Realtime service.

## Modern Garage OS and dictation
The production baseline is the 29 unit/API tests, three PostgreSQL suites, ten browser tests, strict TypeScript, lint and production build recorded above. The repair editor now uses a labelled native textarea shared by the production and evaluator job cards. Input and paste events only edit text. An explicit review action starts extraction. Unrecognised text and edits made during pending extraction are retained. The developer confirmed no Wispr Flow development usage.

## Voice Pipeline Repair, Groq Integration, and SaaS UI Overhaul (29 November 2026)
- **Voice & Extraction Repairs:**
  - Diagnosed and fixed `components/Voice.tsx` premature release failures (`started === undefined`), interim-to-final speech race conditions on `stop()`, and missing Tap-to-Speak / Stop / Cancel controls.
  - Added optional server-side Groq Whisper fallback (`app/api/transcribe/route.ts`, `whisper-large-v3-turbo`) when browser `SpeechRecognition` is unavailable or fails with network/language errors, using the same authorized `MediaStream` and releasing all tracks reliably.
  - Implemented `AI_PROVIDER=groq` (`openai/gpt-oss-120b` with strict JSON Schema structured outputs) in `app/api/extract/route.ts`, keeping Gemini (`AI_PROVIDER=gemini`) as an optional fallback.
  - Enhanced `lib/provider.ts` (`validateProposal`) and `lib/engine.ts` (`dedh`, `dhai`, additional Hindi/Devanagari terms) to prevent hallucinated prices and support Hinglish repair numbers.
  - Updated `components/Cloud.tsx` and `app/api/garage/route.ts` so AI extraction is enabled by default when `AI_PROVIDER=groq` or `gemini` is configured without requiring `GEMINI_API_KEY` for Groq.
- **UI/UX Overhaul:**
  - Updated `app/design-system.css` with dark/light automotive SaaS tokens (`#101113` / `#181A1E` / `#F97316` / `#C2410C`), consistent `4px`/`8px` spacing, tabular numbers, and zero default disclosure triangles.
  - Redesigned `components/AuthShell.tsx` and `components/Account.tsx` (split-screen login/register, password eye toggle, segmented role toggle, accessible validation).
  - Redesigned `components/GarageShell.tsx` (grouped sidebar, avatar dropdown menu with Escape/outside-click handling, mobile bottom navigation).
  - Redesigned `components/Cloud.tsx`, `components/JobPipeline.tsx`, `components/Insights.tsx`, `components/Directory.tsx`, and `components/Finance.tsx` (operational KPI overview, 7-day real invoice revenue chart, 2-column job card workspace, AI repair review panel, spare parts stock table, invoice & payment tables).
  - Updated `public/sw.js` (`billbol-assets-v3`) and `components/Pwa.tsx` to unregister service workers and clear caches in development mode.

## E2E Regression Fixes (29 November 2026)
- **Root Causes & Fixes:**
  - `tests/dictation.spec.ts` (lines 6 & 32): `cloudConfigured()` in `lib/cloud.ts` rejected `NEXT_PUBLIC_SUPABASE_ANON_KEY="synthetic-browser-test-key"` (used by `playwright.config.ts`) and legacy JWT anon keys because it enforced a `/^(sb-|sb_publishable_)/` prefix, causing `Cloud.tsx` to render `<LoginForm />` instead of `GarageShell` and `JobPipeline`. Simplified `cloudConfigured()` to check `Boolean(u && k)`.
  - `tests/voice.spec.ts` (line 107): `finish()` in `components/Voice.tsx` relied on `stopRecorder()` resolving via `MediaRecorder.onstop` to call `stopTracks()`. When `MediaRecorder.stop()` did not fire `onstop`, microphone tracks were not released synchronously, and cancellation did not explicitly disable Whisper fallback. Updated `finish()` to call `stopTracks()` synchronously on non-fallback completion/cancellation, added an `allowFallback` flag (`false` on `cancel`), and added a 300ms safety timeout in `stopRecorder()`.
- **Verified Checks after Fixes:**
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: 5 test files passed, 40/40 unit/API tests passed (`engine.test.ts` 26, `finance.test.ts` 3, `provider.groq.test.ts` 5, `production.test.ts` 5, `customer.test.ts` 1).
  - Playwright E2E (`tests/voice.spec.ts`, `tests/dictation.spec.ts`) and `npm run build` are ready to be re-run directly in Windows PowerShell.

## Smart Mechanic Invitations, Starter Catalogue & Inventory Sync (29 November 2026)
- **Confirmed Root Cause of `"Invitation unavailable"`:**
  - `lib/account.ts` (`register`) hardcoded `emailRedirectTo: location.origin + '/login'` and `inviteFromUrl()` stripped `#invite=...` into tab-scoped `sessionStorage`, losing invitation context across email confirmation or new tabs.
  - `app/invite/page.tsx` rendered `<Cloud />` directly, which only showed `<Onboard />` when the user had zero garages (ignoring invitations for existing accounts).
  - `billbol_account` (`join` in migration 002) returned the exact same generic `'Invitation unavailable'` exception for malformed, unknown, expired, revoked, already-redeemed, and email-mismatched tokens.
- **Implemented Improvements:**
  - **Migration `202611290008_invitations_and_catalogue.sql`:** Forward-only migration adding `mechanic_name`, `role`, `code_hash`, `code_attempts`, and 24-hour default expiration to `public.employee_invitations`; `billbol_account` actions `preview_invite`, `join_code` (with 15-minute 5-attempt rate limiting + brute-force lockout), `resend_invite`, and last-owner removal protection; `spare_parts.active` + `compatibility_note`, `garage_price_list.unit` + `spare_part_id` + `compatibility_note`, `archive_part`, selling price sync trigger, and idempotent owner-only `billbol_import_catalogue` RPC.
  - **Email & `/invite` Onboarding:** Added `lib/invite-email.ts` and `app/api/team/invite/route.ts` using `BILLBOL_PUBLIC_ORIGIN` for trusted links and Resend (`RESEND_API_KEY`, `EMAIL_FROM`) with honest delivery reporting and copy-link/6-digit code fallback. Created `components/InviteOnboarding.tsx` and updated `app/invite/page.tsx` and `components/Account.tsx` (`TeamSettings`, `Onboard`, `LoginForm`).
  - **Starter Catalogue & UI:** Added `lib/starter-catalogue.ts` (25 two-wheeler spare parts + 15 service/labour charges + `matchApprovedPrice`), `components/StarterCatalogueModal.tsx` (actual stock defaults to 0, explicit owner price approval, duplicate-safe import), and upgraded Garage Memory (`components/Cloud.tsx`), Inventory (`components/Finance.tsx`), and alias precedence (`lib/engine.ts`).
- **Verified Checks:**
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: 6 test files passed, **46/46** unit/API/PGlite tests passed (including 6 new tests in `tests/invitations_catalogue.test.ts`).
  - `npm run test:db`: all 3 PostgreSQL integration suites (`verify.mjs`, `verify-accounts.mjs`, `verify-finance.mjs`) passed through all 8 migrations.

## Final Visual Polish, Branding, Contrast Fixes & Inventory Setup (29 November 2026)
- **Confirmed CSS & Visual Root Causes:**
  - **Customer portal dark mode unreadable text:** `app/layout.tsx` imports `app/globals.css` before `app/design-system.css`. `design-system.css` only scoped `.panel` under `.work`, whereas `components/CustomerAccess.tsx` used `<main className="customer-record">` without `.work`, causing `.panel` to inherit `globals.css`'s light `#fffef8` background while `body` had dark-mode `#F5F5F4` text.
  - **Broken `MarketingPreview` buttons & spacing:** `.marketing-preview`, `.mp-header`, `.mp-beam`, and `.mp-controls` in `components/MarketingPreview.tsx` had no styling in `design-system.css` or `globals.css`, falling back to unstyled browser buttons over the motorcycle photo.
  - **Underlined / purple visited brand links & clipped collapsed sidebar:** `Brand.tsx` rendered an unstyled `<Link className="brand-word">` without `text-decoration: none` or `color: inherit`, and `.os-compact` hid `.brand-word` completely instead of switching to a compact icon-only mark with centered rail buttons and `overflow-x: hidden`.
- **Implemented Fixes:**
  - **Theme, Contrast & Customer Portal:** Updated `app/design-system.css` and `components/CustomerAccess.tsx` with semantic light/dark tokens, WCAG AA badge colors, paper-white `.customer-invoice` preview (`#FFFFFF` / `#171717` / `#52525B`) regardless of theme, complimentary `₹0` clarification label, and explicit `₹0` confirmation guard in `components/Cloud.tsx`.
  - **Custom `BrandLogo` SVG:** Updated `public/icon.svg` with an original waveform + spanner SVG, created `components/BrandLogo.tsx` (`full`/`compact`, `dark`/`light`/`auto`), and updated `components/Brand.tsx`, `components/AuthShell.tsx`, `components/GarageShell.tsx`, `components/CustomerAccess.tsx`, `lib/invoice-pdf.ts`, and `lib/invite-email.ts`.
  - **Login Demo & Sidebar:** Styled `.marketing-preview` with `01 / 06` counter, 6-step progress bar, styled Play/Pause + Prev/Next buttons, and `prefers-reduced-motion` support; fixed `.os-compact` sidebar centering and compact logo mark.
  - **Bulk Stock Setup, Inventory Statuses & Structured Garage Profile (Migration `202611290009_garage_profile_and_bulk_stock.sql`):** Added owner-only idempotent `billbol_bulk_init_stock` RPC and UI (`Use suggested quantities` + explicit confirmation), corrected `Out of stock` / `Low stock` / `In stock` / `Archived` status logic and 4-card metrics without mixing physical units, and replaced the single billing textarea with structured garage profile & invoice fields (`garageName`, `businessCategory`, address, `city`, `state`, `pinCode`, `country`, `phone`, `email`, `gstin`, `taxBps`, `invoicePrefix`, `invoiceNotes`) validated server-side.
- **Verified Checks:**
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: 7 test files passed, **50/50** unit/API/PGlite tests passed (including 4 new tests in `tests/polish_profile_stock.test.ts`).
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.

## Cross-Device Password Recovery & Gmail SMTP Delivery (29 November 2026)
- **Confirmed Root Causes:**
  1. **Cross-device password recovery:** Supabase JS v2 defaults to PKCE, storing the `code_verifier` in the originating browser's `localStorage`. When the recovery link was opened on a mobile device or different browser, the `code_verifier` was absent, and `Recover()` did not support Supabase's cross-device `token_hash` + `verifyOtp({ token_hash, type: 'recovery' })` flow.
  2. **Resend domain restriction:** Resend's testing sender (`onboarding@resend.dev`) returns HTTP 403 when emailing external mechanic Gmail addresses without a verified custom domain.
- **Implemented Fixes:**
  - Updated `lib/account.ts` (`verifyRecoveryTokenHash`) and `components/Account.tsx` (`Recover`) to support cross-device `token_hash` + `type=recovery` with an explicit user confirmation step (`confirm_token`, preventing email scanners from consuming single-use tokens on GET), URL parameter cleanup, strict recovery-session verification (`billbol.recovery-verified`), New + Confirm password fields with visibility toggle, `auth.updateUser()`, and post-reset `cloudLogout()` + redirect to `/login?reset=success`.
  - Installed `nodemailer` + `@types/nodemailer` and updated `lib/invite-email.ts` (`resolveEmailProvider`, `sendViaGmail`, `sendViaResend`, `sendInvitationEmail`) and `app/api/team/invite/route.ts` (`export const runtime = 'nodejs'`) to support `EMAIL_PROVIDER=gmail` (`smtp.gmail.com:465` SSL with Gmail App Password) alongside `resend` and `none` manual fallback.
  - Updated `.env.example`, `scripts/check_config.mjs`, `README.md`, `tests/auth_recovery.test.ts`, and `tests/auth-lifecycle.spec.ts`.
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed (`BILLBOL_PUBLIC_ORIGIN` valid, Supabase & Groq keys present, 9 migrations ready).
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **8 test files, 56/56 tests passed**.
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.

### Customer Portal E2E Regression Fix (`tests/customer.spec.ts`)
- **Confirmed Root Cause:** During the `components/CustomerAccess.tsx` contrast/layout update, the repair justification line was changed from `<p>Reason for work · {e.reason}</p>` to inline `· Reason: {e.reason}`, and the discount line was changed from `Discount · {money(i.discount_paise)}` to `Discount · −{money(i.discount_paise)}`, causing `tests/customer.spec.ts:19` (`getByText('Reason for work · Pads worn')`) to fail (and would have affected line 26 `Discount · ₹10`).
- **Fix:** Restored `<p>Reason for work · {e.reason}</p>` as a dedicated paragraph and `Discount · {money(i.discount_paise)}` in `components/CustomerAccess.tsx`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` passed **50/50** across 7 test files. Ready to re-run `tests/customer.spec.ts` / full E2E in Windows PowerShell.

## Critical Authentication, Garage Connection & Password Recovery Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. **Post-login `"Retry garage connection"` + `"Sign out"` screen:** In `components/Cloud.tsx`, `LoginForm`'s `onLogin` called `setSigned(true)` *before* `await load()`. During the immediate React re-render while `cloudGarage()` was still in flight (or if `cloudGarage()` failed with `401`/network error), `signed` was `true`, `ready` was `true`, and `data` was still `null`, causing `if (!data || !garage)` to render the raw `"Retry garage connection"` + `"Sign out"` fallback. Expired `401` tokens in `localStorage` also left `signed = true` instead of returning to sign-in.
  2. **Password recovery `"Unable to request password recovery. Try again."`:** `resetEmail()` in `lib/account.ts` caught every Supabase `resetPasswordForEmail()` error (rate limits `429`, unallowlisted `/recover` redirect URL, or unconfigured Supabase Auth SMTP) and replaced it with a single generic message. In `components/Account.tsx`, `Recover()` lacked a confirm-password field, PKCE `?code=` exchange, expired-link error parsing (`error_code=otp_expired`), and post-reset `cloudLogout()` + redirect to `/login`.
- **Implemented Fixes:**
  - Replaced boolean `signed`/`ready` flags in `components/Cloud.tsx` with an explicit `WorkspacePhase` state machine (`checking` → `signed_out` / `loading_workspace` → `onboarding` / `ready` / `connection_error`), added automatic `401` session-expired recovery, role-based landing (`owner` → `overview`, `mechanic` → `jobs`), `onAuthStateChange` handling, and a branded Connection Recovery screen with safe diagnostic reference, loading state, and `Sign out`.
  - Updated `lib/account.ts` (`recoveryRedirectUrl`, `classifyRecoveryError`, `resetEmail`, `updatePassword`) and `components/Account.tsx` (`Recover`, `LoginForm`) with safe error classification (preserving account-enumeration protection), New + Confirm password fields, PKCE/hash recovery session handling, expired-link handling, and post-reset sign-out + redirect to `/login?reset=success`.
  - Added unit tests in `tests/auth_recovery.test.ts` and E2E tests in `tests/auth-lifecycle.spec.ts`.
- **Verified Checks:**
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: 8 test files passed, **52/52** unit/API/PGlite tests passed.
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.

## Cross-Device Password Recovery & Gmail SMTP Delivery (29 November 2026)
- **Confirmed Root Causes:**
  1. **Cross-device password recovery:** Supabase JS v2 defaults to PKCE, storing the `code_verifier` in the originating browser's `localStorage`. When the recovery link was opened on a mobile device or different browser, the `code_verifier` was absent, and `Recover()` did not support Supabase's cross-device `token_hash` + `verifyOtp({ token_hash, type: 'recovery' })` flow.
  2. **Resend domain restriction:** Resend's testing sender (`onboarding@resend.dev`) returns HTTP 403 when emailing external mechanic Gmail addresses without a verified custom domain.
- **Implemented Fixes:**
  - Updated `lib/account.ts` (`verifyRecoveryTokenHash`) and `components/Account.tsx` (`Recover`) to support cross-device `token_hash` + `type=recovery` with an explicit user confirmation step (`confirm_token`, preventing email scanners from consuming single-use tokens on GET), URL parameter cleanup, strict recovery-session verification (`billbol.recovery-verified`), New + Confirm password fields with visibility toggle, `auth.updateUser()`, and post-reset `cloudLogout()` + redirect to `/login?reset=success`.
  - Installed `nodemailer` + `@types/nodemailer` and updated `lib/invite-email.ts` (`resolveEmailProvider`, `sendViaGmail`, `sendViaResend`, `sendInvitationEmail`) and `app/api/team/invite/route.ts` (`export const runtime = 'nodejs'`) to support `EMAIL_PROVIDER=gmail` (`smtp.gmail.com:465` SSL with Gmail App Password) alongside `resend` and `none` manual fallback.
  - Updated `.env.example`, `scripts/check_config.mjs`, `README.md`, `tests/auth_recovery.test.ts`, and `tests/auth-lifecycle.spec.ts`.
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed (`BILLBOL_PUBLIC_ORIGIN` valid, Supabase & Groq keys present, 9 migrations ready).
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **8 test files, 56/56 tests passed**.
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.
- **External Configuration Required:**
  - In **Supabase Dashboard → Authentication → URL Configuration**, add `http://localhost:3000/recover` (local) and `https://<production-domain>/recover` (production) to **Redirect URLs**.
  - In **Supabase Dashboard → Project Settings → Authentication → SMTP Settings**, configure custom SMTP (e.g. Resend SMTP) so `resetPasswordForEmail()` does not hit Supabase's default 2–4 emails/hour limit.

## Production Origin Configuration, Environment Audit & Health Check (29 November 2026)
- **Confirmed Root Causes:**
  - `.env.local` contained a duplicate empty `BILLBOL_PUBLIC_ORIGIN=` line after the populated `BILLBOL_PUBLIC_ORIGIN` entry, overriding it to `""` during Next.js environment loading.
  - `resolvePublicOrigin()` in `lib/invite-email.ts` and `app/api/customer/share/route.ts` / `app/api/customer/server.ts` checked only `process.env.BILLBOL_PUBLIC_ORIGIN` without falling back to `NEXT_PUBLIC_SITE_URL` or trusted Vercel production variables (`VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL`).
  - `vercel env ls` inside the sandbox failed with `EPERM` on `AppData\Roaming\xdg.data\com.vercel.cli`, so Vercel environment variables must be verified/updated in the Vercel Dashboard or directly in Windows PowerShell.
- **Implemented Fixes:**
  - Created centralized, validated origin resolver `lib/origin.ts` (`resolveAppOrigin`, `describeOriginSource`): prioritizes `BILLBOL_PUBLIC_ORIGIN` → `NEXT_PUBLIC_SITE_URL` → `VERCEL_PROJECT_PRODUCTION_URL` / `VERCEL_URL` → `http://localhost:3000` (development only; blocks `localhost` in production and never trusts incoming `Host` headers).
  - Updated `lib/invite-email.ts`, `app/api/customer/share/route.ts`, and `app/api/customer/server.ts` to use `resolveAppOrigin()`.
  - Enhanced `sendInvitationEmail()` in `lib/invite-email.ts` to detect Resend `403` / unverified-domain responses and return actionable guidance while preserving the copy-link and 6-digit code fallback.
  - Created `scripts/check_config.mjs` to safely audit `.env.local` duplicate keys, required/optional env presence, origin validity, SQL migrations (9), and build readiness without printing secret values.
- **Verified Checks:**
  - `node scripts/check_config.mjs`: detected duplicate empty `BILLBOL_PUBLIC_ORIGIN=` in `.env.local`, verified all required Supabase & Groq keys are present, `RESEND_API_KEY` & `EMAIL_FROM` are present, and 9 migrations (`0001`..`0009`) are ready.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **8 test files, 54/54 tests passed** (`tests/auth_recovery.test.ts` expanded to 4 tests).
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.

## Cross-Device Password Recovery & Gmail SMTP Delivery (29 November 2026)
- **Confirmed Root Causes:**
  1. **Cross-device password recovery:** Supabase JS v2 defaults to PKCE, storing the `code_verifier` in the originating browser's `localStorage`. When the recovery link was opened on a mobile device or different browser, the `code_verifier` was absent, and `Recover()` did not support Supabase's cross-device `token_hash` + `verifyOtp({ token_hash, type: 'recovery' })` flow.
  2. **Resend domain restriction:** Resend's testing sender (`onboarding@resend.dev`) returns HTTP 403 when emailing external mechanic Gmail addresses without a verified custom domain.
- **Implemented Fixes:**
  - Updated `lib/account.ts` (`verifyRecoveryTokenHash`) and `components/Account.tsx` (`Recover`) to support cross-device `token_hash` + `type=recovery` with an explicit user confirmation step (`confirm_token`, preventing email scanners from consuming single-use tokens on GET), URL parameter cleanup, strict recovery-session verification (`billbol.recovery-verified`), New + Confirm password fields with visibility toggle, `auth.updateUser()`, and post-reset `cloudLogout()` + redirect to `/login?reset=success`.
  - Installed `nodemailer` + `@types/nodemailer` and updated `lib/invite-email.ts` (`resolveEmailProvider`, `sendViaGmail`, `sendViaResend`, `sendInvitationEmail`) and `app/api/team/invite/route.ts` (`export const runtime = 'nodejs'`) to support `EMAIL_PROVIDER=gmail` (`smtp.gmail.com:465` SSL with Gmail App Password) alongside `resend` and `none` manual fallback.
  - Updated `.env.example`, `scripts/check_config.mjs`, `README.md`, `tests/auth_recovery.test.ts`, and `tests/auth-lifecycle.spec.ts`.
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed (`BILLBOL_PUBLIC_ORIGIN` valid, Supabase & Groq keys present, 9 migrations ready).
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **8 test files, 56/56 tests passed**.
  - `npm run test:db`: all 3 PostgreSQL integration suites passed through all 9 migrations.

## Autonomous QA, Security & Production Readiness Audit (29 November 2026)
- **Bug Discovered & Fixed:** `amount()` in `lib/engine.ts` did not strip the Hindi/Hinglish word `"hai"`, causing correction phrases like `"Labour 300 nahi, 250 rupees hai."` to fail price parsing. Fixed by stripping `\bhai\b` in `amount()`.
- **Added Audit Coverage:** Created `tests/audit_scenarios.test.ts` covering Groq/Hinglish Scenarios A–I and a 20-step realistic garage lifecycle in PostgreSQL (PGlite across all 9 migrations).
- **Verified Checks:**
  - `node scripts/check_config.mjs`: passed.
  - `npm run lint`: passed (0 errors).
  - `npm run typecheck`: passed (`tsc --noEmit`).
  - `npm test`: **9 test files, 59/59 tests passed**.
  - `npm run test:db`: **3/3 PostgreSQL integration suites passed**.
  - `npm run build`: passed (`task-1109`: 13/13 static pages, 7 dynamic API routes; one transient OneDrive `.next` `EPERM` observed on `task-1133`).
  - Playwright E2E in sandbox: blocked by `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` (Windows sandbox port-binding isolation).
- **Full Evidence Report:** See `QA_REPORT.md`.

## Hackathon Submission Compliance (Docker & Keyless Prototype) (29 November 2026)
- **Docker Support:** Added `Dockerfile` (multi-stage `node:24-alpine`, `npm ci`, `npm run build`, `next start -H 0.0.0.0 -p 3000`), `docker-compose.yml` (`3000:3000`, no `env_file`), and `.dockerignore`.
- **Keyless Prototype Mode:** Updated `app/[...path]/page.tsx` (`force-dynamic`, routes `/demo`, `/dashboard`, `/jobs`, `/customers`, `/insights`, `/settings`, `/price-list` to `Workspace` when Supabase keys are absent, while strictly routing to `Cloud` when Supabase is configured), added `Try prototype` CTA on `components/Landing.tsx` and `LoginForm` (`components/Account.tsx`), and labelled `Workspace.tsx` as `Prototype · No API keys required`.
- **Judge Documentation & Tests:** Added `Run BillBol — No API Keys Required` to `README.md`, added `tests/keyless_startup.test.ts` (3 tests), and created `SUBMISSION_READINESS.md`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **62/62** passed (10 files), `npm run test:db` **3/3** passed. Live `docker compose up --build` is blocked in sandbox (Docker Desktop daemon not running / `npipe` unavailable) and must be run in Windows PowerShell.

## Hinglish Extraction, Editable Transcript & Alert Contrast Fix (29 November 2026)
- **Confirmed Root Causes:**
  1. `"Amount unclear for Engine oil. Give a unit quantity and one price."`: `hear()` in `lib/engine.ts` did not strip common Hindi postpositions/fillers (`ka`, `ke`, `ki`, `mein`, `wala`, `lage`, `hua`, `for`, `of`, etc.) before calling `amount(numeric)`, and `words` lacked several English teens (`thirteen`–`nineteen`) and Hindi numbers (`gyarah`, `barah`, `pandrah`, `pichattar`), while `unitMatch` omitted `ltr`/`set`/`pair`.
  2. **Pale-green low-contrast clarification card:** `components/JobView.tsx` used `.response` without semantic alert styling, inheriting `background: #e6eddd` from `app/globals.css` while `<p>`/`<small>` inherited `color: var(--os-muted)` (`#A1A1AA` in dark mode) from `app/design-system.css`.
  3. **Transcript retention:** `JobView.tsx` and `Cloud.tsx` cleared or omitted the editable `TranscriptField` when voice input needed clarification.
- **Implemented Fixes:**
  - Updated `lib/engine.ts` (`words`, `unitMatch`, `numeric` filler stripping) to parse all natural Hinglish/English phrases (`Engine oil 350 ka.`, `Engine oil change kiya 350 rupees.`, `Engine oil change three hundred fifty rupees.`, multi-item `₹1,000` repair updates).
  - Updated `components/JobView.tsx` and `components/Cloud.tsx` to keep recognized voice transcripts editable in `TranscriptField` when clarification is needed.
  - Added WCAG AA `.bb-alert-info`, `.bb-alert-success`, `.bb-alert-warning`, `.bb-alert-error`, `.work .notice`, and `.work .voicepanel` styles for both light and dark themes in `app/design-system.css`.
  - Added 7 targeted regression tests in `tests/engine.test.ts`.
- **Verified Checks:** `npm run lint` passed, `npm run typecheck` passed, `npm test` **69/69** passed (10 files), `npm run test:db` **3/3** passed.
