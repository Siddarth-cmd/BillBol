<p align="center">
  <img src="public/icon.svg" alt="BillBol logo" width="64" height="64" />
</p>

<h1 align="center">BillBol</h1>
<p align="center"><strong>Speak. Repair. Bill.</strong></p>
<p align="center">
  A voice-first garage management assistant built for India's independent two-wheeler garages.
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-16.4.6-101113?style=flat-square" alt="Next.js 16.4.6" />
  <img src="https://img.shields.io/badge/TypeScript-5.9.3-101113?style=flat-square" alt="TypeScript 5.9.3" />
  <img src="https://img.shields.io/badge/Supabase-PostgreSQL%20%2B%20RLS-101113?style=flat-square" alt="Supabase PostgreSQL RLS" />
  <img src="https://img.shields.io/badge/Groq-GPT%20OSS%20120B%20%2B%20Whisper-F97316?style=flat-square" alt="Groq AI" />
  <img src="https://img.shields.io/badge/Docker-Compose%20Ready-F97316?style=flat-square" alt="Docker Compose Ready" />
  <a href="LICENSE"><img src="https://img.shields.io/badge/License-MIT-101113?style=flat-square" alt="License: MIT" /></a>
</p>

<p align="center">
  <a href="https://bill-bol-siddarthn673-1189s-projects.vercel.app"><strong>Live Demo</strong></a> ·
  <a href="https://github.com/Siddarth-cmd/BillBol"><strong>GitHub Repository</strong></a> ·
  <a href="#quick-start--no-api-keys-required"><strong>Quick Start (Docker)</strong></a>
</p>

---

## About BillBol

BillBol helps independent Indian motorcycle, scooter, and electric two-wheeler mechanics turn natural Hinglish repair updates into structured job cards, customer approvals, and itemized invoices — without interrupting hands-on workshop work.

### The Problem

- Mechanics work with oily hands and cannot stop mid-repair to type into complex billing software.
- Paper job cards and verbal estimates are easily forgotten before closing time.
- Missed spare parts and unlogged labour charges lead to revenue leakage and customer billing disputes.

### Our Solution

**Speak → Extract → Clarify → Confirm → Invoice**

Mechanics dictate repairs in natural Hinglish or English. BillBol extracts parts, quantities, and labour, sources prices strictly from mechanic input or owner-approved Garage Memory (never inventing prices), asks concise clarification questions for missing details, deducts stock only on confirmed completed work, and generates itemized invoices and PDF receipts.

---

## Key Features

- **Hinglish Voice-First Logging:** Supports mixed Hindi/English repair phrases, spoken numbers (`teen sau pachaas`, `dedh sau`, `dhai sau`), **Hold to Speak**, **Tap to Speak**, and **Sunset VoiceBeam** feedback.
- **Wispr Flow-Compatible Dictation:** Native editable transcript field accepts external dictation seamlessly without activating BillBol's built-in microphone.
- **Intelligent Extraction & Clarification:** Uses Groq (`openai/gpt-oss-120b` structured JSON) with Groq Whisper (`whisper-large-v3-turbo`) fallback in cloud mode, or the deterministic local parser (`lib/engine.ts`) in keyless prototype mode.
- **Owner-Approved Pricing & Garage Memory:** Owners manage approved part/service/labour rates, import a 40-item two-wheeler starter catalogue, and link selling prices to spare-parts inventory.
- **Inventory & Role-Based Workspaces:** Separate Owner and Mechanic workspaces; stock deducts atomically only on confirmed completed repairs (`Out of stock`, `Low stock`, `In stock`, `Archived`).
- **Secure Mechanic Invitations:** Email + 6-digit code onboarding (`/invite`) via Gmail SMTP (Nodemailer) or Resend, with copy-link fallback.
- **Customer Portal, PDF & WhatsApp Sharing:** Expiring private customer links for repair progress, explicit approve/reject decisions, downloadable PDF invoices (`jsPDF`), click-to-chat WhatsApp sharing, and payment tracking.
- **Light & Dark Themes:** Responsive automotive SaaS interface across mobile and desktop viewports.

---

## Application Modes

Both modes coexist in the same repository without compromising production security:

| Capability | Docker Prototype (Keyless) | Live Cloud Application (Vercel + Supabase) |
|---|---|---|
| Credentials required | **None** (no `.env` or API keys) | Supabase, Groq, Gmail SMTP / Resend |
| Data persistence | Isolated browser `localStorage` | Hosted PostgreSQL with Row Level Security (9 migrations) |
| Repair extraction | Deterministic local Hinglish parser (`lib/engine.ts`) | Groq GPT OSS 120B + Whisper fallback + local parser |
| Core workflow | Repair logging, clarification, invoice calculation | Full multi-user owner/mechanic/customer workflows |

---

## Quick Start — No API Keys Required

Run the self-contained BillBol prototype with **zero API keys, zero Supabase credentials, and no `.env` file**:

```bash
git clone https://github.com/Siddarth-cmd/BillBol.git
cd BillBol
docker compose up --build
```

1. Open **http://localhost:3000** in your browser.
2. Click **Try prototype** (opens `/demo` with isolated local storage).
3. Try this sample Hinglish repair update:
   > `Activa ka engine oil change kiya 350 rupees, brake pads replace kiye 450 rupees aur labour 200 rupees.`
   - **Expected result:** 3 separated repair items (`Engine oil` ₹350, `Brake pads` ₹450, `Labour` ₹200) and a **₹1,000** subtotal.

To stop the container:

```bash
docker compose down
```

---

## Live Demo

- **Production URL:** https://bill-bol-siddarthn673-1189s-projects.vercel.app

The hosted deployment runs the configured cloud experience with Supabase Auth, PostgreSQL persistence, Groq extraction, and Gmail SMTP mechanic invitations.

---

## Technology Stack

| Layer | Technology |
|---|---|
| Framework & UI | Next.js `16.4.6` (App Router), React `19.3.1`, TypeScript `5.9.3`, Lucide icons |
| Database & Auth | Supabase Auth, PostgreSQL (9 migrations + RLS), Zod `4.6.7` |
| Voice & AI | Web Speech API, Groq (`openai/gpt-oss-120b` & `whisper-large-v3-turbo`), optional Gemini, Wispr Flow-compatible input |
| Email & PDF | Nodemailer `10.6.1` (Gmail SMTP) / Resend, `jsPDF` `4.2.1` |
| Testing & Deploy | Vitest `4.1.12`, PGlite, Playwright, Docker Compose, Vercel |

---

## Architecture

```mermaid
flowchart LR
    A[Mechanic Voice or Text Input] --> B[Editable Transcript]
    B --> C{Cloud Keys Configured?}
    C -- No: Docker Prototype --> D[Local Hinglish Parser<br/>lib/engine.ts]
    C -- Yes: Production --> E[Groq GPT OSS 120B /<br/>Whisper Fallback]
    D --> F[Validation & Clarification]
    E --> F
    F --> G[Owner/Mechanic Confirmation]
    G --> H[Inventory Deduction &<br/>Itemized Invoice / PDF]
```

---

## External Dependencies & Fallback Strategy

- **Supabase unconfigured:** Landing page and sign-in screen surface **Try prototype** (`/demo`) using isolated local storage; real garage routes remain protected.
- **Groq unavailable:** Falls back to the deterministic local Hinglish parser where supported and displays a clear configuration/unavailable notice rather than inventing prices.
- **Whisper unavailable:** Uses browser `SpeechRecognition` or the editable transcript field.
- **Gmail SMTP / Resend unavailable:** Reports delivery status honestly and provides copy-link and 6-digit code sharing fallback.
- **WhatsApp Business unconfigured:** Uses manual WhatsApp click-to-chat (`wa.me`) invoice sharing.

---

## Wispr Flow Usage

BillBol supports Wispr Flow through its native, labelled `<textarea>` repair transcript editor (`TranscriptField`). Mechanics using Wispr Flow on desktop or mobile can place focus in the repair update box and dictate directly in Hinglish or English without activating BillBol's built-in microphone, then review and submit the update. This uses standard OS/input-level dictation compatibility rather than a proprietary Wispr Flow SDK.

---

## Testing

```powershell
npm.cmd run lint       # ESLint
npm.cmd run typecheck  # TypeScript strict check
npm.cmd test           # Unit, API & PGlite workflow tests
npm.cmd run test:db    # PostgreSQL RLS & finance integration suites
npm.cmd run build      # Next.js production build
```

Detailed evidence and environment matrices are recorded in [QA_REPORT.md](QA_REPORT.md) and [SUBMISSION_READINESS.md](SUBMISSION_READINESS.md).

---

## Security

- **Supabase Row Level Security:** Tenant isolation across garages, jobs, customers, vehicles, inventory, invoices, and payments.
- **Role-Based Authorization:** Server-side checks enforce owner-only pricing, bulk stock setup, team invitations, and invoice finalization.
- **Server-Side Secrets & Financial Integrity:** API keys and SMTP credentials stay strictly server-side; all billing totals, taxes, and stock movements run inside idempotent PostgreSQL RPCs.
- **Isolated Prototype:** Keyless prototype data stays in browser `localStorage` and cannot access or bypass production Supabase data.

---

## Future Roadmap

- Expanded regional Indian language support beyond Hindi/Hinglish and Indian English.
- Stronger offline-first queueing and sync for low-connectivity workshops.
- Guided onboarding and pilot deployments with independent two-wheeler garages.
- Further noise-robust voice recognition and scalable transactional messaging integrations.

---

## License

BillBol is licensed under the MIT License. See the [LICENSE](LICENSE) file for details.

---

## Author

**Siddarth N**  
GitHub: [https://github.com/Siddarth-cmd](https://github.com/Siddarth-cmd)  
Project: **BillBol**

*Built to help mechanics spend less time typing and more time repairing.*
