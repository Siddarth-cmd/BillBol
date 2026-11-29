'use client';

import { useEffect, useRef, useState, type ClipboardEvent, type FormEvent, type KeyboardEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { AlertCircle, ArrowRight, CheckCircle, KeyRound, LogOut, ShieldCheck } from 'lucide-react';
import AuthShell from './AuthShell';
import Brand from './Brand';
import { LoginForm } from './Account';
import {
  acceptInviteByCode,
  acceptInviteByToken,
  clearPendingInvite,
  inviteFromUrl,
  previewInvite,
  type InvitePreview,
} from '../lib/account';
import { cloudClient, cloudConfigured, cloudLogout, cloudSignedIn } from '../lib/cloud';

export function SixDigitCodeInput({
  value,
  onChange,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  disabled?: boolean;
}) {
  const inputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? '');

  function setAt(index: number, char: string) {
    const clean = char.replace(/\D/g, '');
    if (!clean) {
      const next = digits.map((d, i) => (i === index ? '' : d)).join('');
      onChange(next);
      return;
    }
    if (clean.length > 1) {
      const pasted = clean.slice(0, 6);
      onChange(pasted);
      const focusIdx = Math.min(5, pasted.length - 1);
      inputsRef.current[focusIdx]?.focus();
      return;
    }
    const nextArr = [...digits];
    nextArr[index] = clean;
    onChange(nextArr.join(''));
    if (index < 5) {
      inputsRef.current[index + 1]?.focus();
    }
  }

  function handleKeyDown(index: number, e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Backspace' && !digits[index] && index > 0) {
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowLeft' && index > 0) {
      e.preventDefault();
      inputsRef.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      e.preventDefault();
      inputsRef.current[index + 1]?.focus();
    }
  }

  function handlePaste(e: ClipboardEvent<HTMLInputElement>) {
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (pasted) {
      e.preventDefault();
      onChange(pasted);
      inputsRef.current[Math.min(5, pasted.length - 1)]?.focus();
    }
  }

  return (
    <div
      role="group"
      aria-label="6-digit invitation code"
      style={{ display: 'grid', gridTemplateColumns: 'repeat(6, minmax(0, 1fr))', gap: 8 }}
    >
      {digits.map((digit, i) => (
        <input
          key={i}
          ref={(el) => {
            inputsRef.current[i] = el;
          }}
          type="text"
          inputMode="numeric"
          pattern="[0-9]*"
          maxLength={6}
          autoComplete={i === 0 ? 'one-time-code' : 'off'}
          aria-label={`Invitation code digit ${i + 1} of 6`}
          disabled={disabled}
          value={digit}
          onChange={(e) => setAt(i, e.target.value)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={handlePaste}
          style={{
            textAlign: 'center',
            fontSize: 20,
            fontWeight: 700,
            fontFamily: 'monospace',
            padding: '10px 4px',
          }}
        />
      ))}
    </div>
  );
}

export default function InviteOnboarding() {
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [signed, setSigned] = useState(false);
  const [userEmail, setUserEmail] = useState('');
  const [token, setToken] = useState('');
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [previewError, setPreviewError] = useState('');
  const [code, setCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [useCodeMode, setUseCodeMode] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);

  async function refreshSessionAndInvite(currentToken: string) {
    if (!cloudConfigured()) {
      setReady(true);
      return;
    }
    const isSigned = await cloudSignedIn();
    setSigned(isSigned);
    if (isSigned) {
      const session = await cloudClient().auth.getSession();
      setUserEmail(session.data.session?.user.email ?? '');
      if (currentToken) {
        try {
          const info = await previewInvite(currentToken);
          setPreview(info);
          setPreviewError('');
          if (info.mechanicName) setDisplayName(info.mechanicName);
        } catch (err) {
          setPreview(null);
          setPreviewError(err instanceof Error ? err.message : 'Unable to verify invitation.');
        }
      }
    }
    setReady(true);
  }

  useEffect(() => {
    const found = inviteFromUrl();
    setToken(found);
    void refreshSessionAndInvite(found);
  }, []);

  async function handleAcceptToken(e: FormEvent) {
    e.preventDefault();
    if (busy || !token) return;
    setBusy(true);
    setMessage('');
    setIsError(false);
    try {
      await acceptInviteByToken(token, displayName);
      setMessage('Invitation accepted! Opening your mechanic workspace…');
      router.push('/login');
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : 'Could not accept invitation.');
    } finally {
      setBusy(false);
    }
  }

  async function handleAcceptCode(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (!/^\d{6}$/.test(code)) {
      setIsError(true);
      setMessage('Enter all 6 digits of your invitation code.');
      return;
    }
    setBusy(true);
    setMessage('');
    setIsError(false);
    try {
      await acceptInviteByCode(code, displayName);
      setMessage('Joined garage! Opening your mechanic workspace…');
      router.push('/login');
    } catch (err) {
      setIsError(true);
      setMessage(err instanceof Error ? err.message : 'Could not verify invitation code.');
    } finally {
      setBusy(false);
    }
  }

  if (!ready) {
    return (
      <AuthShell>
        <section className="os-auth-card">
          <p role="status">Checking invitation…</p>
        </section>
      </AuthShell>
    );
  }

  if (!signed) {
    return (
      <AuthShell>
        <div style={{ display: 'grid', gap: 12, width: '100%', maxWidth: 440 }}>
          <p className="notice" role="status" style={{ margin: 0 }}>
            <ShieldCheck size={16} aria-hidden="true" />
            <span>
              {token
                ? 'Sign in or create an account with your invited email to accept this garage invitation.'
                : 'Sign in or create an account to join your garage with your 6-digit invitation code.'}
            </span>
          </p>
          <LoginForm
            redirectPath="/invite"
            onLogin={async () => {
              await refreshSessionAndInvite(token);
            }}
          />
        </div>
      </AuthShell>
    );
  }

  const showTokenCard = Boolean(token) && !useCodeMode;

  return (
    <AuthShell>
      <section className="os-auth-card" style={{ maxWidth: 460 }}>
        <div style={{ marginBottom: 14 }}>
          <Brand />
        </div>

        <h1 style={{ fontSize: 22 }}>
          {showTokenCard ? 'Accept garage invitation' : 'Join your garage'}
        </h1>
        <p style={{ margin: '0 0 16px', fontSize: 13.5 }}>
          Signed in as <strong>{userEmail}</strong>
        </p>

        {showTokenCard && previewError && (
          <div className="notice" role="alert" style={{ marginBottom: 14 }}>
            <AlertCircle size={16} aria-hidden="true" />
            <span>{previewError}</span>
          </div>
        )}

        {showTokenCard && preview && (
          <div
            style={{
              padding: 14,
              borderRadius: 10,
              background: 'var(--os-elevated)',
              border: '1px solid var(--os-line)',
              marginBottom: 16,
              display: 'grid',
              gap: 6,
            }}
          >
            {preview.garageName && (
              <div>
                <small>Inviting garage</small>
                <div style={{ fontWeight: 600, fontSize: 16 }}>{preview.garageName}</div>
              </div>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <span className="bb-badge bb-badge-blue">Role: {preview.role}</span>
              <span
                className={
                  preview.status === 'pending' ? 'bb-badge bb-badge-green' : 'bb-badge bb-badge-amber'
                }
              >
                {preview.status === 'pending' ? 'Valid invitation' : preview.status}
              </span>
            </div>
            {!preview.emailMatch && (
              <p style={{ margin: '6px 0 0', fontSize: 13, color: 'var(--os-danger, #dc2626)' }}>
                This invitation was sent to a different email address. Sign out and sign in with the invited email.
              </p>
            )}
            {preview.emailMatch && preview.status !== 'pending' && (
              <p style={{ margin: '6px 0 0', fontSize: 13 }}>
                {preview.status === 'expired'
                  ? 'This invitation has expired. Ask your garage owner to resend it.'
                  : preview.status === 'revoked'
                    ? 'This invitation was revoked. Ask your garage owner for a new invitation.'
                    : 'This invitation has already been accepted.'}
              </p>
            )}
          </div>
        )}

        {showTokenCard && preview?.emailMatch && preview.status === 'pending' && (
          <form style={{ display: 'grid', gap: 14 }} onSubmit={handleAcceptToken}>
            <label>
              Your name
              <input
                name="displayName"
                required
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Mohan Kumar"
              />
            </label>
            <button type="submit" disabled={busy} style={{ width: '100%' }}>
              <ArrowRight size={16} aria-hidden="true" />
              <span>{busy ? 'Joining garage…' : 'Accept invitation'}</span>
            </button>
          </form>
        )}

        {!showTokenCard && (
          <form style={{ display: 'grid', gap: 14 }} onSubmit={handleAcceptCode}>
            <label>
              Your name (optional if already set)
              <input
                name="displayName"
                maxLength={80}
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="Mohan Kumar"
              />
            </label>
            <div>
              <span style={{ display: 'block', fontSize: 13, fontWeight: 500, marginBottom: 6 }}>
                Enter 6-digit invitation code
              </span>
              <SixDigitCodeInput value={code} onChange={setCode} disabled={busy} />
              <small style={{ display: 'block', marginTop: 6 }}>
                You can paste the full 6-digit code from your invitation email.
              </small>
            </div>
            <button type="submit" disabled={busy || code.length !== 6} style={{ width: '100%' }}>
              <KeyRound size={16} aria-hidden="true" />
              <span>{busy ? 'Verifying code…' : 'Join garage'}</span>
            </button>
          </form>
        )}

        {message && (
          <p className="notice" role={isError ? 'alert' : 'status'} style={{ marginTop: 14 }}>
            {isError ? <AlertCircle size={16} aria-hidden="true" /> : <CheckCircle size={16} aria-hidden="true" />}
            <span>{message}</span>
          </p>
        )}

        <div className="os-auth-links" style={{ marginTop: 16 }}>
          {token && (
            <button
              type="button"
              className="os-text-link"
              onClick={() => {
                setUseCodeMode((v) => !v);
                setMessage('');
              }}
            >
              {useCodeMode ? 'Use invitation link instead' : 'Enter 6-digit code instead'}
            </button>
          )}
          <button
            type="button"
            className="os-text-link"
            onClick={() => {
              void cloudLogout().then(() => {
                setSigned(false);
                setPreview(null);
              });
            }}
          >
            <LogOut size={14} aria-hidden="true" /> Sign out
          </button>
          <Link
            href="/login"
            className="os-text-link"
            onClick={() => {
              if (preview?.status === 'redeemed') clearPendingInvite();
            }}
          >
            Go to dashboard
          </Link>
        </div>
      </section>
    </AuthShell>
  );
}
