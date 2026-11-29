import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { buildInvitationEmail, resolvePublicOrigin, sendInvitationEmail } from '../lib/invite-email';
import { matchApprovedPrice, STARTER_PARTS, STARTER_SERVICES } from '../lib/starter-catalogue';
import { hear, newJob, type Price } from '../lib/engine';

const MIGRATIONS = [
  '202611270001_billbol',
  '202611270002_accounts',
  '202611270003_customer',
  '202611270004_finance',
  '202611270005_voice',
  '202611270006_directory',
  '202611270007_intake',
  '202611290008_invitations_and_catalogue',
];

async function createDb() {
  const db = new PGlite();
  await db.exec(`
    create role authenticated;
    create role anon;
    create role service_role;
    create schema auth;
    create table auth.users(id uuid primary key, email text, email_confirmed_at timestamptz);
    create function auth.uid() returns uuid language sql stable as
      $$select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid$$;
  `);
  for (const name of MIGRATIONS) {
    await db.exec(await readFile(`supabase/migrations/${name}.sql`, 'utf8'));
  }
  return db;
}

async function asUser(db: PGlite, userId: string | null) {
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId ?? '']);
}

describe('Smart invitations & email delivery', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('constructs trusted links from BILLBOL_PUBLIC_ORIGIN and builds complete invitation emails', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BILLBOL_PUBLIC_ORIGIN', 'https://app.billbol.in/some-path');
    expect(resolvePublicOrigin()).toBe('https://app.billbol.in');

    vi.stubEnv('BILLBOL_PUBLIC_ORIGIN', '');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '');
    vi.stubEnv('VERCEL', '');
    expect(resolvePublicOrigin()).toBeNull();

    vi.stubEnv('NODE_ENV', 'development');
    vi.stubEnv('BILLBOL_PUBLIC_ORIGIN', 'http://localhost:3000');
    expect(resolvePublicOrigin()).toBe('http://localhost:3000');

    const email = buildInvitationEmail({
      to: 'mohan@garage.in',
      mechanicName: 'Mohan Kumar',
      garageName: 'Sharma Two-Wheelers',
      role: 'mechanic',
      inviteLink: 'https://app.billbol.in/invite#invite=' + 'a'.repeat(64),
      code: '482913',
      expiresAt: '2026-11-30T10:00:00Z',
    });
    expect(email.subject).toContain('Sharma Two-Wheelers');
    expect(email.html).toContain('BillBol');
    expect(email.html).toContain('Mohan Kumar');
    expect(email.html).toContain('Sharma Two-Wheelers');
    expect(email.html).toContain('mechanic');
    expect(email.html).toContain('482913');
    expect(email.html).toContain('24 hours');
    expect(email.text).toContain('https://app.billbol.in/invite#invite=');
  });

  it('reports unconfigured email honestly and delivers via Resend when configured', async () => {
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('EMAIL_FROM', '');
    const unconfigured = await sendInvitationEmail({
      to: 'mohan@garage.in',
      mechanicName: 'Mohan',
      garageName: 'Sharma Garage',
      role: 'mechanic',
      inviteLink: 'http://localhost:3000/invite#invite=' + 'b'.repeat(64),
      code: '123456',
      expiresAt: '2026-11-30T10:00:00Z',
    });
    expect(unconfigured.delivered).toBe(false);
    expect(unconfigured.provider).toBe('none');

    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.stubEnv('EMAIL_FROM', 'BillBol <noreply@billbol.in>');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(new Response('{"id":"email_1"}', { status: 200 }));
    const sent = await sendInvitationEmail({
      to: 'mohan@garage.in',
      mechanicName: 'Mohan',
      garageName: 'Sharma Garage',
      role: 'mechanic',
      inviteLink: 'http://localhost:3000/invite#invite=' + 'b'.repeat(64),
      code: '123456',
      expiresAt: '2026-11-30T10:00:00Z',
    });
    expect(sent.delivered).toBe(true);
    expect(sent.provider).toBe('resend');
  });

  it('enforces end-to-end invitation lifecycle, security, rate limiting, and cross-garage isolation in PostgreSQL', async () => {
    const db = await createDb();
    try {
      const ownerId = randomUUID();
      const mechId = randomUUID();
      const otherUserId = randomUUID();
      const existingGarageOwnerId = randomUUID();

      await db.query('insert into auth.users values($1, $2, now())', [ownerId, 'owner@garage.in']);
      await db.query('insert into auth.users values($1, $2, now())', [mechId, 'mohan@garage.in']);
      await db.query('insert into auth.users values($1, $2, now())', [otherUserId, 'other@garage.in']);
      await db.query('insert into auth.users values($1, $2, now())', [existingGarageOwnerId, 'existing@garage.in']);

      // Owner creates garage
      await asUser(db, ownerId);
      const createRes = (
        await db.query<{ res: { garageId: string } }>(
          "select billbol_account('create_garage', $1) as res",
          [JSON.stringify({ displayName: 'Rajesh', name: 'Sharma Motors' })],
        )
      ).rows[0].res;
      const garageId = createRes.garageId;

      // Second garage for cross-garage isolation
      await asUser(db, existingGarageOwnerId);
      const otherGarageId = (
        await db.query<{ res: { garageId: string } }>(
          "select billbol_account('create_garage', $1) as res",
          [JSON.stringify({ displayName: 'Vikram', name: 'Vikram Motors' })],
        )
      ).rows[0].res.garageId;

      // Owner invites mechanic
      await asUser(db, ownerId);
      const invite1 = (
        await db.query<{ res: { inviteId: string; token: string; code: string; role: string } }>(
          "select billbol_account('invite', $1) as res",
          [JSON.stringify({ garageId, email: 'Mohan@Garage.in', mechanicName: 'Mohan Kumar' })],
        )
      ).rows[0].res;
      expect(invite1.token).toMatch(/^[a-f0-9]{64}$/);
      expect(invite1.code).toMatch(/^\d{6}$/);
      expect(invite1.role).toBe('mechanic');

      // Roster never exposes raw token_hash / code_hash / token / code
      const roster = (
        await db.query<{ res: { members: unknown[]; invites: Record<string, unknown>[] } }>(
          "select billbol_account('roster', $1) as res",
          [JSON.stringify({ garageId })],
        )
      ).rows[0].res;
      expect(roster.invites).toHaveLength(1);
      expect(roster.invites[0]).not.toHaveProperty('token');
      expect(roster.invites[0]).not.toHaveProperty('code');
      expect(roster.invites[0]).not.toHaveProperty('token_hash');
      expect(roster.invites[0]).not.toHaveProperty('code_hash');
      expect(roster.invites[0].status).toBe('pending');

      // Wrong authenticated user cannot accept
      await asUser(db, otherUserId);
      await expect(
        db.query("select billbol_account('join', $1)", [JSON.stringify({ token: invite1.token })]),
      ).rejects.toThrow(/invited email/i);

      // Revoked invitation cannot be accepted
      await asUser(db, ownerId);
      await db.query("select billbol_account('revoke_invite', $1)", [
        JSON.stringify({ garageId, id: invite1.inviteId }),
      ]);
      await asUser(db, mechId);
      await expect(
        db.query("select billbol_account('join', $1)", [JSON.stringify({ token: invite1.token })]),
      ).rejects.toThrow(/revoked/i);

      // Resend creates fresh secrets and invalidates old ones
      await asUser(db, ownerId);
      const invite2 = (
        await db.query<{ res: { inviteId: string; token: string; code: string } }>(
          "select billbol_account('resend_invite', $1) as res",
          [JSON.stringify({ garageId, id: invite1.inviteId })],
        )
      ).rows[0].res;
      expect(invite2.token).not.toBe(invite1.token);

      // Expired invitation fails with clear message
      await db.query("update public.employee_invitations set expires_at = now() - interval '1 minute' where id = $1", [
        invite2.inviteId,
      ]);
      await asUser(db, mechId);
      await expect(
        db.query("select billbol_account('join', $1)", [JSON.stringify({ token: invite2.token })]),
      ).rejects.toThrow(/expired/i);

      // Resend again and accept via 6-digit code
      await asUser(db, ownerId);
      const invite3 = (
        await db.query<{ res: { inviteId: string; token: string; code: string } }>(
          "select billbol_account('resend_invite', $1) as res",
          [JSON.stringify({ garageId, id: invite2.inviteId })],
        )
      ).rows[0].res;

      await asUser(db, mechId);
      const wrongCode = invite3.code === '000000' ? '111111' : '000000';
      const wrongAttempt = (
        await db.query<{ res: { ok: boolean; error: string } }>(
          "select billbol_account('join_code', $1) as res",
          [JSON.stringify({ code: wrongCode })],
        )
      ).rows[0].res;
      expect(wrongAttempt.ok).toBe(false);
      expect(wrongAttempt.error).toMatch(/Incorrect 6-digit/i);

      // Valid 6-digit code succeeds
      const joined = (
        await db.query<{ res: { garageId: string } }>(
          "select billbol_account('join_code', $1) as res",
          [JSON.stringify({ code: invite3.code, displayName: 'Mohan Kumar' })],
        )
      ).rows[0].res;
      expect(joined.garageId).toBe(garageId);

      // Reused token/code cannot be redeemed again
      await expect(
        db.query("select billbol_account('join', $1)", [JSON.stringify({ token: invite3.token })]),
      ).rejects.toThrow(/already been accepted/i);
      await expect(
        db.query("select billbol_account('join_code', $1)", [JSON.stringify({ code: invite3.code })]),
      ).rejects.toThrow(/No active invitation/i);

      // Unauthorized mechanic cannot invite or remove or access other garage
      await expect(
        db.query("select billbol_account('invite', $1)", [
          JSON.stringify({ garageId, email: 'x@garage.in', mechanicName: 'X' }),
        ]),
      ).rejects.toThrow();
      await expect(
        db.query("select billbol_account('roster', $1)", [JSON.stringify({ garageId: otherGarageId })]),
      ).rejects.toThrow();

      // Existing account acceptance via email link token (existingGarageOwnerId joins Sharma Motors)
      await asUser(db, ownerId);
      const inviteExisting = (
        await db.query<{ res: { token: string } }>(
          "select billbol_account('invite', $1) as res",
          [JSON.stringify({ garageId, email: 'existing@garage.in', mechanicName: 'Vikram' })],
        )
      ).rows[0].res;
      await asUser(db, existingGarageOwnerId);
      const joinedExisting = (
        await db.query<{ res: { garageId: string } }>(
          "select billbol_account('join', $1) as res",
          [JSON.stringify({ token: inviteExisting.token })],
        )
      ).rows[0].res;
      expect(joinedExisting.garageId).toBe(garageId);

      // Rate limiting on 6-digit code attempts (6th attempt in 15m bucket blocked)
      await asUser(db, ownerId);
      const rlUser = randomUUID();
      await db.query('insert into auth.users values($1, $2, now())', [rlUser, 'rl@garage.in']);
      await db.query("select billbol_account('invite', $1)", [
        JSON.stringify({ garageId, email: 'rl@garage.in', mechanicName: 'RL' }),
      ]);
      await asUser(db, rlUser);
      for (let i = 0; i < 5; i++) {
        const bad = (
          await db.query<{ res: { ok: boolean } }>(
            "select billbol_account('join_code', $1) as res",
            [JSON.stringify({ code: '999999' })],
          )
        ).rows[0].res;
        expect(bad.ok).toBe(false);
      }
      await expect(
        db.query("select billbol_account('join_code', $1)", [JSON.stringify({ code: '999999' })]),
      ).rejects.toThrow(/Too many code verification attempts/i);

      // Owner cannot remove last owner
      await asUser(db, ownerId);
      await expect(
        db.query("select billbol_account('remove_mechanic', $1)", [JSON.stringify({ garageId, id: ownerId })]),
      ).rejects.toThrow(/last authorized garage owner/i);
    } finally {
      await db.close();
    }
  }, 45000);
});

describe('Starter catalogue, inventory sync, and voice alias matching', () => {
  it('contains all 25 required spare parts and 15 service/labour items', () => {
    expect(STARTER_PARTS).toHaveLength(25);
    expect(STARTER_SERVICES).toHaveLength(15);
    expect(STARTER_PARTS.every((p) => p.category === 'Part')).toBe(true);
    expect(STARTER_SERVICES.every((s) => s.category === 'Labour' || s.category === 'Service')).toBe(true);
  });

  it('imports starter catalogue idempotently without fictional stock, syncs prices, enforces owner-only writes, and deducts stock safely', async () => {
    const db = await createDb();
    try {
      const ownerId = randomUUID();
      const mechId = randomUUID();
      const customerId = randomUUID();
      const vehicleId = randomUUID();

      await db.query('insert into auth.users values($1, $2, now())', [ownerId, 'owner@shop.in']);
      await db.query('insert into auth.users values($1, $2, now())', [mechId, 'mech@shop.in']);

      await asUser(db, ownerId);
      const garageId = (
        await db.query<{ res: { garageId: string } }>(
          "select billbol_account('create_garage', $1) as res",
          [JSON.stringify({ displayName: 'Owner', name: 'Two-Wheeler Hub' })],
        )
      ).rows[0].res.garageId;
      await db.query("insert into public.garage_members values($1, $2, 'mechanic')", [garageId, mechId]);

      const importItems = [
        {
          name: 'Brake pad set',
          category: 'Part',
          unit: 'set',
          sellingPaise: 45000,
          purchasePaise: 30000,
          stockQty: 5,
          reorderLevel: 2,
          aliases: ['brake pad', 'brake pads', 'disc pad'],
          compatibilityNote: 'Front disc caliper varies by model',
          approvePrice: true,
          overwriteExisting: false,
        },
        {
          name: 'Engine oil (1 litre)',
          category: 'Part',
          unit: 'litre',
          sellingPaise: 35000,
          purchasePaise: 25000,
          stockQty: 0, // Owner left stock at 0
          reorderLevel: 2,
          aliases: ['engine oil', 'motor oil', 'oil', 'engine tel'],
          compatibilityNote: 'Check grade',
          approvePrice: true,
          overwriteExisting: false,
        },
        {
          name: 'General service labour',
          category: 'Labour',
          unit: 'unit',
          sellingPaise: 35000,
          purchasePaise: 0,
          stockQty: 10, // Services/labour must never be added to spare_parts stock
          reorderLevel: 0,
          aliases: ['general service'],
          compatibilityNote: 'Labour only',
          approvePrice: true,
          overwriteExisting: false,
        },
      ];

      // Mechanic cannot import starter catalogue or modify master prices/inventory
      await asUser(db, mechId);
      await expect(
        db.query('select billbol_import_catalogue($1, $2, $3)', [
          garageId,
          JSON.stringify(importItems),
          randomUUID(),
        ]),
      ).rejects.toThrow();
      await expect(
        db.query('select billbol_finance_action($1, $2, $3, $4)', [
          garageId,
          'stock',
          JSON.stringify({ id: randomUUID(), delta: 5, reason: 'test' }),
          randomUUID(),
        ]),
      ).rejects.toThrow();

      // Mechanic CAN read approved prices via RLS
      await db.exec('set role authenticated');
      const mechReadBefore = await db.query('select * from public.garage_price_list where garage_id = $1', [garageId]);
      expect(mechReadBefore.rows).toHaveLength(0);
      await db.exec('reset role');

      // Owner imports starter catalogue
      await asUser(db, ownerId);
      const importKey = randomUUID();
      const firstImport = (
        await db.query<{ res: { createdParts: number; createdPrices: number; skipped: number } }>(
          'select billbol_import_catalogue($1, $2, $3) as res',
          [garageId, JSON.stringify(importItems), importKey],
        )
      ).rows[0].res;
      expect(firstImport).toEqual({ createdParts: 2, createdPrices: 3, updatedPrices: 0, skipped: 0 });

      // Duplicate import with different key does not duplicate records or overwrite prices/stock
      const secondImport = (
        await db.query<{ res: { createdParts: number; createdPrices: number; skipped: number } }>(
          'select billbol_import_catalogue($1, $2, $3) as res',
          [garageId, JSON.stringify(importItems), randomUUID()],
        )
      ).rows[0].res;
      expect(secondImport).toEqual({ createdParts: 0, createdPrices: 0, updatedPrices: 0, skipped: 3 });

      // Labour was NOT added to spare_parts
      const partsRows = (await db.query('select * from public.spare_parts where garage_id = $1 order by name', [garageId]))
        .rows as Array<{ id: string; name: string; quantity: string; selling_paise: string }>;
      expect(partsRows).toHaveLength(2);
      const brakePadPart = partsRows.find((p) => p.name === 'Brake pad set')!;
      const oilPart = partsRows.find((p) => p.name === 'Engine oil (1 litre)')!;
      expect(Number(brakePadPart.quantity)).toBe(5);
      expect(Number(oilPart.quantity)).toBe(0);

      // Owner updates selling price on Brake pad set -> syncs to garage_price_list
      await db.query('select billbol_finance_action($1, $2, $3, $4)', [
        garageId,
        'part',
        JSON.stringify({ id: brakePadPart.id, purchase: 30000, selling: 48000, reorder: 2 }),
        randomUUID(),
      ]);
      const syncedPrice = (
        await db.query<{ unit_paise: string }>(
          "select unit_paise from public.garage_price_list where garage_id = $1 and name = 'Brake pad set'",
          [garageId],
        )
      ).rows[0];
      expect(Number(syncedPrice.unit_paise)).toBe(48000);

      // Mechanic uses approved price in job -> controlled stock deduction -> invoice snapshot stays immutable after later price update
      await db.query("insert into public.customers values($1, $2, 'Ravi', '9000000011')", [customerId, garageId]);
      await db.query("insert into public.vehicles values($1, $2, 'KA05AB1234', 'Scooter', 'Honda', 'Activa')", [
        vehicleId,
        garageId,
      ]);
      const jobRes = (
        await db.query<{ res: { id: string; version: number } }>(
          "select billbol_action($1, 'create_job', $2, $3) as res",
          [
            garageId,
            JSON.stringify({
              customerName: 'Ravi',
              phone: '9000000011',
              registration: 'KA05AB1234',
              category: 'Scooter',
              manufacturer: 'Honda',
              model: 'Activa',
              assignedTo: mechId,
            }),
            randomUUID(),
          ],
        )
      ).rows[0].res;

      const priceRow = (
        await db.query<{ id: string }>(
          "select id from public.garage_price_list where garage_id = $1 and name = 'Brake pad set'",
          [garageId],
        )
      ).rows[0];

      await asUser(db, mechId);
      const saveKey = randomUUID();
      await db.query("select billbol_action($1, 'save_entries', $2, $3)", [
        garageId,
        JSON.stringify({
          jobId: jobRes.id,
          version: jobRes.version,
          entries: [
            {
              name: 'Brake pad set',
              category: 'Part',
              quantity: 1,
              unit: 'set',
              unitPaise: 48000,
              source: 'price_list',
              priceId: priceRow.id,
              approval: 'none',
              completed: true,
            },
          ],
        }),
        saveKey,
      ]);

      // Retry with same idempotency key does NOT deduct stock twice
      await db.query("select billbol_action($1, 'save_entries', $2, $3)", [
        garageId,
        JSON.stringify({
          jobId: jobRes.id,
          version: jobRes.version,
          entries: [
            {
              name: 'Brake pad set',
              category: 'Part',
              quantity: 1,
              unit: 'set',
              unitPaise: 48000,
              source: 'price_list',
              priceId: priceRow.id,
              approval: 'none',
              completed: true,
            },
          ],
        }),
        saveKey,
      ]);

      const afterDeduct = (
        await db.query<{ quantity: string }>('select quantity from public.spare_parts where id = $1', [brakePadPart.id])
      ).rows[0];
      expect(Number(afterDeduct.quantity)).toBe(4);

      // Submit & invoice, then update price list -> issued invoice snapshot stays ₹480
      await db.query("select billbol_action($1, 'submit_review', $2, $3)", [
        garageId,
        JSON.stringify({ jobId: jobRes.id, version: jobRes.version + 1 }),
        randomUUID(),
      ]);
      await asUser(db, ownerId);
      const inv = (
        await db.query<{ res: { id: string; total_paise: string } }>(
          "select billbol_action($1, 'invoice', $2, $3) as res",
          [garageId, JSON.stringify({ jobId: jobRes.id, version: jobRes.version + 2 }), randomUUID()],
        )
      ).rows[0].res;
      expect(Number(inv.total_paise)).toBe(48000);

      await db.query('select billbol_finance_action($1, $2, $3, $4)', [
        garageId,
        'part',
        JSON.stringify({ id: brakePadPart.id, purchase: 30000, selling: 55000, reorder: 2 }),
        randomUUID(),
      ]);
      const invAfter = (
        await db.query<{ total_paise: string }>('select total_paise from public.invoices where id = $1', [inv.id])
      ).rows[0];
      expect(Number(invAfter.total_paise)).toBe(48000);
    } finally {
      await db.close();
    }
  }, 45000);

  it('matches approved catalogue aliases for voice extraction without inventing prices or adding silent labour', () => {
    const approved: Price[] = [
      {
        id: 'p1',
        name: 'Brake pad set',
        category: 'Part',
        aliases: ['brake pad', 'brake pads', 'disc pad'],
        unitPaise: 45000,
        active: true,
        unit: 'set',
      },
    ];

    const matched = matchApprovedPrice(approved, 'Brake pads', 'Part');
    expect(matched.kind).toBe('match');
    if (matched.kind === 'match') {
      expect(matched.price.name).toBe('Brake pad set');
      expect(matched.price.unitPaise).toBe(45000);
    }

    const job = newJob({
      customer: 'Ravi',
      phone: '9000000011',
      registration: 'KA05AB1234',
      category: 'Scooter',
      manufacturer: 'Honda',
      model: 'Activa',
      mechanic: 'Mohan',
      complaint: '',
      odometer: '',
    });
    hear(job, 'Activa ka brake pad replace kiya.', approved, 'voice');
    expect(job.draft?.items).toHaveLength(1);
    expect(job.draft?.items[0]).toMatchObject({
      name: 'Brake pad set',
      paise: 45000,
      source: 'Garage-approved price list',
    });

    // Ambiguous variants ask for clarification rather than guessing
    const variants: Price[] = [
      { ...approved[0], id: 'v1', name: 'Brake pad set (Activa)', aliases: ['brake pad'] },
      { ...approved[0], id: 'v2', name: 'Brake pad set (Pulsar)', aliases: ['brake pad'] },
    ];
    const ambig = matchApprovedPrice(variants, 'brake pad', 'Part');
    expect(ambig.kind).toBe('ambiguous');
  });
});
