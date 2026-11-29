import nodemailer from 'nodemailer';
import { resolveAppOrigin } from './origin';

export type InvitationEmailPayload = {
  to: string;
  mechanicName: string;
  garageName: string;
  role: 'mechanic';
  inviteLink: string;
  code: string;
  expiresAt: string;
};

export type EmailProvider = 'gmail' | 'resend' | 'none';

export type EmailDeliveryResult = {
  delivered: boolean;
  provider: EmailProvider;
  reason?: string;
};

export function resolvePublicOrigin(): string | null {
  return resolveAppOrigin();
}

export function resolveEmailProvider(): EmailProvider {
  const explicit = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase();
  if (explicit === 'gmail' || explicit === 'resend' || explicit === 'none') {
    return explicit;
  }
  if ((process.env.GMAIL_SMTP_USER || '').trim() && (process.env.GMAIL_SMTP_APP_PASSWORD || '').trim()) {
    return 'gmail';
  }
  if ((process.env.RESEND_API_KEY || '').trim() && (process.env.EMAIL_FROM || '').trim()) {
    return 'resend';
  }
  return 'none';
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function buildInvitationEmail(payload: InvitationEmailPayload) {
  const expiryFormatted = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(payload.expiresAt));

  const subject = `${payload.garageName} invited you to join BillBol`;
  const text = [
    `BillBol — Voice-First Garage OS`,
    ``,
    `Hello ${payload.mechanicName},`,
    `${payload.garageName} has invited you to join their workshop on BillBol as a ${payload.role}.`,
    ``,
    `BillBol helps two-wheeler mechanics record repairs by voice in Hinglish or English, manage assigned job cards, and prepare accurate customer bills.`,
    ``,
    `Accept invitation link (valid for 24 hours, until ${expiryFormatted} IST):`,
    payload.inviteLink,
    ``,
    `Or enter this 6-digit invitation code on the Join your garage screen after signing in with ${payload.to}:`,
    payload.code,
    ``,
    `Note: You must sign in or create an account with ${payload.to} to accept this invitation.`,
  ].join('\n');

  const html = `
<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f4f4f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#18181b;">
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;margin:0 auto;background:#ffffff;border:1px solid #e4e4e7;border-radius:12px;overflow:hidden;">
      <tr>
        <td style="padding:20px 24px;background:#101113;color:#F5F5F4;">
          <table role="presentation" cellspacing="0" cellpadding="0">
            <tr>
              <td style="vertical-align:middle;padding-right:10px;">
                <span style="display:inline-block;width:26px;height:26px;line-height:26px;text-align:center;border-radius:7px;background:#F97316;color:#101113;font-weight:800;font-size:14px;">B</span>
              </td>
              <td style="vertical-align:middle;">
                <strong style="font-size:18px;letter-spacing:-0.02em;color:#F5F5F4;">Bill<span style="color:#FB923C;">Bol</span></strong>
                <span style="display:inline-block;margin-left:8px;font-size:12px;color:#A1A1AA;">Two-Wheeler Garage OS</span>
              </td>
            </tr>
          </table>
        </td>
      </tr>
      <tr>
        <td style="padding:24px;">
          <h1 style="margin:0 0 12px;font-size:20px;line-height:1.3;">You're invited to ${escapeHtml(payload.garageName)}</h1>
          <p style="margin:0 0 14px;font-size:14px;line-height:1.6;color:#3f3f46;">
            Hello ${escapeHtml(payload.mechanicName)},<br />
            <strong>${escapeHtml(payload.garageName)}</strong> has invited you to join their workshop team on BillBol as a <strong>${escapeHtml(payload.role)}</strong>.
          </p>
          <p style="margin:0 0 20px;font-size:13px;line-height:1.5;color:#52525b;">
            BillBol lets mechanics log two-wheeler repairs by voice in Hinglish or English, track assigned job cards, and submit completed work for billing.
          </p>
          <p style="margin:0 0 20px;">
            <a href="${escapeHtml(payload.inviteLink)}" style="display:inline-block;padding:12px 20px;background:#f97316;color:#ffffff;text-decoration:none;border-radius:8px;font-weight:600;font-size:14px;">
              Accept invitation
            </a>
          </p>
          <div style="margin:0 0 18px;padding:14px 16px;background:#f4f4f5;border-radius:8px;border:1px solid #e4e4e7;">
            <div style="font-size:12px;color:#52525b;margin-bottom:4px;">6-digit invitation code</div>
            <div style="font-size:24px;font-weight:700;letter-spacing:0.22em;font-family:monospace;color:#18181b;">${escapeHtml(payload.code)}</div>
          </div>
          <p style="margin:0 0 8px;font-size:12px;color:#52525b;">
            This invitation expires in <strong>24 hours</strong> (${escapeHtml(expiryFormatted)} IST).
          </p>
          <p style="margin:0;font-size:12px;color:#71717a;">
            Sign in or create your BillBol account using <strong>${escapeHtml(payload.to)}</strong> to accept.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`.trim();

  return { subject, text, html };
}

async function sendViaGmail(payload: InvitationEmailPayload): Promise<EmailDeliveryResult> {
  const user = (process.env.GMAIL_SMTP_USER || '').trim();
  const appPassword = (process.env.GMAIL_SMTP_APP_PASSWORD || '').replace(/\s+/g, '');
  const fromName = ((process.env.GMAIL_FROM_NAME || 'BillBol').trim() || 'BillBol').replace(/["<>]/g, '');

  if (!user || !appPassword) {
    return {
      delivered: false,
      provider: 'gmail',
      reason:
        'Gmail SMTP is not configured (set GMAIL_SMTP_USER and GMAIL_SMTP_APP_PASSWORD). Share the invitation link or 6-digit code manually.',
    };
  }

  const { subject, text, html } = buildInvitationEmail(payload);
  try {
    const transporter = nodemailer.createTransport({
      host: 'smtp.gmail.com',
      port: 465,
      secure: true,
      auth: {
        user,
        pass: appPassword,
      },
      connectionTimeout: 10000,
      greetingTimeout: 10000,
      socketTimeout: 15000,
    });

    const info = await transporter.sendMail({
      from: `"${fromName}" <${user}>`,
      to: payload.to,
      subject,
      text,
      html,
    });

    const accepted = Array.isArray(info.accepted) && info.accepted.length > 0;
    const rejected = Array.isArray(info.rejected) && info.rejected.length > 0;
    if (!accepted || rejected) {
      return {
        delivered: false,
        provider: 'gmail',
        reason: 'Gmail SMTP rejected the recipient address. Share the invitation link or 6-digit code manually.',
      };
    }

    return { delivered: true, provider: 'gmail' };
  } catch (err) {
    const code = (err as { code?: string; responseCode?: number })?.code || '';
    const responseCode = (err as { responseCode?: number })?.responseCode ?? 0;
    if (code === 'EAUTH' || responseCode === 535 || responseCode === 534) {
      return {
        delivered: false,
        provider: 'gmail',
        reason:
          'Gmail SMTP authentication failed. Verify GMAIL_SMTP_USER and your 16-character Gmail App Password.',
      };
    }
    return {
      delivered: false,
      provider: 'gmail',
      reason: 'Could not send email via Gmail SMTP. Share the invitation link or 6-digit code manually.',
    };
  }
}

async function sendViaResend(payload: InvitationEmailPayload): Promise<EmailDeliveryResult> {
  const apiKey = (process.env.RESEND_API_KEY || '').trim();
  const from = (process.env.EMAIL_FROM || '').trim();
  if (!apiKey || !from) {
    return {
      delivered: false,
      provider: 'resend',
      reason: 'Resend is not configured (set RESEND_API_KEY and EMAIL_FROM). Share the invitation link or 6-digit code manually.',
    };
  }

  const { subject, text, html } = buildInvitationEmail(payload);
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject,
        text,
        html,
      }),
    });
    if (!response.ok) {
      let detail = '';
      try {
        const body = (await response.json()) as { message?: string };
        if (typeof body?.message === 'string') detail = body.message;
      } catch {}
      const lower = detail.toLowerCase();
      const domainIssue =
        response.status === 403 ||
        lower.includes('domain') ||
        lower.includes('verify') ||
        lower.includes('testing emails');
      return {
        delivered: false,
        provider: 'resend',
        reason: domainIssue
          ? 'Resend sender domain is not verified for this recipient. Verify your domain in Resend or share the invitation link and 6-digit code manually.'
          : `Email provider returned HTTP ${response.status}. Share the invitation link or 6-digit code manually.`,
      };
    }
    return { delivered: true, provider: 'resend' };
  } catch {
    return {
      delivered: false,
      provider: 'resend',
      reason: 'Could not reach the email delivery service. Share the invitation link or 6-digit code manually.',
    };
  }
}

export async function sendInvitationEmail(payload: InvitationEmailPayload): Promise<EmailDeliveryResult> {
  const provider = resolveEmailProvider();
  if (provider === 'gmail') {
    return sendViaGmail(payload);
  }
  if (provider === 'resend') {
    return sendViaResend(payload);
  }
  return {
    delivered: false,
    provider: 'none',
    reason:
      'Email delivery is not configured (set EMAIL_PROVIDER=gmail with Gmail App Password, or Resend). Use Copy link or share the 6-digit code.',
  };
}
