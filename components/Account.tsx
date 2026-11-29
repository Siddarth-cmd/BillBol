'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertCircle,
  Check,
  CheckCircle,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Mail,
  RefreshCw,
  Trash2,
  UserRound,
} from 'lucide-react';
import Brand from './Brand';
import {
  acceptInviteByCode,
  acceptInviteByToken,
  account,
  inviteFromUrl,
  register,
  resetEmail,
  sendTeamInvite,
  updatePassword,
  verifyRecoveryTokenHash,
  type InviteSendResponse,
  type Team,
} from '../lib/account';
import { cloudClient, cloudConfigured, cloudLogin, cloudLogout } from '../lib/cloud';
import { displayDate } from '../lib/engine';
import { SixDigitCodeInput } from './InviteOnboarding';

type AfterSignIn = () => Promise<void>;

function useRequest() {
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);
  const [busy, setBusy] = useState(false);
  const locked = useRef(false);

  async function run(fn: () => Promise<string | void>) {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage('');
    setIsError(false);
    try {
      const note = await fn();
      if (note) setMessage(note);
    } catch (e) {
      setIsError(true);
      setMessage(e instanceof Error ? e.message : 'Request failed. Please retry.');
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  return { message, isError, busy, run };
}

const input = (f: FormData, name: string) => String(f.get(name) || '').trim();

export function LoginForm({
  onLogin,
  redirectPath,
  sessionNotice,
}: {
  onLogin: AfterSignIn;
  redirectPath?: string;
  sessionNotice?: string;
}) {
  const [mode, change] = useState<'login' | 'register' | 'recover'>('login');
  const [role, setRole] = useState<'owner' | 'mechanic'>('owner');
  const [visible, show] = useState(false);
  const [banner, setBanner] = useState(sessionNotice || '');
  const configured = cloudConfigured();
  const { busy, message, isError, run } = useRequest();

  useEffect(() => {
    if (sessionNotice) setBanner(sessionNotice);
  }, [sessionNotice]);

  useEffect(() => {
    inviteFromUrl();
    const params = new URLSearchParams(location.search);
    if (params.get('mode') === 'register') change('register');
    if (params.get('reset') === 'success') {
      setBanner('Password updated. Sign in with your new password.');
      history.replaceState(null, '', location.pathname);
    }
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const f = new FormData(event.currentTarget);
    const email = input(f, 'email');
    const password = String(f.get('password') || '');
    void run(async () => {
      if (mode === 'recover') {
        await resetEmail(email);
        return 'If this account exists, check your email for the recovery link.';
      }
      if (mode === 'register') {
        const target = redirectPath ?? (inviteFromUrl() ? '/invite' : '/login');
        const signedIn = await register(email, password, target);
        if (!signedIn) {
          return 'Check your email to confirm your account, then sign in here. Invited mechanics will return to their invitation automatically.';
        }
      } else {
        await cloudLogin(email, password);
      }
      await onLogin();
    });
  }

  return (
    <section className="os-auth-card" aria-label="Authentication">
      <div style={{ marginBottom: 14 }}>
        <Brand />
      </div>
      <h1>
        {mode === 'login'
          ? 'Welcome back'
          : mode === 'register'
            ? 'Create your account'
            : 'Reset password'}
      </h1>
      <p style={{ margin: '0 0 16px', fontSize: 13.5 }}>
        {mode === 'login'
          ? 'Sign in to manage job cards, voice repairs, and customer invoices.'
          : mode === 'register'
            ? 'Set up your garage owner or mechanic account.'
            : 'Enter your email and we will send a password recovery link.'}
      </p>

      {mode === 'login' && (
        <div className="os-segmented" role="group" aria-label="Sign-in preference">
          {(['owner', 'mechanic'] as const).map((value) => (
            <button
              type="button"
              key={value}
              aria-pressed={role === value}
              onClick={() => setRole(value)}
            >
              {value === 'owner' ? 'Garage owner' : 'Mechanic'}
            </button>
          ))}
        </div>
      )}

      {banner && !message && (
        <p className="notice" role="status" style={{ marginBottom: 14 }}>
          <CheckCircle size={16} aria-hidden="true" />
          <span>{banner}</span>
        </p>
      )}

      {!configured && (
        <div className="notice" role="status" style={{ display: 'grid', gap: 10 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>
              Cloud authentication (Supabase) is not configured in this environment. Use the self-contained local
              prototype instead.
            </span>
          </div>
          <Link href="/demo" className="action" style={{ width: '100%' }}>
            Try prototype (no API keys required)
          </Link>
        </div>
      )}

      <form style={{ display: 'grid', gap: 14 }} onSubmit={submit}>
        <label>
          Email <span aria-hidden="true">*</span>
          <input
            name="email"
            type="email"
            autoComplete="email"
            placeholder="name@garage.in"
            required
            maxLength={254}
          />
        </label>

        {mode !== 'recover' && (
          <div>
            <label htmlFor="auth-password">
              Password <span aria-hidden="true">*</span>
            </label>
            <div className="os-password-wrap">
              <input
                id="auth-password"
                name="password"
                type={visible ? 'text' : 'password'}
                autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                minLength={mode === 'register' ? 10 : 1}
                maxLength={128}
                required
              />
              <button
                type="button"
                className="os-eye-btn"
                aria-label={visible ? 'Hide password' : 'Show password'}
                onClick={() => show(!visible)}
              >
                {visible ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              </button>
            </div>
            {mode === 'register' && (
              <small style={{ display: 'block', marginTop: 4 }}>
                Use at least 10 characters for garage security.
              </small>
            )}
          </div>
        )}

        <button type="submit" style={{ width: '100%' }} disabled={busy || !configured}>
          {busy
            ? 'Please wait…'
            : mode === 'login'
              ? 'Sign in'
              : mode === 'register'
                ? 'Create account'
                : 'Send recovery email'}
        </button>
      </form>

      <div className="os-auth-links">
        {mode !== 'recover' && (
          <button type="button" className="os-text-link" onClick={() => change('recover')}>
            Forgot password?
          </button>
        )}
        {mode !== 'register' && (
          <button type="button" className="os-text-link" onClick={() => change('register')}>
            Create account
          </button>
        )}
        {mode !== 'login' && (
          <button type="button" className="os-text-link" onClick={() => change('login')}>
            Sign in instead
          </button>
        )}
      </div>

      {message && (
        <p className="notice" role={isError ? 'alert' : 'status'} style={{ marginTop: 14 }}>
          {isError ? <AlertCircle size={16} aria-hidden="true" /> : <CheckCircle size={16} aria-hidden="true" />}
          <span>{message}</span>
        </p>
      )}
    </section>
  );
}

const RECOVERY_VERIFIED_KEY = 'billbol.recovery-verified';

export function Recover() {
  const router = useRouter();
  const { message, isError, busy, run } = useRequest();
  const [status, setStatus] = useState<'checking' | 'confirm_token' | 'ready' | 'invalid' | 'success'>('checking');
  const [tokenHash, setTokenHash] = useState('');
  const [linkError, setLinkError] = useState('');
  const [showPw, setShowPw] = useState(false);

  useEffect(() => {
    if (!cloudConfigured()) {
      setStatus('invalid');
      setLinkError('Supabase authentication is not configured.');
      return;
    }

    let active = true;
    const client = cloudClient();

    async function checkRecoverySession() {
      const hashParams = new URLSearchParams(location.hash.slice(1));
      const searchParams = new URLSearchParams(location.search);
      const errCode = hashParams.get('error_code') || searchParams.get('error_code');
      const errDesc = hashParams.get('error_description') || searchParams.get('error_description');
      const err = hashParams.get('error') || searchParams.get('error');

      if (err || errCode) {
        try {
          sessionStorage.removeItem(RECOVERY_VERIFIED_KEY);
        } catch {}
        if (active) {
          setStatus('invalid');
          setLinkError(
            errCode === 'otp_expired'
              ? 'This password recovery link has expired. Request a fresh reset link from the sign-in page.'
              : errDesc || 'This password recovery link is invalid or has already been used.',
          );
        }
        return;
      }

      const th = searchParams.get('token_hash') || hashParams.get('token_hash') || '';
      const linkType = searchParams.get('type') || hashParams.get('type') || '';
      if (th && (!linkType || linkType === 'recovery')) {
        // Require explicit user confirmation before consuming single-use recovery token (protects against email scanners).
        if (active) {
          setTokenHash(th);
          setStatus('confirm_token');
        }
        return;
      }

      const code = searchParams.get('code');
      if (code) {
        const { data, error } = await client.auth.exchangeCodeForSession(code);
        if (error || !data.session) {
          if (active) {
            setStatus('invalid');
            setLinkError(
              'This recovery link could not be verified on this device. Request a new password reset link.',
            );
          }
          return;
        }
        try {
          sessionStorage.setItem(RECOVERY_VERIFIED_KEY, '1');
        } catch {}
        history.replaceState(null, '', '/recover');
        if (active) setStatus('ready');
        return;
      }

      const isHashRecovery = hashParams.get('type') === 'recovery' && Boolean(hashParams.get('access_token'));
      let tabVerified = false;
      try {
        tabVerified = sessionStorage.getItem(RECOVERY_VERIFIED_KEY) === '1';
      } catch {}

      const { data } = await client.auth.getSession();
      if (active) {
        if (data.session && (isHashRecovery || tabVerified)) {
          try {
            sessionStorage.setItem(RECOVERY_VERIFIED_KEY, '1');
          } catch {}
          if (isHashRecovery) history.replaceState(null, '', '/recover');
          setStatus('ready');
        } else {
          setStatus('invalid');
          setLinkError('Open the password recovery link from your email to verify your reset session.');
        }
      }
    }

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === 'PASSWORD_RECOVERY' && session) {
        try {
          sessionStorage.setItem(RECOVERY_VERIFIED_KEY, '1');
        } catch {}
        history.replaceState(null, '', '/recover');
        setStatus('ready');
        setLinkError('');
      }
    });

    void checkRecoverySession();
    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  async function confirmToken() {
    if (!tokenHash) return;
    await run(async () => {
      await verifyRecoveryTokenHash(tokenHash);
      try {
        sessionStorage.setItem(RECOVERY_VERIFIED_KEY, '1');
      } catch {}
      history.replaceState(null, '', '/recover');
      setTokenHash('');
      setStatus('ready');
    });
  }

  return (
    <section className="os-auth-card" aria-label="Password recovery">
      <div style={{ marginBottom: 14 }}>
        <Brand />
      </div>
      <h1>
        {status === 'confirm_token'
          ? 'Verify recovery link'
          : status === 'success'
            ? 'Password updated'
            : 'Create a new password'}
      </h1>
      <p style={{ margin: '0 0 16px', fontSize: 13.5 }}>
        {status === 'confirm_token'
          ? 'Confirm below to verify your single-use recovery link and set a new password.'
          : status === 'success'
            ? 'Your BillBol password has been updated. Return to sign in with your new password.'
            : 'Set a new password of at least 10 characters for your BillBol account.'}
      </p>

      {status === 'checking' && (
        <p className="notice" role="status">
          <span>Verifying recovery link…</span>
        </p>
      )}

      {status === 'confirm_token' && (
        <div style={{ display: 'grid', gap: 12 }}>
          <button type="button" style={{ width: '100%' }} disabled={busy} onClick={() => void confirmToken()}>
            {busy ? 'Verifying link…' : 'Continue to reset password'}
          </button>
        </div>
      )}

      {status === 'invalid' && (
        <div className="notice" role="alert" style={{ marginBottom: 14 }}>
          <AlertCircle size={16} aria-hidden="true" />
          <span>{linkError}</span>
        </div>
      )}

      {status === 'ready' && (
        <form
          style={{ display: 'grid', gap: 14 }}
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            const pw = String(f.get('password') || '');
            const confirmPw = String(f.get('confirmPassword') || '');
            void run(async () => {
              if (pw !== confirmPw) {
                throw Error('Passwords do not match. Re-enter both fields identically.');
              }
              await updatePassword(pw);
              try {
                sessionStorage.removeItem(RECOVERY_VERIFIED_KEY);
              } catch {}
              await cloudLogout();
              setStatus('success');
              router.push('/login?reset=success');
              return 'Password updated successfully. Redirecting to sign in…';
            });
          }}
        >
          <div>
            <label htmlFor="recover-password">
              New password <span aria-hidden="true">*</span>
            </label>
            <div className="os-password-wrap">
              <input
                id="recover-password"
                name="password"
                type={showPw ? 'text' : 'password'}
                required
                minLength={10}
                maxLength={128}
                autoComplete="new-password"
              />
              <button
                type="button"
                className="os-eye-btn"
                aria-label={showPw ? 'Hide password' : 'Show password'}
                onClick={() => setShowPw((v) => !v)}
              >
                {showPw ? <EyeOff size={17} aria-hidden="true" /> : <Eye size={17} aria-hidden="true" />}
              </button>
            </div>
            <small style={{ display: 'block', marginTop: 4 }}>Minimum 10 characters.</small>
          </div>

          <label>
            Confirm new password <span aria-hidden="true">*</span>
            <input
              name="confirmPassword"
              type={showPw ? 'text' : 'password'}
              required
              minLength={10}
              maxLength={128}
              autoComplete="new-password"
            />
          </label>

          <button type="submit" style={{ width: '100%' }} disabled={busy}>
            {busy ? 'Updating password…' : 'Update password'}
          </button>
        </form>
      )}

      {message && (
        <p className="notice" role={isError ? 'alert' : 'status'} style={{ marginTop: 14 }}>
          {isError ? <AlertCircle size={16} aria-hidden="true" /> : <CheckCircle size={16} aria-hidden="true" />}
          <span>{message}</span>
        </p>
      )}

      <div className="os-auth-links">
        <Link href="/login" className="os-text-link">
          Return to sign-in
        </Link>
      </div>
    </section>
  );
}

export function Onboard({
  onComplete,
}: {
  onComplete: (id: string, options?: { openStarterCatalogue?: boolean }) => Promise<void>;
}) {
  const [token, setToken] = useState('');
  const [code, setCode] = useState('');
  const [showInvite, setShowInvite] = useState(false);
  const [offerStarter, setOfferStarter] = useState(true);
  useEffect(() => {
    queueMicrotask(() => {
      const found = inviteFromUrl();
      setToken(found);
      if (found) setShowInvite(true);
    });
  }, []);
  const { run, busy, message, isError } = useRequest();

  function submitCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    void run(async () => {
      const result = await account<{ garageId: string }>('create_garage', {
        displayName: input(f, 'displayName'),
        name: input(f, 'name'),
      });
      await onComplete(result.garageId, { openStarterCatalogue: offerStarter });
    });
  }

  function submitJoin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const displayName = input(f, 'displayName');
    void run(async () => {
      const result = token
        ? await acceptInviteByToken(token, displayName)
        : await acceptInviteByCode(code, displayName);
      await onComplete(result.garageId);
    });
  }

  return (
    <section className="os-auth-card" style={{ maxWidth: 460 }}>
      <h1 style={{ fontSize: 22 }}>{token ? 'Join your garage' : 'Set up your garage'}</h1>
      <p style={{ margin: '0 0 16px', fontSize: 13.5 }}>
        {token
          ? 'Accept your workshop invitation to view assigned jobs.'
          : 'Create your workshop workspace or join an existing team with a 6-digit invitation code.'}
      </p>

      {!token && (
        <form style={{ display: 'grid', gap: 12, marginBottom: 16 }} onSubmit={submitCreate}>
          <label>
            Your name
            <input name="displayName" required maxLength={80} placeholder="Rajesh Sharma" />
          </label>
          <label>
            Garage name
            <input name="name" required maxLength={100} placeholder="Sharma Two-Wheeler Works" />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0, fontSize: 13 }}>
            <input
              type="checkbox"
              checked={offerStarter}
              onChange={(e) => setOfferStarter(e.target.checked)}
            />
            <span>Review &amp; import two-wheeler starter catalogue after setup</span>
          </label>
          <button style={{ width: '100%' }} disabled={busy}>
            Create garage
          </button>
        </form>
      )}

      {!token && (
        <button
          type="button"
          className="secondary"
          style={{ width: '100%', marginBottom: showInvite ? 12 : 0 }}
          onClick={() => setShowInvite((v) => !v)}
        >
          <KeyRound size={15} aria-hidden="true" />
          <span>{showInvite ? 'Hide mechanic invitation' : 'Join with 6-digit invitation code'}</span>
        </button>
      )}

      {(showInvite || Boolean(token)) && (
        <form style={{ display: 'grid', gap: 12 }} onSubmit={submitJoin}>
          <label>
            Your name
            <input name="displayName" required={!token} maxLength={80} placeholder="Mohan Kumar" />
          </label>
          {!token && (
            <div>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6 }}>
                6-digit invitation code
              </span>
              <SixDigitCodeInput value={code} onChange={setCode} disabled={busy} />
            </div>
          )}
          <button style={{ width: '100%' }} disabled={busy || (!token && code.length !== 6)}>
            {token ? 'Accept invitation' : 'Join garage'}
          </button>
        </form>
      )}

      {message && (
        <p className="notice" role={isError ? 'alert' : 'status'} style={{ marginTop: 12 }}>
          {isError ? <AlertCircle size={16} aria-hidden="true" /> : <CheckCircle size={16} aria-hidden="true" />}
          <span>{message}</span>
        </p>
      )}
    </section>
  );
}

export function Assignment({ garageId, defaultId }: { garageId: string; defaultId?: string }) {
  const [members, set] = useState<Team['members']>([]);
  const [error, fail] = useState('');
  useEffect(() => {
    let active = true;
    account<Team>('roster', { garageId }).then(
      (t) => {
        if (active) set(t.members);
      },
      () => {
        if (active) fail('Could not load garage members. Refresh to retry.');
      },
    );
    return () => {
      active = false;
    };
  }, [garageId]);
  return (
    <label>
      Assigned mechanic
      <select name="assignedTo" required defaultValue={defaultId || ''}>
        <option value="">Choose a garage member</option>
        {members.map((m) => (
          <option key={m.id} value={m.id}>
            {m.name} · {m.role}
          </option>
        ))}
      </select>
      {error && <small role="alert">{error}</small>}
    </label>
  );
}

export function TeamSettings({
  garageId,
  reload,
}: {
  garageId: string;
  reload: () => Promise<void>;
}) {
  const [team, setTeam] = useState<Team | null>(null);
  const [latestInvite, setLatestInvite] = useState<InviteSendResponse | null>(null);
  const [sessionLinks, setSessionLinks] = useState<Record<string, string>>({});
  const [copiedKey, setCopiedKey] = useState('');
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);
  const { run, busy, message, isError } = useRequest();

  useEffect(() => {
    let active = true;
    account<Team>('roster', { garageId })
      .then((t) => {
        if (active) setTeam(t);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [garageId]);

  async function refresh() {
    setTeam(await account<Team>('roster', { garageId }));
  }

  async function copyText(key: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey((cur) => (cur === key ? '' : cur)), 2000);
    } catch {}
  }

  async function remove(action: string, id: string) {
    await run(async () => {
      await account(action, { garageId, id });
      setConfirmRemoveId(null);
      await refresh();
      await reload();
      return action === 'revoke_invite' ? 'Invitation revoked.' : 'Mechanic removed from active team.';
    });
  }

  async function resend(id: string) {
    await run(async () => {
      const res = await sendTeamInvite({ action: 'resend_invite', garageId, id });
      setLatestInvite(res);
      setSessionLinks((prev) => ({ ...prev, [res.inviteId]: res.inviteLink }));
      await refresh();
      return res.delivered
        ? `Fresh invitation email sent to ${res.email}. Previous link and code were invalidated.`
        : `Fresh invitation created for ${res.email}. ${res.emailReason || 'Share the link or 6-digit code below.'}`;
    });
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="panel">
        <div className="pipeline-title">
          <div>
            <h2>Invite mechanic</h2>
            <p style={{ margin: 0 }}>
              Send a 24-hour email invitation and 6-digit code. Role is assigned as Mechanic on the server.
            </p>
          </div>
          <span className="bb-badge bb-badge-blue">24h expiry</span>
        </div>

        <form
          className="formgrid"
          onSubmit={(e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            const mechanicName = input(f, 'mechanicName');
            const email = input(f, 'email');
            void run(async () => {
              const res = await sendTeamInvite({ action: 'invite', garageId, email, mechanicName });
              setLatestInvite(res);
              setSessionLinks((prev) => ({ ...prev, [res.inviteId]: res.inviteLink }));
              form.reset();
              await refresh();
              return res.delivered
                ? `Invitation email sent to ${res.email}.`
                : `Invitation created for ${res.email}, but email was not sent: ${res.emailReason || 'Email service unavailable.'}`;
            });
          }}
        >
          <label>
            Mechanic name
            <input name="mechanicName" required maxLength={80} placeholder="Mohan Kumar" />
          </label>
          <label>
            Email address
            <input name="email" type="email" required maxLength={254} placeholder="mohan@garage.in" />
          </label>
          <div style={{ alignSelf: 'end' }}>
            <button disabled={busy}>
              <Mail size={16} aria-hidden="true" />
              <span>{busy ? 'Sending…' : 'Invite mechanic'}</span>
            </button>
          </div>
        </form>

        {latestInvite && (
          <div
            style={{
              marginTop: 14,
              padding: 14,
              borderRadius: 10,
              background: 'var(--os-elevated)',
              border: '1px solid var(--os-line)',
              display: 'grid',
              gap: 10,
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
              <strong>
                Invitation for {latestInvite.mechanicName || latestInvite.email} ({latestInvite.email})
              </strong>
              <span className={latestInvite.delivered ? 'bb-badge bb-badge-green' : 'bb-badge bb-badge-amber'}>
                {latestInvite.delivered ? 'Email delivered' : 'Manual share fallback'}
              </span>
            </div>

            <div className="tools" style={{ alignItems: 'center' }}>
              <input
                aria-label="Invitation link"
                value={latestInvite.inviteLink}
                readOnly
                onFocus={(e) => e.currentTarget.select()}
                style={{ flex: 1, minWidth: 220 }}
              />
              <button
                type="button"
                className="secondary"
                onClick={() => void copyText('latest-link', latestInvite.inviteLink)}
              >
                {copiedKey === 'latest-link' ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />}
                <span>{copiedKey === 'latest-link' ? 'Copied link' : 'Copy link'}</span>
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <small>6-digit code:</small>
              <strong style={{ fontFamily: 'monospace', fontSize: 16, letterSpacing: '0.18em' }}>
                {latestInvite.code}
              </strong>
              <button
                type="button"
                className="secondary"
                onClick={() => void copyText('latest-code', latestInvite.code)}
              >
                {copiedKey === 'latest-code' ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                <span>{copiedKey === 'latest-code' ? 'Copied code' : 'Copy code'}</span>
              </button>
            </div>
          </div>
        )}

        {message && (
          <p className="notice" role={isError ? 'alert' : 'status'} style={{ marginTop: 12 }}>
            {isError ? <AlertCircle size={16} aria-hidden="true" /> : <CheckCircle size={16} aria-hidden="true" />}
            <span>{message}</span>
          </p>
        )}
      </section>

      <section className="panel">
        <div className="pipeline-title">
          <h2>Active team members</h2>
          {team && <span className="bb-badge bb-badge-neutral">{team.members.length} members</span>}
        </div>
        {!team ? (
          <p>Loading team members…</p>
        ) : (
          <div className="bb-table-wrap">
            <table className="bb-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {team.members.map((m) => (
                  <tr key={m.id}>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <UserRound size={16} aria-hidden="true" />
                        <strong>{m.name}</strong>
                      </span>
                    </td>
                    <td>{m.email || '—'}</td>
                    <td>
                      <span className={m.role === 'owner' ? 'bb-badge bb-badge-amber' : 'bb-badge bb-badge-blue'}>
                        {m.role}
                      </span>
                    </td>
                    <td>
                      {m.role === 'mechanic' ? (
                        confirmRemoveId === m.id ? (
                          <span className="tools">
                            <button
                              type="button"
                              className="danger-btn"
                              disabled={busy}
                              onClick={() => void remove('remove_mechanic', m.id)}
                            >
                              Confirm removal
                            </button>
                            <button
                              type="button"
                              className="secondary"
                              onClick={() => setConfirmRemoveId(null)}
                            >
                              Cancel
                            </button>
                          </span>
                        ) : (
                          <button
                            type="button"
                            className="secondary"
                            disabled={busy}
                            onClick={() => setConfirmRemoveId(m.id)}
                          >
                            <Trash2 size={15} aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        )
                      ) : (
                        <small>Protected owner</small>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {team && team.invites.length > 0 && (
        <section className="panel">
          <div className="pipeline-title">
            <h2>Invitations</h2>
            <span className="bb-badge bb-badge-neutral">{team.invites.length}</span>
          </div>
          <div className="bb-table-wrap">
            <table className="bb-table">
              <thead>
                <tr>
                  <th>Mechanic</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Expires</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {team.invites.map((i) => {
                  const status = i.status ?? 'pending';
                  const cachedLink = sessionLinks[i.id];
                  return (
                    <tr key={i.id}>
                      <td>
                        <strong>{i.mechanic_name || '—'}</strong>
                      </td>
                      <td>{i.email}</td>
                      <td>
                        <span className="bb-badge bb-badge-blue">{i.role || 'mechanic'}</span>
                      </td>
                      <td>
                        <span
                          className={
                            status === 'pending'
                              ? 'bb-badge bb-badge-amber'
                              : status === 'expired'
                                ? 'bb-badge bb-badge-neutral'
                                : 'bb-badge bb-badge-neutral'
                          }
                        >
                          {status}
                        </span>
                      </td>
                      <td>{i.created_at ? displayDate(i.created_at) : '—'}</td>
                      <td>{displayDate(i.expires_at)}</td>
                      <td>
                        <div className="tools">
                          {status !== 'revoked' && (
                            <button
                              type="button"
                              className="secondary"
                              disabled={busy}
                              onClick={() => void resend(i.id)}
                            >
                              <RefreshCw size={14} aria-hidden="true" />
                              <span>Resend</span>
                            </button>
                          )}
                          {cachedLink && status === 'pending' && (
                            <button
                              type="button"
                              className="secondary"
                              onClick={() => void copyText(i.id, cachedLink)}
                            >
                              {copiedKey === i.id ? <Check size={14} aria-hidden="true" /> : <Copy size={14} aria-hidden="true" />}
                              <span>{copiedKey === i.id ? 'Copied' : 'Copy link'}</span>
                            </button>
                          )}
                          {status === 'pending' && (
                            <button
                              type="button"
                              className="secondary"
                              disabled={busy}
                              onClick={() => void remove('revoke_invite', i.id)}
                            >
                              Revoke
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
