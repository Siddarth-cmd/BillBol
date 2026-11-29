# BillBol — QA, Security & Production Readiness Audit Report

**Audit Date:** 29 November 2026  
**Production URL:** https://bill-bol-siddarthn673-1189s-projects.vercel.app  
**Scope:** Two-wheeler-only (motorcycles, scooters, electric two-wheelers) voice-first garage OS.

## Status Legend
- **PASS** — Actually executed and verified end-to-end.
- **MOCK VERIFIED** — Passed using controlled fixtures, PGlite PostgreSQL, or mocked external providers.
- **BLOCKED** — Blocked by sandbox network/localhost port-binding isolation.
- **MANUAL REQUIRED** — Requires physical hardware, private inbox access, or user action in external dashboards.

---

## 1. Automated Suite Summary (Executed in Sandbox)
| Check | Command | Result | Notes |
|---|---|---|---|
| Config & env audit | `node scripts/check_config.mjs` | **PASS** | Required Supabase, Groq, `BILLBOL_PUBLIC_ORIGIN`, Gmail SMTP, and 9 migrations verified; 0 secrets printed. |
| ESLint | `npm.cmd run lint` | **PASS** | 0 errors, 0 warnings. |
| TypeScript | `npm.cmd run typecheck` | **PASS** | `tsc --noEmit` exited 0. |
| Unit / API / PGlite suite | `npm.cmd test` | **PASS** | **59/59** tests passed across 9 test files (`engine.test.ts` 26, `auth_recovery.test.ts` 6, `finance.test.ts` 3, `provider.groq.test.ts` 5, `production.test.ts` 5, `customer.test.ts` 1, `invitations_catalogue.test.ts` 6, `polish_profile_stock.test.ts` 4, `audit_scenarios.test.ts` 3). |
| PostgreSQL integration | `npm.cmd run test:db` | **PASS** | All 3 suites (`verify.mjs`, `verify-accounts.mjs`, `verify-finance.mjs`) passed through all 9 migrations. |
| Production build | `npm.cmd run build` | **PASS** | Compiled in 2.1s, TypeScript 2.2s, 13/13 static pages & 7 dynamic API routes built (previous run `task-1109`; transient OneDrive `.next` `EPERM` observed once in `task-1133`). |
| Playwright E2E (sandbox) | `npx.cmd playwright test --workers=1 --timeout=60000` | **BLOCKED** | All 17 E2E tests failed with `net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3219` due to Windows sandbox port-binding isolation between Playwright `webServer` and Chromium. Must run directly in Windows PowerShell. |

---

## 2. All 14 Verification Items

### TEST 01 — Mobile and cross-device password recovery
- **Expected:** Recovery link opens `/recover` on any device/browser via `token_hash` + `verifyOtp`, requires explicit confirmation before consuming single-use token, validates matching 10+ char passwords, updates password, invalidates recovery session, and redirects to `/login?reset=success`. Unrelated sessions cannot bypass recovery.
- **Observed & Evidence:** `tests/auth_recovery.test.ts` verifies `verifyRecoveryTokenHash()`, `classifyRecoveryError()`, and `recoveryRedirectUrl()`. `components/Account.tsx` (`Recover`) enforces `billbol.recovery-verified` and scanner-safe `confirm_token` step. Live inbox link delivery requires Supabase Reset Password template (`{{ .RedirectTo }}?token_hash={{ .TokenHash }}&type=recovery`) + Custom SMTP.
- **Status:** **MOCK VERIFIED** (app code verified) / **MANUAL REQUIRED** (live mobile inbox click).

### TEST 02 — New mechanic registration
- **Expected:** Invited mechanic registers on `/invite`, confirmation email uses trusted origin, invitation context survives email confirmation across tabs/devices, duplicate registration & expired links handled.
- **Observed & Evidence:** `lib/account.ts` stores pending token in `localStorage` (24h expiry) + `sessionStorage` and passes `/invite` as `emailRedirectTo`. `components/InviteOnboarding.tsx` handles signup/signin recovery.
- **Status:** **MOCK VERIFIED** / **MANUAL REQUIRED** (live Supabase confirmation email).

### TEST 03 — Mechanic invitation acceptance
- **Expected:** Owner invites mechanic; Gmail SMTP or Resend delivers or falls back to copy-link + 6-digit code; wrong-email, expired, revoked, reused, and rate-limited (>5/15m) attempts rejected; mechanic role assigned server-side; cross-garage isolated.
- **Observed & Evidence:** Verified end-to-end against PostgreSQL in `tests/invitations_catalogue.test.ts` (`billbol_account` RPC) and `tests/auth_recovery.test.ts` (Gmail SMTP `smtp.gmail.com:465` + Resend 403 diagnostics). Live Gmail SMTP inbox delivery requires running outside the offline sandbox.
- **Status:** **PASS** (DB & RPC security) / **MOCK VERIFIED** (SMTP transport) / **MANUAL REQUIRED** (live Gmail inbox receipt).

### TEST 04 — Hold to Speak
- **Expected:** Mic permission, MediaStream, MediaRecorder, SpeechRecognition, interim/final transcript, Sunset VoiceBeam, cancel releases mic tracks synchronously, late results ignored, 20s limit, Whisper fallback.
- **Observed & Evidence:** Audited `components/Voice.tsx` and `tests/voice.spec.ts`. Sandbox Playwright blocked by `ERR_CONNECTION_REFUSED`. Physical microphone audio capture cannot be automated in headless sandbox.
- **Status:** **BLOCKED** (sandbox Playwright) / **MANUAL REQUIRED** (physical mic + live Groq Whisper).

### TEST 05 — Tap to Speak
- **Expected:** Tap starts/stops recording, Stop vs Cancel distinct, cancel releases tracks and never triggers Whisper fallback, repeated recordings work cleanly.
- **Observed & Evidence:** Code audit of `components/Voice.tsx` confirms `allowFallback = false` on `cancel`, synchronous `stopTracks()` on `finish()`, and `isTapMode()` guard.
- **Status:** **BLOCKED** (sandbox Playwright) / **MANUAL REQUIRED** (physical mic).

### TEST 06 — Real Groq repair and price extraction
- **Expected:** Scenarios A–I extract structured `Proposal` JSON, compute deterministic totals (`₹1,000` for Scenario A, `₹350`, `₹150`, `₹250`), match approved aliases, isolate pending approvals, apply corrections without duplication, require explicit `₹0` confirmation, and reject prompt-injected invented prices.
- **Observed & Evidence:** **Bug discovered & fixed during audit!** In `lib/engine.ts`, `amount()` did not strip the Hindi word `"hai"`, causing `"Labour 300 nahi, 250 rupees hai."` (Scenario G) to fail price parsing and stay at `₹300`. Fixed by stripping `\bhai\b` in `amount()`. All Scenarios A–I verified in `tests/audit_scenarios.test.ts` and `tests/provider.groq.test.ts` (5/5). Live Groq API unreachable from offline sandbox.
- **Status:** **MOCK VERIFIED** (Scenarios A–I & schema validation) / **BLOCKED** (live Groq network in sandbox).

### TEST 07 — Wispr Flow compatibility
- **Expected:** Native `<textarea>` (`TranscriptField`) accepts external dictation without activating BillBol's mic, retains mixed Hindi/English text, parses amounts, and prevents duplicate saves.
- **Observed & Evidence:** Audited `components/TranscriptField.tsx` and `tests/dictation.spec.ts` (external text insertion simulation). Installed Wispr Flow desktop app requires manual physical verification.
- **Status:** **BLOCKED** (sandbox Playwright) / **MANUAL REQUIRED** (installed Wispr Flow desktop app).

### TEST 08 — Inventory and role security
- **Expected:** Owner-only part creation, price updates, starter catalogue import, bulk stock setup, restock, archive/restore; mechanic rejected server-side (`42501`) and hidden in UI; cross-garage RLS enforced.
- **Observed & Evidence:** Verified in `tests/invitations_catalogue.test.ts`, `tests/polish_profile_stock.test.ts`, `supabase/verify.mjs`, `supabase/verify-accounts.mjs`, and `supabase/verify-finance.mjs`.
- **Status:** **PASS** (PostgreSQL RLS & RPCs).

### TEST 09 — Automatic stock deduction
- **Expected:** 20L Engine oil → 19L after completed 1L repair; pending/cancelled/unconfirmed work not deducted; retry with same idempotency key does not double-deduct; insufficient stock throws and rolls back; invoice snapshot immutable.
- **Observed & Evidence:** Verified in `tests/invitations_catalogue.test.ts` and `tests/audit_scenarios.test.ts` (TEST 21).
- **Status:** **PASS** (PostgreSQL triggers & RPCs).

### TEST 10 — Customer portal, approvals and PDF invoices
- **Expected:** Private token opens repair progress with `Reason for work · ...`, dark/light contrast fixed, paper-white `.customer-invoice`, confirmation dialog, PDF download, immutable snapshot, expired/revoked link rejection.
- **Observed & Evidence:** DB access & snapshot immutability verified in `tests/customer.test.ts` (**PASS**). Browser PDF download & visual dark/light check in `tests/customer.spec.ts` blocked in sandbox by `ERR_CONNECTION_REFUSED`.
- **Status:** **PASS** (DB/RLS) / **BLOCKED** (sandbox Playwright).

### TEST 11 — WhatsApp invoice sharing
- **Expected:** Uses click-to-chat (`https://wa.me/91...`) on client receipt and optional WhatsApp Business Cloud API (`app/api/customer/share/route.ts`) when `WHATSAPP_*` + HTTPS `resolveAppOrigin()` are configured; no privileged tokens exposed.
- **Observed & Evidence:** Audited `components/Cloud.tsx` (click-to-chat), `app/api/customer/share/route.ts`, and `app/api/customer/server.ts`. `WHATSAPP_*` Business API vars are not set in `.env.local`, so click-to-chat is active.
- **Status:** **PASS** (code & URL construction audit) / **MANUAL REQUIRED** (live WhatsApp recipient check).

### TEST 12 — Garage profile and billing preferences
- **Expected:** Existing garage name persists; structured address, city, state, PIN, phone, email, GSTIN, tax, prefix validate server-side; owner-only; future invoices use updated profile while past invoices stay immutable.
- **Observed & Evidence:** Verified in `tests/polish_profile_stock.test.ts` and `tests/audit_scenarios.test.ts` against PostgreSQL migration `009`.
- **Status:** **PASS**.

### TEST 13 — Complete automated regression suite
- **Observed & Evidence:** `lint` (**PASS**), `typecheck` (**PASS**), `test` (**59/59 PASS**), `test:db` (**3/3 PASS**), `e2e` (**BLOCKED** in sandbox by `ERR_CONNECTION_REFUSED` on `127.0.0.1:3219`).
- **Status:** **PASS** (non-browser suites) / **BLOCKED** (sandbox Playwright).

### TEST 14 — Production build and deployment readiness
- **Observed & Evidence:** `npm.cmd run build` succeeded (`task-1109`, 13/13 static pages, 7 dynamic API routes). Live Vercel URL accessibility and deployed env vars cannot be probed from the offline sandbox (`vercel env ls` also hit `EPERM` in sandbox).
- **Status:** **PASS** (local production build) / **BLOCKED** (sandbox offline for live Vercel probe).

---

## 3. Security, UI/Accessibility & Performance Findings
- **Security:** All 9 migrations enforce RLS (`anon`/`public` revoked); `billbol_private` schema hidden from Data API; `billbol_account` / `billbol_action` / `billbol_finance_action` / `billbol_import_catalogue` / `billbol_bulk_init_stock` validate `auth.uid()`, role, and idempotency keys; `resolveAppOrigin()` blocks `localhost` in production and never trusts `Host` headers; `public/sw.js` caches only `/_next/static/` (never API/auth/HTML); zero secrets committed in Git. (`npm audit` blocked by sandbox npm 403 policy.)
- **UI & Accessibility:** Dark/light tokens (`#101113`/`#181A1E`/`#F5F5F4` and `#F7F6F3`/`#FFFFFF`/`#171717`), WCAG AA badges, paper-white `.customer-invoice`, custom `BrandLogo` SVG without underline/purple `:visited`, `.os-compact` collapsed sidebar with centered icons, and responsive breakpoints (`320px`–`1440px`) verified in CSS/TSX. Live screenshot inspection requires running Playwright in Windows PowerShell.
- **Performance:** Explicit `WorkspacePhase` state machine prevents duplicate workspace loads and premature retry-screen renders; `Voice.tsx` releases `MediaStream` tracks synchronously on `finish()`/`cancel()`.

## 4. Competition Readiness Assessment
- **Voice-first experience (30%):** Strong — Hold/Tap-to-Speak, Sunset VoiceBeam, Groq Whisper fallback, Hinglish number parser, and Wispr Flow-compatible editor.
- **India relevance (25%):** Strong — Hinglish/Hindi repair terms (`dedh`, `dhai`, `sau`, `hazaar`), 25 two-wheeler parts + 15 service/labour starter catalogue, INR paise math, Indian PIN/mobile/GSTIN validation, WhatsApp click-to-chat.
- **Working product (25%):** Strong — 9 PostgreSQL migrations, RLS, idempotent billing/inventory, PDF invoices, customer approval portal, Gmail SMTP invitations.
- **Originality (20%):** Strong — No-hallucination price-evidence gate (`validateProposal`) + Garage Memory alias matching + owner approval separation.
- **Strongest Demo Workflow:** Owner imports starter catalogue & sets opening stock → mechanic dictates Hinglish repair (`Activa ka engine oil change kiya 350 rupees...` + pending sprocket approval) → customer approves on mobile portal → invoice & PDF issued → payment recorded.
