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
  emailProvider: 'resend' | 'none';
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

export async function resetEmail(email: string) {
  const { error } = await cloudClient().auth.resetPasswordForEmail(email, {
    redirectTo: location.origin + '/recover',
  });
  if (error) throw Error('Unable to request password recovery. Try again.');
}

export async function updatePassword(password: string) {
  const { error } = await cloudClient().auth.updateUser({ password });
  if (error) throw Error('Unable to update password. Open a fresh recovery email and try again.');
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
