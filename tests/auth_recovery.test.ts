import { describe, it, expect, vi, afterEach } from 'vitest';
import { classifyRecoveryError, recoveryRedirectUrl } from '../lib/account';
import { describeOriginSource, resolveAppOrigin } from '../lib/origin';
import { sendInvitationEmail } from '../lib/invite-email';

describe('Password recovery helpers', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it('classifies Supabase recovery errors safely without account enumeration', () => {
    expect(classifyRecoveryError({ status: 429, message: 'For security purposes, you can only request this once' })).toMatch(
      /Too many password recovery requests/i,
    );
    expect(classifyRecoveryError({ status: 400, code: 'invalid_redirect', message: 'redirect_to not allowed' })).toMatch(
      /redirect URL/i,
    );
    expect(classifyRecoveryError({ status: 500, message: 'Error sending recovery email' })).toMatch(
      /custom SMTP/i,
    );
    expect(classifyRecoveryError({ message: 'Failed to fetch' })).toMatch(
      /Could not reach the authentication service/i,
    );
  });

  it('builds recovery redirect URL from trusted NEXT_PUBLIC_SITE_URL or location.origin', () => {
    vi.stubGlobal('location', { origin: 'http://localhost:3000' });
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://app.billbol.in/extra');
    expect(recoveryRedirectUrl()).toBe('https://app.billbol.in/recover');

    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'http://localhost:3000');
    expect(recoveryRedirectUrl()).toBe('http://localhost:3000/recover');

    vi.stubEnv('NEXT_PUBLIC_SITE_URL', '');
    expect(recoveryRedirectUrl()).toBe('http://localhost:3000/recover');
  });
});

describe('Centralized origin resolver & Resend diagnostics', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('prefers BILLBOL_PUBLIC_ORIGIN, falls back to VERCEL_PROJECT_PRODUCTION_URL in production, and blocks localhost in production', () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('BILLBOL_PUBLIC_ORIGIN', 'https://bill-bol-siddarthn673-1189s-projects.vercel.app/');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', 'other.vercel.app');
    expect(resolveAppOrigin()).toBe('https://bill-bol-siddarthn673-1189s-projects.vercel.app');
    expect(describeOriginSource().source).toBe('BILLBOL_PUBLIC_ORIGIN');

    // Empty BILLBOL_PUBLIC_ORIGIN falls back to VERCEL_PROJECT_PRODUCTION_URL in production
    vi.stubEnv('BILLBOL_PUBLIC_ORIGIN', '');
    expect(resolveAppOrigin()).toBe('https://other.vercel.app');
    expect(describeOriginSource().source).toBe('VERCEL_PROJECT_PRODUCTION_URL');

    // Never returns localhost in production
    vi.stubEnv('BILLBOL_PUBLIC_ORIGIN', 'http://localhost:3000');
    vi.stubEnv('VERCEL_PROJECT_PRODUCTION_URL', '');
    vi.stubEnv('VERCEL', '');
    expect(resolveAppOrigin()).toBeNull();

    // Allows localhost in development
    vi.stubEnv('NODE_ENV', 'development');
    expect(resolveAppOrigin()).toBe('http://localhost:3000');
  });

  it('reports Resend unverified-domain 403 errors truthfully without failing manual invite fallback', async () => {
    vi.stubEnv('RESEND_API_KEY', 're_test_key');
    vi.stubEnv('EMAIL_FROM', 'BillBol <onboarding@resend.dev>');
    vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce(
      new Response(
        JSON.stringify({ message: 'You can only send testing emails to your own email address.' }),
        { status: 403 },
      ),
    );
    const res = await sendInvitationEmail({
      to: 'mech@garage.in',
      mechanicName: 'Mohan',
      garageName: 'Jaadu',
      role: 'mechanic',
      inviteLink: 'https://bill-bol-siddarthn673-1189s-projects.vercel.app/invite#invite=' + 'a'.repeat(64),
      code: '123456',
      expiresAt: '2026-11-30T10:00:00Z',
    });
    expect(res.delivered).toBe(false);
    expect(res.provider).toBe('resend');
    expect(res.reason).toMatch(/domain is not verified/i);
  });
});
