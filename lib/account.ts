'use client';
import { cloudClient } from './cloud';

export type TeamMember = { id: string; name: string; email?: string; role: 'owner' | 'mechanic' };
export type Invitation = {
  id: string;
  mechanic_name?: string;
  email: string;
  role?: 'mechanic';
  created_at?: string;
  expires_at: string;
  status?: 'pending' | 'expired' | 'revoked';
};
export type Team = { members: TeamMember[]; invites: Invitation[] };

export type InvitePreview = {
  garageName: string | null;
  mechanicName: string | null;
  emailMatch: boolean;
  role: 'mechanic';
  expiresAt: string;
  status: 'pending' | 'expired' | 'revoked' | 'redeemed';
};

export type InviteSendResponse = {
  inviteId: string;
  garageId: string;
  garageName?: string;
  mechanicName?: string;
  email: string;
  role: 'mechanic';
  expiresAt: string;
  inviteLink: string;
  code: string;
  delivered: boolean;
  emailProvider: 'gmail' | 'resend' | 'none';
  emailReason?: string;
};

const PENDING_INVITE_KEY = 'billbol.pending-invite';

export async function account<T>(action: string, values: Record<string, string>): Promise<T> {
  const { data, error } = await cloudClient().rpc('billbol_account', { p_action: action, p_data: values });
  if (error) {
    throw Error(
      error.code === '42501'
        ? 'Garage owner permission is required.'
        : error.code === 'P0001'
          ? error.message
          : 'Could not update the garage account.',
    );
  }
  if (data && typeof data === 'object' && 'ok' in data && (data as { ok?: boolean }).ok === false) {
    throw Error(String((data as { error?: string }).error || 'Could not update the garage account.'));
  }
  return data as T;
}

export async function sendTeamInvite(
  payload:
    | { action: 'invite'; garageId: string; email: string; mechanicName: string }
    | { action: 'resend_invite'; garageId: string; id: string },
): Promise<InviteSendResponse> {
  const token = (await cloudClient().auth.getSession()).data.session?.access_token;
  if (!token) throw Error('Sign in to invite team members.');
  const response = await fetch('/api/team/invite', {
    method: 'POST',
    cache: 'no-store',
    headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const json = (await response.json()) as InviteSendResponse & { error?: string };
  if (!response.ok) throw Error(json.error || 'Could not send invitation.');
  return json;
}

export async function register(email: string, password: string, redirectPath = '/login') {
  const target = redirectPath.startsWith('/') ? redirectPath : '/login';
  const { data, error } = await cloudClient().auth.signUp({
    email,
    password,
    options: { emailRedirectTo: location.origin + target },
  });
  if (error) throw Error(error.message);
  return Boolean(data.session);
}

export function recoveryRedirectUrl(): string {
  const configured = (process.env.NEXT_PUBLIC_SITE_URL || '').trim();
  if (configured) {
    try {
      const parsed = new URL(configured);
      const isLocal = parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
      if (parsed.protocol === 'https:' || (isLocal && parsed.protocol === 'http:')) {
        return parsed.origin + '/recover';
      }
    } catch {}
  }
  return location.origin + '/recover';
}

export function classifyRecoveryError(error: {
  message?: string;
  status?: number;
  code?: string;
}): string {
  const code = (error.code || '').toLowerCase();
  const msg = (error.message || '').toLowerCase();
  const status = error.status ?? 0;

  if (
    status === 429 ||
    code.includes('rate_limit') ||
    msg.includes('rate limit') ||
    msg.includes('for security purposes')
  ) {
    return 'Too many password recovery requests. Please wait a minute and try again.';
  }
  if (code.includes('redirect') || msg.includes('redirect')) {
    return 'Recovery redirect URL (/recover) is not allow-listed in Supabase Authentication URL settings.';
  }
  if (
    status >= 500 ||
    code.includes('smtp') ||
    code.includes('unexpected_failure') ||
    msg.includes('sending recovery email') ||
    msg.includes('smtp') ||
    msg.includes('mail')
  ) {
    return 'Recovery email could not be sent. Configure custom SMTP in Supabase Authentication settings.';
  }
  if (msg.includes('fetch') || msg.includes('network')) {
    return 'Could not reach the authentication service. Check your connection and try again.';
  }
  return 'Unable to request password recovery. Verify Supabase Auth URL and SMTP settings and try again.';
}

export async function resetEmail(email: string) {
  const { error } = await cloudClient().auth.resetPasswordForEmail(email.trim(), {
    redirectTo: recoveryRedirectUrl(),
  });
  if (error) {
    throw Error(classifyRecoveryError(error));
  }
}

export async function verifyRecoveryTokenHash(tokenHash: string) {
  const clean = tokenHash.trim();
  if (!clean || clean.length < 16) {
    throw Error('This password recovery link is malformed. Request a new reset link.');
  }
  const { data, error } = await cloudClient().auth.verifyOtp({
    token_hash: clean,
    type: 'recovery',
  });
  if (error || !data.session) {
    const msg = error?.message?.toLowerCase() || '';
    if (msg.includes('expired') || msg.includes('already') || msg.includes('used')) {
      throw Error('This password recovery link has expired or already been used. Request a new reset link.');
    }
    throw Error('This password recovery link is invalid. Request a new reset link.');
  }
  return data.session;
}

export async function updatePassword(password: string) {
  const { error } = await cloudClient().auth.updateUser({ password });
  if (error) {
    const msg = error.message?.toLowerCase() || '';
    if (msg.includes('same password') || msg.includes('different from the old')) {
      throw Error('Choose a new password that is different from your previous password.');
    }
    if (msg.includes('session') || msg.includes('expired') || msg.includes('jwt')) {
      throw Error('Your recovery link has expired. Request a new password reset email.');
    }
    throw Error(error.message || 'Unable to update password. Open a fresh recovery email and try again.');
  }
}

export function clearPendingInvite() {
  try {
    sessionStorage.removeItem(PENDING_INVITE_KEY);
    localStorage.removeItem(PENDING_INVITE_KEY);
  } catch {}
}

export function inviteFromUrl(): string {
  try {
    const hashToken = new URLSearchParams(location.hash.slice(1)).get('invite')?.trim();
    const queryToken = new URLSearchParams(location.search).get('invite')?.trim();
    const token = hashToken || queryToken || '';
    if (token && /^[a-fA-F0-9]{64}$/.test(token)) {
      const normalized = token.toLowerCase();
      sessionStorage.setItem(PENDING_INVITE_KEY, normalized);
      localStorage.setItem(
        PENDING_INVITE_KEY,
        JSON.stringify({ token: normalized, expires: Date.now() + 24 * 3600 * 1000 }),
      );
      history.replaceState(null, '', location.pathname);
      return normalized;
    }
    const sessionToken = sessionStorage.getItem(PENDING_INVITE_KEY);
    if (sessionToken && /^[a-fA-F0-9]{64}$/.test(sessionToken)) return sessionToken.toLowerCase();
    const rawLocal = localStorage.getItem(PENDING_INVITE_KEY);
    if (rawLocal) {
      const parsed = JSON.parse(rawLocal) as { token?: string; expires?: number };
      if (parsed.token && parsed.expires && parsed.expires > Date.now() && /^[a-fA-F0-9]{64}$/.test(parsed.token)) {
        return parsed.token.toLowerCase();
      }
      localStorage.removeItem(PENDING_INVITE_KEY);
    }
  } catch {}
  return '';
}

export function previewInvite(token: string) {
  return account<InvitePreview>('preview_invite', { token });
}

export async function acceptInviteByToken(token: string, displayName?: string) {
  const values: Record<string, string> = { token: token.trim() };
  if (displayName?.trim()) values.displayName = displayName.trim();
  const res = await account<{ garageId: string }>('join', values);
  clearPendingInvite();
  return res;
}

export async function acceptInviteByCode(code: string, displayName?: string) {
  const values: Record<string, string> = { code: code.trim() };
  if (displayName?.trim()) values.displayName = displayName.trim();
  const res = await account<{ garageId: string }>('join_code', values);
  clearPendingInvite();
  return res;
}
