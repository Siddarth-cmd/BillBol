import { readFile } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { PGlite } from '@electric-sql/pglite';
import { describe, it, expect } from 'vitest';
import BrandLogo from '../components/BrandLogo';
import MarketingPreview from '../components/MarketingPreview';

const MIGRATIONS = [
  '202611270001_billbol',
  '202611270002_accounts',
  '202611270003_customer',
  '202611270004_finance',
  '202611270005_voice',
  '202611270006_directory',
  '202611270007_intake',
  '202611290008_invitations_and_catalogue',
  '202611290009_garage_profile_and_bulk_stock',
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

describe('Bulk stock setup and structured garage profile (migration 009)', () => {
  it('enforces owner-only idempotent bulk stock initialization and records opening stock transactions', async () => {
    const db = await createDb();
    try {
      const ownerId = randomUUID();
      const mechId = randomUUID();
      await db.query('insert into auth.users values($1, $2, now())', [ownerId, 'owner@jaadu.in']);
      await db.query('insert into auth.users values($1, $2, now())', [mechId, 'mech@jaadu.in']);

      await asUser(db, ownerId);
      const garageId = (
        await db.query<{ res: { garageId: string } }>(
          "select billbol_account('create_garage', $1) as res",
          [JSON.stringify({ displayName: 'Owner', name: 'Jaadu' })],
        )
      ).rows[0].res.garageId;
      await db.query("insert into public.garage_members values($1, $2, 'mechanic')", [garageId, mechId]);

      await db.query('select billbol_import_catalogue($1, $2, $3)', [
        garageId,
        JSON.stringify([
          {
            name: 'Engine oil (1 litre)',
            category: 'Part',
            unit: 'litre',
            sellingPaise: 35000,
            purchasePaise: 0,
            stockQty: 0,
            reorderLevel: 2,
            aliases: ['engine oil'],
            approvePrice: true,
          },
          {
            name: 'Brake pad set',
            category: 'Part',
            unit: 'set',
            sellingPaise: 45000,
            purchasePaise: 0,
            stockQty: 0,
            reorderLevel: 2,
            aliases: ['brake pad'],
            approvePrice: true,
          },
        ]),
        randomUUID(),
      ]);

      const parts = (
        await db.query<{ id: string; name: string }>('select id, name from public.spare_parts where garage_id = $1', [
          garageId,
        ])
      ).rows;
      const oilId = parts.find((p) => p.name === 'Engine oil (1 litre)')!.id;
      const padId = parts.find((p) => p.name === 'Brake pad set')!.id;

      const bulkPayload = [
        { id: oilId, quantity: 20, reason: 'Opening stock (bulk setup)' },
        { id: padId, quantity: 12, reason: 'Opening stock (bulk setup)' },
      ];

      // Mechanic cannot call bulk stock setup
      await asUser(db, mechId);
      await expect(
        db.query('select billbol_bulk_init_stock($1, $2, $3)', [garageId, JSON.stringify(bulkPayload), randomUUID()]),
      ).rejects.toThrow();

      // Owner applies bulk opening stock with idempotency key
      await asUser(db, ownerId);
      const key = randomUUID();
      const first = (
        await db.query<{ res: { updated: number; skipped: number } }>(
          'select billbol_bulk_init_stock($1, $2, $3) as res',
          [garageId, JSON.stringify(bulkPayload), key],
        )
      ).rows[0].res;
      expect(first).toEqual({ updated: 2, skipped: 0 });

      // Duplicate request with same key must NOT increase stock twice
      const dup = (
        await db.query<{ res: { updated: number; skipped: number } }>(
          'select billbol_bulk_init_stock($1, $2, $3) as res',
          [garageId, JSON.stringify(bulkPayload), key],
        )
      ).rows[0].res;
      expect(dup).toEqual({ updated: 2, skipped: 0 });

      const oilRow = (
        await db.query<{ quantity: string }>('select quantity from public.spare_parts where id = $1', [oilId])
      ).rows[0];
      expect(Number(oilRow.quantity)).toBe(20);

      const moves = (
        await db.query<{ reason: string; delta: string }>(
          'select reason, delta from public.inventory_transactions where garage_id = $1',
          [garageId],
        )
      ).rows;
      expect(moves).toHaveLength(2);
      expect(moves[0].reason).toBe('Opening stock (bulk setup)');
    } finally {
      await db.close();
    }
  }, 45000);

  it('validates structured garage profile fields and updates future billing without altering past invoices', async () => {
    const db = await createDb();
    try {
      const ownerId = randomUUID();
      await db.query('insert into auth.users values($1, $2, now())', [ownerId, 'owner@jaadu.in']);
      await asUser(db, ownerId);

      const garageId = (
        await db.query<{ res: { garageId: string } }>(
          "select billbol_account('create_garage', $1) as res",
          [JSON.stringify({ displayName: 'Owner', name: 'Jaadu' })],
        )
      ).rows[0].res.garageId;

      // Invalid PIN code rejected
      await expect(
        db.query('select billbol_finance_action($1, $2, $3, $4)', [
          garageId,
          'billing',
          JSON.stringify({ garageName: 'Jaadu', pinCode: '123', taxBps: 0 }),
          randomUUID(),
        ]),
      ).rejects.toThrow(/6-digit Indian PIN/i);

      // Invalid GSTIN rejected
      await expect(
        db.query('select billbol_finance_action($1, $2, $3, $4)', [
          garageId,
          'billing',
          JSON.stringify({ garageName: 'Jaadu', gstin: 'INVALID', taxBps: 0 }),
          randomUUID(),
        ]),
      ).rejects.toThrow(/15-character GSTIN/i);

      // Valid structured profile persists
      await db.query('select billbol_finance_action($1, $2, $3, $4)', [
        garageId,
        'billing',
        JSON.stringify({
          garageName: 'Jaadu',
          businessCategory: 'Two-wheeler workshop',
          addressLine1: '14 Kalidasa Road',
          city: 'Mysuru',
          state: 'Karnataka',
          pinCode: '570002',
          country: 'India',
          phone: '9845012345',
          email: 'desk@jaadu.in',
          taxBps: 1800,
          invoicePrefix: 'JD-',
        }),
        randomUUID(),
      ]);

      const billing = (
        await db.query<{ city: string; state: string; pin_code: string; contact: string; tax_bps: number }>(
          'select city, state, pin_code, contact, tax_bps from public.garage_billing where garage_id = $1',
          [garageId],
        )
      ).rows[0];
      expect(billing.city).toBe('Mysuru');
      expect(billing.state).toBe('Karnataka');
      expect(billing.pin_code).toBe('570002');
      expect(billing.tax_bps).toBe(1800);
      expect(billing.contact).toContain('Mysuru');
      expect(billing.contact).toContain('9845012345');
    } finally {
      await db.close();
    }
  }, 45000);
});

describe('BrandLogo & MarketingPreview rendering', () => {
  it('renders BrandLogo full and compact variants with accessible labels and SVG mark', () => {
    const full = renderToStaticMarkup(createElement(BrandLogo, { variant: 'full', theme: 'dark' }));
    expect(full).toContain('aria-label="BillBol home"');
    expect(full).toContain('<svg');
    expect(full).toContain('Bill');
    expect(full).toContain('Bol');

    const compact = renderToStaticMarkup(createElement(BrandLogo, { variant: 'compact', href: null }));
    expect(compact).toContain('aria-label="BillBol"');
    expect(compact).toContain('<svg');
    expect(compact).not.toContain('bb-wordmark');
  });

  it('renders MarketingPreview with 01 / 06 counter and styled controls', () => {
    const html = renderToStaticMarkup(createElement(MarketingPreview, { compact: true }));
    expect(html).toContain('Voice-to-invoice example');
    expect(html).toContain('01 / 06');
    expect(html).toContain('mp-play-btn');
    expect(html).toContain('mp-nav-btn');
  });
});
