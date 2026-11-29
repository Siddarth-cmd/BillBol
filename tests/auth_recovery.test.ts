import { describe, it, expect, vi, afterEach } from 'vitest';
import nodemailer from 'nodemailer';
import { classifyRecoveryError, recoveryRedirectUrl, verifyRecoveryTokenHash } from '../lib/account';
import { describeOriginSource, resolveAppOrigin } from '../lib/origin';
import { resolveEmailProvider, sendInvitationEmail } from '../lib/invite-email';
import * as cloudModule from '../lib/cloud';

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

  it('selects email provider independently and sends via Gmail SMTP with App Password without exposing secrets', async () => {
    vi.stubEnv('EMAIL_PROVIDER', 'gmail');
    vi.stubEnv('RESEND_API_KEY', '');
    vi.stubEnv('EMAIL_FROM', '');
    expect(resolveEmailProvider()).toBe('gmail');

    // Missing Gmail credentials
    vi.stubEnv('GMAIL_SMTP_USER', '');
    vi.stubEnv('GMAIL_SMTP_APP_PASSWORD', '');
    const missing = await sendInvitationEmail({
      to: 'mech@gmail.com',
      mechanicName: 'Mohan',
      garageName: 'Jaadu',
      role: 'mechanic',
      inviteLink: 'https://bill-bol-siddarthn673-1189s-projects.vercel.app/invite#invite=' + 'a'.repeat(64),
      code: '482913',
      expiresAt: '2026-11-30T10:00:00Z',
    });
    expect(missing.delivered).toBe(false);
    expect(missing.provider).toBe('gmail');
    expect(missing.reason).toMatch(/GMAIL_SMTP_USER/i);

    // Successful Gmail SMTP acceptance
    vi.stubEnv('GMAIL_SMTP_USER', 'billbol.garage@gmail.com');
    vi.stubEnv('GMAIL_SMTP_APP_PASSWORD', 'abcd efgh ijkl mnop');
    vi.stubEnv('GMAIL_FROM_NAME', 'BillBol');

    const sendMailSpy = vi.fn().mockResolvedValueOnce({
      accepted: ['mech@gmail.com'],
      rejected: [],
    });
    const transportSpy = vi.spyOn(nodemailer, 'createTransport').mockReturnValueOnce({
      sendMail: sendMailSpy,
    } as unknown as ReturnType<typeof nodemailer.createTransport>);

    const sent = await sendInvitationEmail({
      to: 'mech@gmail.com',
      mechanicName: 'Mohan',
      garageName: 'Jaadu',
      role: 'mechanic',
      inviteLink: 'https://bill-bol-siddarthn673-1189s-projects.vercel.app/invite#invite=' + 'a'.repeat(64),
      code: '482913',
      expiresAt: '2026-11-30T10:00:00Z',
    });
    expect(sent).toEqual({ delivered: true, provider: 'gmail' });
    expect(transportSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        host: 'smtp.gmail.com',
        port: 465,
        secure: true,
        auth: { user: 'billbol.garage@gmail.com', pass: 'abcdefghijklmnop' },
      }),
    );
    expect(sendMailSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        from: '"BillBol" <billbol.garage@gmail.com>',
        to: 'mech@gmail.com',
      }),
    );

    // Gmail SMTP auth failure (535/EAUTH) must never expose app password
    const authErr = Object.assign(new Error('Invalid login: 535-5.7.8 Username and Password not accepted'), {
      code: 'EAUTH',
      responseCode: 535,
    });
    vi.spyOn(nodemailer, 'createTransport').mockReturnValueOnce({
      sendMail: vi.fn().mockRejectedValueOnce(authErr),
    } as unknown as ReturnType<typeof nodemailer.createTransport>);

    const failed = await sendInvitationEmail({
      to: 'mech@gmail.com',
      mechanicName: 'Mohan',
      garageName: 'Jaadu',
      role: 'mechanic',
      inviteLink: 'https://bill-bol-siddarthn673-1189s-projects.vercel.app/invite#invite=' + 'a'.repeat(64),
      code: '482913',
      expiresAt: '2026-11-30T10:00:00Z',
    });
    expect(failed.delivered).toBe(false);
    expect(failed.provider).toBe('gmail');
    expect(failed.reason).toMatch(/authentication failed/i);
    expect(failed.reason).not.toContain('abcdefghijklmnop');
  });

  it('verifies cross-device token_hash recovery via verifyOtp and rejects expired or invalid tokens', async () => {
    const verifyOtpSpy = vi
      .fn()
      .mockResolvedValueOnce({ data: { session: { access_token: 'rec-token' } }, error: null })
      .mockResolvedValueOnce({ data: { session: null }, error: { message: 'Token has expired or is invalid' } });

    vi.spyOn(cloudModule, 'cloudClient').mockReturnValue({
      auth: { verifyOtp: verifyOtpSpy },
    } as unknown as ReturnType<typeof cloudModule.cloudClient>);

    const session = await verifyRecoveryTokenHash('tok_' + 'a'.repeat(32));
    expect(session).toEqual({ access_token: 'rec-token' });
    expect(verifyOtpSpy).toHaveBeenCalledWith({
      token_hash: 'tok_' + 'a'.repeat(32),
      type: 'recovery',
    });

    await expect(verifyRecoveryTokenHash('tok_' + 'b'.repeat(32))).rejects.toThrow(/expired or already been used/i);
    await expect(verifyRecoveryTokenHash('short')).rejects.toThrow(/malformed/i);
  });
});
