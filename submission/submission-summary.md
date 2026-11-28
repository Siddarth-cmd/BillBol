# BillBol

**Speak. Service. Bill.**

Indian two-wheeler mechanics often have a spanner in one hand and the next repair in mind. If a completed adjustment misses the job card, it can miss the bill. BillBol lets a mechanic describe the work in Hinglish while standing beside the vehicle.

For “brake pads replace kiye, engine oil one litre, labour teen sau,” the workflow captures three proposed entries. The mechanic supplies missing prices one at a time and confirms what to save. An owner can review the work and prepare an itemised rupee receipt for WhatsApp. Customer approval, work completion and billing are separate decisions.

The product combines job-specific voice capture, clarification of missing prices, corrections with a traceable history and visibility into work awaiting billing. A typed path gives evaluators a way to exercise the workflow without a microphone. The primary audience is independent motorcycle and scooter workshops. Riders benefit from a clearer record of what they authorised and what they are paying for.

**Impact evidence** — The concrete ₹1,030 repair scenario is an example invoice. The proposed pilot will compare observed repairs with final invoices and measure recording time and voice adoption. [Measurement plan](india-impact.md)

**Technical implementation** — Next.js and TypeScript provide the interface and server routes. Supabase Auth and PostgreSQL protect garage records. Browser speech recognition, a Hinglish parser and optional server-side Gemini extraction turn transcripts into proposals. PostgreSQL enforces stock movements, invoice amounts and payment balances. Vitest, Playwright and PGlite exercise the workflow. [Project README](../README.md)

## Submission links

- GitHub repository — [insert published repository URL]
- Deployed application — [insert verified deployment URL]
- Three-minute screen recording — [insert recording URL after filming]
- Wispr Flow usage — The developer confirmed that Wispr Flow was not used during development. BillBol supports external dictation through standard editable fields. An installed-device demonstration remains pending. [Usage and verification record](../WISPR_FLOW_USAGE.md)

