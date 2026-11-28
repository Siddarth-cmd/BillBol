# BillBol — Speak. Service. Bill.

BillBol helps independent Indian motorcycle, scooter and electric two-wheeler workshops record repairs as they happen. Owners create a garage, invite mechanics, assign jobs, request customer decisions and issue itemised invoices. Mechanics speak in English, Hindi or Hinglish and confirm the extracted work. Unknown prices stay unresolved until the garage supplies a price.

## Run locally

Use Node 24 and npm from the repository root.

```powershell
npm.cmd ci
Copy-Item .env.example .env.local
npm.cmd run dev
```

Fill the Supabase settings in .env.local before starting the server. Open http://localhost:3000/login. With no project configured the application displays setup instructions. A new garage starts empty. The original evaluator fixtures are available only to the development browser-test server with BILLBOL_TEST_FIXTURES=1. Historical competition materials in submission/ describe the earlier evaluator build.

## Configure Supabase and deploy

1. Select your intended staging Supabase project. With the Supabase CLI installed, run the following from the workspace. Initialise the local CLI configuration once if supabase/config.toml is absent.
   
   ```powershell
   supabase init
   supabase login
   supabase link --project-ref YOUR_PROJECT_REF
   supabase migration list
   supabase db push --dry-run
   supabase db push
   supabase migration list
   ```

   Compare local and remote versions 202611270001 through 202611270007 before and after pushing. For an existing project with tables created manually, reconcile the installed schema and migration history before pushing. The seven SQL files apply in filename order. The last migration enables job change events when the Supabase Realtime publication exists. Preserve the private schema outside the exposed Data API schemas.
2. Enable email/password authentication, email confirmation and a working SMTP sender. Set the Auth Site URL to the deployment origin. Allow that origin's /login and /recover redirects. A verified owner creates the garage. A mechanic signs in with the email bound to the invitation. Every invitation can be revoked. Customer access uses a time-limited private link. 
3. Configure NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in Vercel. Optional GEMINI_API_KEY and GEMINI_MODEL enable server-side extraction when selected on a job. The deterministic parser handles supported phrases without a model key. Browser recognition needs HTTPS or localhost, microphone permission and a compatible device/browser. Typing is always available.
4. Import the repository into Vercel with the Next.js preset, Node 24, npm ci, npm run build and the default output directory. Set the production and preview environment values independently and redeploy after changing public configuration. Optional WhatsApp Business delivery and signed callbacks require the server-side settings in [customer access setup](docs/customer-access.md). Click-to-chat needs no Meta credentials.
5. Use two staging accounts and a separate customer browser. Create an empty garage, issue an invitation, create an EV job, clarify a missing price, send an additional-repair link, record the customer's decision, finish work and submit for review. Issue the invoice, download its PDF, record a UPI payment, refresh in a second authorized session, and check stock, revenue and outstanding payments. Repeat a save and verify that no money or stock is counted twice.

Official references: [Supabase migration deployment](https://supabase.com/docs/guides/deployment/database-migrations) and [Next.js on Vercel](https://vercel.com/docs/frameworks/full-stack/nextjs).

## Data and access

Next.js App Router, React, strict TypeScript, Zod and PostgreSQL. The garage API validates authenticated users and delegates writes to permission-checked database functions. Garage membership and job assignment limit reads. The voice capture trigger stores confirmed transcripts in the same transaction as the repair operation. Prices retain their source. Invoice lines, discounts and configured tax are calculated in PostgreSQL. Owners can inspect payment records, low stock and invoice snapshots. A stock item must use the recorded part name and compatible unit for automatic consumption. Save the garage-approved selling price in Garage Memory for speech lookup.

The owner directory edits customers and vehicles through an audited RPC. Insights derive from persisted jobs, invoices, entries and confirmed captures. Revenue means invoiced value. Payments track collection separately. Client-measured intake time begins when the new-job form opens. Historical jobs without measurements are excluded from timing averages. Unsynced repair drafts are scoped to the account, garage, job version and tab. Browser speech providers can process audio externally. The app stores no raw microphone recordings.

## Verification and release

```powershell
npm.cmd test
npm.cmd run test:db
npm.cmd run lint
npm.cmd run typecheck
npx.cmd playwright install chromium
npm.cmd run e2e
npm.cmd run build
npm.cmd start
```

The account and finance integration suites apply the migrations to disposable PGlite databases. The older baseline suite tests migration 001 separately. Browser tests use synthetic jobs, simulated speech and an intercepted customer endpoint. Actual email delivery, mobile recognition quality, Realtime delivery, AI responses, WhatsApp receipts and multi-device operation need a configured staging deployment.

Before using customer records, verify tenant isolation using separate accounts, invite revocation, portal expiry, RLS, signed delivery callbacks, recovery redirects, backups and restoration. Keep the service-role key and provider tokens server-side. Configure a retention period and deletion process for transcripts, audit logs and backups. Pilot accuracy, revenue impact and noisy-workshop performance remain unmeasured.

[Current verification record and next step](PROGRESS.md)

[External dictation and competition usage record](WISPR_FLOW_USAGE.md)
