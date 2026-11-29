'use client';

import GarageShell, { type GarageSection } from './GarageShell';
import AuthShell from './AuthShell';
import JobPipeline, { Activity } from './JobPipeline';
import { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle,
  Copy,
  Download,
  FileText,
  LogOut,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Send,
  Sparkles,
} from 'lucide-react';
import Brand from './Brand';
import Voice from './Voice';
import TranscriptField from './TranscriptField';
import { LoginForm, Onboard, TeamSettings, Assignment } from './Account';
import Directory from './Directory';
import Finance, { InvoiceTerms, InvoiceBreakdown } from './Finance';
import ShareRepair from './ShareRepair';
import StarterCatalogueModal from './StarterCatalogueModal';
import { downloadInvoicePdf } from '../lib/invoice-pdf';
import { matchApprovedPrice } from '../lib/starter-catalogue';
import { Insights } from './Insights';
import {
  GarageRequestError,
  cloudClient,
  cloudAction,
  cloudConfigured,
  cloudExtract,
  cloudGarage,
  cloudLogout,
  cloudTranscribe,
  type CloudEntry,
  type CloudJob,
  type CloudPrice,
  type GarageData,
} from '../lib/cloud';
import {
  amount,
  billable,
  displayDate,
  hear,
  line,
  money,
  newJob,
  prompt,
  total,
  type Entry,
  type Job,
  type Price,
} from '../lib/engine';

type Submit = (action: string, data: Record<string, unknown>) => Promise<boolean>;
const text = (value: FormDataEntryValue | null) => (typeof value === 'string' ? value.trim() : '');
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Unable to reach the garage.');
const field = (
  name: string,
  label: string,
  options: { required?: boolean; type?: string; defaultValue?: string; maxLength?: number } = {},
) => (
  <label key={name}>
    {label}
    <input
      name={name}
      required={options.required ?? true}
      maxLength={options.maxLength ?? 80}
      type={options.type ?? 'text'}
      defaultValue={options.defaultValue}
    />
  </label>
);

function asEntry(row: CloudEntry): Entry {
  return {
    id: row.id,
    name: row.name,
    category: row.category,
    quantity: Number(row.quantity),
    unit: row.unit,
    paise: row.unit_paise,
    source: row.price_source ?? 'Missing',
    by: row.price_by ?? '',
    at: row.price_at ?? '',
    approval: row.approval,
    completed: row.completed,
    origin: 'text',
  };
}

function asPrice(row: CloudPrice): Price {
  return {
    ...row,
    unitPaise: row.unit_paise,
    sparePartId: row.spare_part_id,
    compatibilityNote: row.compatibility_note,
    updatedAt: row.updated_at,
  };
}

type WorkspacePhase =
  | 'checking'
  | 'signed_out'
  | 'loading_workspace'
  | 'onboarding'
  | 'ready'
  | 'connection_error';

export default function Cloud() {
  const [data, setData] = useState<GarageData | null>(null);
  const [userEmail, setUserEmail] = useState<string>('');
  const [phase, setPhase] = useState<WorkspacePhase>('checking');
  const [sessionNotice, setSessionNotice] = useState('');
  const [connectionError, setConnectionError] = useState<{
    heading: string;
    detail: string;
    code?: string;
  } | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [selected, select] = useState('');
  const [section, setSection] = useState<GarageSection>('overview');
  const [showNewRepair, setShowNewRepair] = useState(false);
  const [priceSearch, setPriceSearch] = useState('');
  const [priceCategory, setPriceCategory] = useState<'all' | 'Part' | 'Labour' | 'Service'>('all');
  const [showAddPrice, setShowAddPrice] = useState(false);
  const [showStarterCatalogue, setShowStarterCatalogue] = useState(false);
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);

  const intakeStart = useRef<number | null>(null);
  const lock = useRef(false);
  const pending = useRef<{ signature: string; key: ReturnType<typeof crypto.randomUUID> } | null>(null);
  const phaseRef = useRef<WorkspacePhase>('checking');

  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  async function loadWorkspace(id?: string, routeByRole = false): Promise<GarageData | null> {
    if (!data) setPhase('loading_workspace');
    setConnectionError(null);
    try {
      const result = await cloudGarage(id);
      setData(result);
      const active = result.garages.find((g) => g.id === result.garageId) ?? result.garages[0];
      if (!active) {
        setPhase('onboarding');
      } else {
        if (routeByRole && active.role === 'mechanic') {
          setSection('jobs');
        }
        setPhase('ready');
      }
      return result;
    } catch (e) {
      if (e instanceof GarageRequestError && e.status === 401) {
        await cloudLogout().catch(() => {});
        setData(null);
        select('');
        setUserEmail('');
        setSessionNotice('Your session has expired. Please sign in again.');
        setPhase('signed_out');
        return null;
      }
      const isAuthz = e instanceof GarageRequestError && e.status === 403;
      setConnectionError({
        heading: isAuthz ? 'Garage access denied' : 'Unable to connect to your garage',
        detail:
          e instanceof Error
            ? e.message
            : 'Could not reach the garage service. Check your connection and retry.',
        code: e instanceof GarageRequestError ? `HTTP ${e.status}` : 'NETWORK',
      });
      setPhase('connection_error');
      return null;
    }
  }

  useEffect(() => {
    let active = true;
    async function start() {
      if (!cloudConfigured()) {
        if (active) setPhase('signed_out');
        return;
      }
      try {
        const sessionRes = await cloudClient().auth.getSession();
        const session = sessionRes.data.session;
        if (!active) return;
        if (!session) {
          setPhase('signed_out');
          return;
        }
        setUserEmail(session.user.email ?? '');
        await loadWorkspace(undefined, true);
      } catch (e) {
        if (active) {
          setConnectionError({
            heading: 'Unable to verify session',
            detail: e instanceof Error ? e.message : 'Please check your connection and retry.',
            code: 'AUTH_INIT',
          });
          setPhase('connection_error');
        }
      }
    }
    void start();
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!cloudConfigured()) return;
    let previousUser: string | undefined;
    const {
      data: { subscription },
    } = cloudClient().auth.onAuthStateChange((event, session) => {
      const nextUser = session?.user.id;
      if (session?.user.email) setUserEmail(session.user.email);
      if (event === 'SIGNED_OUT') {
        setData(null);
        setUserEmail('');
        select('');
        pending.current = null;
        setConnectionError(null);
        setPhase('signed_out');
      } else if (previousUser && nextUser && previousUser !== nextUser) {
        location.reload();
      } else if (event === 'SIGNED_IN' && session && phaseRef.current === 'signed_out') {
        setSessionNotice('');
        void loadWorkspace(undefined, true);
      }
      previousUser = nextUser;
    });
    return () => subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function load(id?: string) {
    const result = await cloudGarage(id);
    setData(result);
    return result;
  }

  const garage = data?.garages.find((g) => g.id === data.garageId);
  const activeGarage = garage?.id;
  const signed = phase === 'ready' || phase === 'onboarding';

  useEffect(() => {
    if (!activeGarage || !signed) return;
    let current = true;
    let reading = false;
    async function refresh() {
      if (!current || reading || lock.current || document.visibilityState === 'hidden') return;
      reading = true;
      try {
        const fresh = await cloudGarage(activeGarage);
        if (current && !lock.current) {
          setData((old) =>
            old !== null &&
            old.garageId === activeGarage &&
            old.jobs.every((j) => (fresh.jobs.find((n) => n.id === j.id)?.version ?? Infinity) >= j.version)
              ? fresh
              : old,
          );
        }
      } catch (e) {
        if (current) {
          setMessage(errorText(e));
          if (e instanceof GarageRequestError && (e.status === 401 || e.status === 403)) {
            setData(null);
            select('');
            if (e.status === 401) {
              setSessionNotice('Your session has expired. Please sign in again.');
              setPhase('signed_out');
            } else {
              setConnectionError({
                heading: 'Garage access denied',
                detail: e.message,
                code: 'HTTP 403',
              });
              setPhase('connection_error');
            }
          }
        }
      } finally {
        reading = false;
      }
    }
    const client = cloudClient();
    const channel = client
      .channel('workshop-' + activeGarage)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'jobs', filter: 'garage_id=eq.' + activeGarage },
        refresh,
      )
      .subscribe();
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      current = false;
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      void client.removeChannel(channel);
    };
  }, [activeGarage, signed]);

  async function guarded(fn: () => Promise<void>) {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    setMessage('');
    try {
      await fn();
      return true;
    } catch (e) {
      setMessage(errorText(e));
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  const submit: Submit = (action, payload) =>
    guarded(async () => {
      if (!garage) throw Error('Select an authorised garage.');
      const signature = JSON.stringify([garage.id, action, payload]);
      if (pending.current?.signature !== signature) {
        pending.current = { signature, key: crypto.randomUUID() };
      }
      const result = await cloudAction(garage.id, action, payload, pending.current.key);
      await load(garage.id);
      pending.current = null;
      if (action === 'create_job' && result.id) {
        select(result.id);
        setShowNewRepair(false);
      }
      setMessage('Saved to your garage.');
    });

  const job = data?.jobs.find((j) => j.id === selected);
  function navigate(next: GarageSection) {
    select('');
    setSection(next);
  }
  const signOut = () =>
    void guarded(async () => {
      await cloudLogout();
      setData(null);
      setConnectionError(null);
      setSessionNotice('');
      setPhase('signed_out');
      navigate('overview');
      pending.current = null;
    });

  const notice = message && (
    <p className="notice" role="status">
      <CheckCircle size={16} aria-hidden="true" />
      <span>{message}</span>
    </p>
  );

  if (phase === 'checking' || phase === 'loading_workspace') {
    return (
      <AuthShell>
        <section className="os-auth-card" aria-label="Workspace loading">
          <div style={{ marginBottom: 14 }}>
            <Brand />
          </div>
          <h1 style={{ fontSize: 22 }}>
            {phase === 'checking' ? 'Checking session…' : 'Opening your garage…'}
          </h1>
          <p role="status" style={{ margin: 0 }}>
            {phase === 'checking'
              ? 'Verifying your authentication status.'
              : 'Loading garage membership, job cards, and inventory.'}
          </p>
        </section>
      </AuthShell>
    );
  }

  if (phase === 'signed_out' || !cloudConfigured()) {
    return (
      <AuthShell>
        {notice}
        <LoginForm
          sessionNotice={sessionNotice}
          onLogin={async () => {
            const session = await cloudClient().auth.getSession();
            setUserEmail(session.data.session?.user.email ?? '');
            setSessionNotice('');
            await loadWorkspace(undefined, true);
          }}
        />
      </AuthShell>
    );
  }

  if (phase === 'connection_error') {
    return (
      <AuthShell>
        <section className="os-auth-card" aria-label="Garage connection error">
          <div style={{ marginBottom: 14 }}>
            <Brand />
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
            <AlertCircle size={22} aria-hidden="true" style={{ color: 'var(--bb-error)', flexShrink: 0 }} />
            <h1 style={{ fontSize: 22, margin: 0 }}>
              {connectionError?.heading || 'Unable to connect to your garage'}
            </h1>
          </div>
          <p style={{ margin: '0 0 12px', fontSize: 13.5 }}>
            {connectionError?.detail || 'We could not load your garage workspace. Check your connection and retry.'}
          </p>
          {connectionError?.code && (
            <p style={{ margin: '0 0 16px' }}>
              <span className="bb-badge bb-badge-neutral">Reference: {connectionError.code}</span>
            </p>
          )}
          <div style={{ display: 'grid', gap: 10 }}>
            <button
              type="button"
              disabled={retrying}
              onClick={() => {
                setRetrying(true);
                void loadWorkspace(undefined, true).finally(() => setRetrying(false));
              }}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>{retrying ? 'Connecting…' : 'Retry connection'}</span>
            </button>
            <button type="button" className="secondary" disabled={busy || retrying} onClick={signOut}>
              <LogOut size={15} aria-hidden="true" />
              <span>Sign out</span>
            </button>
          </div>
        </section>
      </AuthShell>
    );
  }

  if (phase === 'onboarding' || !data || !garage) {
    return (
      <AuthShell>
        {notice}
        <div style={{ display: 'grid', gap: 10, width: '100%', maxWidth: 460 }}>
          <Onboard
            onComplete={async (id, options) => {
              await loadWorkspace(id, true);
              if (options?.openStarterCatalogue) {
                setSection('price-list');
                setShowStarterCatalogue(true);
              }
            }}
          />
          <button type="button" className="secondary" style={{ width: '100%' }} onClick={signOut}>
            <LogOut size={15} aria-hidden="true" />
            <span>Sign out</span>
          </button>
        </div>
      </AuthShell>
    );
  }

  const owner = garage.role === 'owner';
  const todayStr = new Date().toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
  });
  const activeJobsCount = data.jobs.filter((j) => j.status !== 'invoiced').length;
  const pendingApprovalsCount = data.entries.filter((e) => e.approval === 'pending').length;
  const todayIso = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kolkata' });
  const midnight = Date.parse(todayIso + 'T00:00:00+05:30');
  const todayRevenuePaise = data.invoices
    .filter((i) => !i.voided_at && Date.parse(i.created_at) >= midnight)
    .reduce((sum, i) => sum + i.total_paise, 0);

  const activePricesCount = data.prices.filter((p) => p.active).length;
  const priceQuery = priceSearch.trim().toLowerCase();
  const filteredPrices = data.prices.filter(
    (p) =>
      (priceCategory === 'all' || p.category === priceCategory) &&
      (!priceQuery ||
        p.name.toLowerCase().includes(priceQuery) ||
        p.aliases.some((a) => a.toLowerCase().includes(priceQuery)) ||
        (p.compatibility_note || '').toLowerCase().includes(priceQuery)),
  );
  const editingPrice = data.prices.find((p) => p.id === editingPriceId) ?? null;

  return (
    <GarageShell
      garage={garage.name}
      userEmail={userEmail}
      role={garage.role}
      section={section}
      onNavigate={navigate}
      onSignOut={signOut}
      onRefresh={() =>
        void guarded(async () => {
          await load(garage.id);
        })
      }
      busy={busy}
    >
      {notice}

      {data.garages.length > 1 && (
        <div style={{ maxWidth: 320, marginBottom: 16 }}>
          <label>
            Active garage
            <select
              value={garage.id}
              disabled={busy}
              onChange={(e) => {
                const id = e.target.value;
                void guarded(async () => {
                  await load(id);
                  select('');
                });
              }}
            >
              {data.garages.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      )}

      {job ? (
        <>
          <button type="button" className="secondary" style={{ marginBottom: 14 }} onClick={() => select('')}>
            <ArrowLeft size={16} aria-hidden="true" />
            <span>Back to jobs</span>
          </button>
          <CloudCard
            key={garage.id + job.id + job.version}
            job={job}
            data={data}
            submit={submit}
            disabled={busy}
            owner={owner}
          />
        </>
      ) : (
        <>
          {section === 'overview' && (
            <>
              <div className="bb-page-head">
                <div>
                  <h1>Overview</h1>
                  <p className="bb-page-head-sub">
                    {garage.name} · {todayStr}
                  </p>
                </div>
                {owner && (
                  <button
                    type="button"
                    onClick={() => {
                      const next = !showNewRepair;
                      setShowNewRepair(next);
                      intakeStart.current = next ? performance.now() : null;
                    }}
                  >
                    <Plus size={16} aria-hidden="true" />
                    <span>{showNewRepair ? 'Close intake' : 'New repair'}</span>
                  </button>
                )}
              </div>

              <div className="bb-kpi-grid">
                <div className="bb-kpi-card">
                  <small>Active jobs</small>
                  <strong>{activeJobsCount}</strong>
                </div>
                <div className="bb-kpi-card">
                  <small>Today&apos;s billed revenue</small>
                  <strong>{money(todayRevenuePaise)}</strong>
                </div>
                <div className="bb-kpi-card">
                  <small>Pending approvals</small>
                  <strong>{pendingApprovalsCount}</strong>
                </div>
                <div className="bb-kpi-card">
                  <small>Issued invoices</small>
                  <strong>{data.invoices.filter((i) => !i.voided_at).length}</strong>
                </div>
              </div>
            </>
          )}

          {section === 'jobs' && owner && (
            <div style={{ marginBottom: 14 }}>
              <button
                type="button"
                onClick={() => {
                  const next = !showNewRepair;
                  setShowNewRepair(next);
                  intakeStart.current = next ? performance.now() : null;
                }}
              >
                <Plus size={16} aria-hidden="true" />
                <span>{showNewRepair ? 'Close intake' : 'New repair'}</span>
              </button>
            </div>
          )}

          {(section === 'overview' || section === 'jobs') && (
            <>
              {owner && showNewRepair && (
                <section className="panel" aria-label="Start repair job">
                  <h2>Start repair job</h2>
                  <form
                    className="formgrid"
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const fields = Object.fromEntries(f);
                      void submit('create_job', {
                        ...fields,
                        intakeMs:
                          intakeStart.current === null
                            ? undefined
                            : Math.min(86400000, Math.round(performance.now() - intakeStart.current)),
                        phone: text(f.get('phone')).replace(/^\+91[ -]?/, '').replace(/[ -]/g, ''),
                        odometer: f.get('odometer') ? Number(f.get('odometer')) : undefined,
                      });
                    }}
                  >
                    {field('customerName', 'Customer name')}
                    {field('phone', 'Indian mobile number', { type: 'tel' })}
                    {field('registration', 'Registration number')}
                    <label>
                      Vehicle category
                      <select name="category">
                        <option>Motorcycle</option>
                        <option>Scooter</option>
                        <option>Electric two-wheeler</option>
                      </select>
                    </label>
                    {field('manufacturer', 'Manufacturer', { required: false })}
                    {field('model', 'Vehicle model')}
                    <Assignment garageId={garage.id} />
                    {field('odometer', 'Odometer in km', { type: 'number', required: false })}
                    <label style={{ gridColumn: '1 / -1' }}>
                      Customer complaint or notes
                      <textarea name="complaint" rows={2} maxLength={500} />
                    </label>
                    <div>
                      <button disabled={busy}>Open job card</button>
                    </div>
                  </form>
                </section>
              )}

              <JobPipeline data={data} open={select} owner={owner} />
            </>
          )}

          {section === 'overview' && owner && (
            <>
              <Finance mode="summary" garageId={garage.id} owner invoices={data.invoices} jobs={data.jobs} />
              <Insights data={data} open={select} />
              <Activity data={data} />
            </>
          )}

          {section === 'mechanics' && owner && (
            <TeamSettings garageId={garage.id} reload={async () => { await load(garage.id); }} />
          )}

          {section === 'customers' && owner && (
            <Directory data={data} open={select} refresh={() => load(garage.id)} />
          )}

          {section === 'approvals' && owner && <JobPipeline data={data} open={select} owner approvals />}

          {section === 'insights' && owner && <Insights data={data} open={select} />}

          {section === 'price-list' && (
              <div style={{ display: 'grid', gap: 16 }}>
                <section className="panel">
                  <div className="pipeline-title">
                    <div>
                      <h2>Garage Memory (Approved Price List)</h2>
                      <p style={{ margin: 0 }}>
                        {activePricesCount} active approved{' '}
                        {activePricesCount === 1 ? 'price' : 'prices'}
                        {!owner && ' · Read-only for mechanics'}
                      </p>
                    </div>
                    {owner && (
                      <div className="tools">
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => {
                            setShowStarterCatalogue((v) => !v);
                            setShowAddPrice(false);
                            setEditingPriceId(null);
                          }}
                        >
                          <Sparkles size={15} aria-hidden="true" />
                          <span>Import starter catalogue</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setShowAddPrice((v) => !v);
                            setShowStarterCatalogue(false);
                            setEditingPriceId(null);
                          }}
                        >
                          <Plus size={15} aria-hidden="true" />
                          <span>{showAddPrice ? 'Close form' : 'Add approved price'}</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {owner && showStarterCatalogue && (
                    <div style={{ marginBottom: 16 }}>
                      <StarterCatalogueModal
                        garageId={garage.id}
                        existingNames={data.prices.map((p) => p.name)}
                        onClose={() => setShowStarterCatalogue(false)}
                        onImported={async (res) => {
                          setShowStarterCatalogue(false);
                          await load(garage.id);
                          setMessage(
                            `Starter catalogue imported: ${res.createdPrices} approved prices, ${res.createdParts} spare parts (${res.skipped} existing skipped).`,
                          );
                        }}
                      />
                    </div>
                  )}

                  {owner && (showAddPrice || editingPrice) && (
                    <div
                      key={editingPrice?.id ?? 'new-price'}
                      style={{
                        padding: 16,
                        borderRadius: 10,
                        background: 'var(--os-elevated)',
                        border: '1px solid var(--os-line)',
                        marginBottom: 16,
                      }}
                    >
                      <div className="pipeline-title" style={{ marginBottom: 10 }}>
                        <h3>{editingPrice ? `Edit ${editingPrice.name}` : 'Add approved price'}</h3>
                        <button
                          type="button"
                          className="secondary"
                          onClick={() => {
                            setShowAddPrice(false);
                            setEditingPriceId(null);
                          }}
                        >
                          Cancel
                        </button>
                      </div>
                      <form
                        className="formgrid"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const f = new FormData(e.currentTarget);
                          const name = text(f.get('name'));
                          const parsedPaise = amount(text(f.get('price')));
                          if (parsedPaise === null) {
                            setMessage('Enter a valid unit price.');
                            return;
                          }
                          const existing =
                            editingPrice ?? data.prices.find((p) => p.name.toLowerCase() === name.toLowerCase());
                          void submit('price', {
                            id: existing?.id,
                            name,
                            active: existing?.active ?? true,
                            category: f.get('category'),
                            aliases: text(f.get('aliases'))
                              .split(',')
                              .map((x) => x.trim())
                              .filter(Boolean),
                            unitPaise: parsedPaise,
                          }).then((ok) => {
                            if (ok) {
                              setShowAddPrice(false);
                              setEditingPriceId(null);
                            }
                          });
                        }}
                      >
                        {field('name', 'Item name', { defaultValue: editingPrice?.name })}
                        {field('price', 'Approved unit price (₹)', {
                          defaultValue: editingPrice ? String(editingPrice.unit_paise / 100) : '',
                        })}
                        {field('aliases', 'Aliases, comma separated', {
                          required: false,
                          defaultValue: editingPrice?.aliases.join(', '),
                        })}
                        <label>
                          Category
                          <select name="category" defaultValue={editingPrice?.category ?? 'Part'}>
                            <option>Part</option>
                            <option>Service</option>
                            <option>Labour</option>
                          </select>
                        </label>
                        <div style={{ alignSelf: 'end' }}>
                          <button disabled={busy}>
                            {editingPrice ? 'Update approved price' : 'Save approved price'}
                          </button>
                        </div>
                      </form>
                    </div>
                  )}

                  <div className="tools" style={{ marginBottom: 14, alignItems: 'center' }}>
                    <label className="pipeline-search" style={{ flex: '1 1 260px', margin: 0 }}>
                      <Search size={16} aria-hidden="true" />
                      <input
                        type="search"
                        aria-label="Search Garage Memory"
                        placeholder="Search items, aliases, or compatibility"
                        value={priceSearch}
                        onChange={(e) => setPriceSearch(e.target.value)}
                      />
                    </label>
                    <select
                      aria-label="Filter price list by category"
                      value={priceCategory}
                      onChange={(e) => setPriceCategory(e.target.value as typeof priceCategory)}
                    >
                      <option value="all">All categories ({data.prices.length})</option>
                      <option value="Part">Parts ({data.prices.filter((p) => p.category === 'Part').length})</option>
                      <option value="Labour">Labour ({data.prices.filter((p) => p.category === 'Labour').length})</option>
                      <option value="Service">Services ({data.prices.filter((p) => p.category === 'Service').length})</option>
                    </select>
                  </div>

                  {!filteredPrices.length ? (
                    <div style={{ padding: '18px 0 6px' }}>
                      <p style={{ margin: '0 0 12px' }}>
                        {!data.prices.length
                          ? 'No owner-approved garage prices yet. Import the two-wheeler starter catalogue or add your first approved rate.'
                          : 'No matching prices in Garage Memory.'}
                      </p>
                      {owner && !data.prices.length && (
                        <div className="tools">
                          <button type="button" onClick={() => setShowStarterCatalogue(true)}>
                            <Sparkles size={15} aria-hidden="true" />
                            <span>Import starter catalogue</span>
                          </button>
                          <button type="button" className="secondary" onClick={() => setShowAddPrice(true)}>
                            <Plus size={15} aria-hidden="true" />
                            <span>Add approved price</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="bb-table-wrap">
                      <table className="bb-table">
                        <thead>
                          <tr>
                            <th>Item</th>
                            <th>Category</th>
                            <th>Approved price</th>
                            <th>Aliases</th>
                            <th>Status</th>
                            <th>Updated</th>
                            {owner && <th>Actions</th>}
                          </tr>
                        </thead>
                        <tbody>
                          {filteredPrices.map((p) => (
                            <tr key={p.id}>
                              <td>
                                <strong>{p.name}</strong>
                                {p.unit && p.unit !== 'unit' && (
                                  <small style={{ marginLeft: 6 }}>per {p.unit}</small>
                                )}
                                {p.compatibility_note && (
                                  <small style={{ display: 'block', marginTop: 2 }}>{p.compatibility_note}</small>
                                )}
                              </td>
                              <td>
                                <span className="bb-badge bb-badge-neutral">{p.category}</span>
                              </td>
                              <td>
                                <strong>{money(p.unit_paise)}</strong>
                              </td>
                              <td>
                                <small>{p.aliases.length ? p.aliases.join(', ') : '—'}</small>
                              </td>
                              <td>
                                <span className={p.active ? 'bb-badge bb-badge-green' : 'bb-badge bb-badge-neutral'}>
                                  {p.active ? 'Active' : 'Inactive'}
                                </span>
                              </td>
                              <td>
                                <small>{p.updated_at ? displayDate(p.updated_at) : '—'}</small>
                              </td>
                              {owner && (
                                <td>
                                  <div className="tools">
                                    <button
                                      type="button"
                                      className="secondary"
                                      disabled={busy}
                                      onClick={() => {
                                        setEditingPriceId(p.id);
                                        setShowAddPrice(false);
                                      }}
                                    >
                                      <Pencil size={14} aria-hidden="true" />
                                      <span>Edit</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      className="secondary"
                                      onClick={() =>
                                        void submit('price', {
                                          id: p.id,
                                          name: p.name,
                                          category: p.category,
                                          unitPaise: p.unit_paise,
                                          active: !p.active,
                                          aliases: p.aliases,
                                        })
                                      }
                                    >
                                      {p.active ? 'Deactivate' : 'Activate'}
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              </div>
          )}

          {owner && ['inventory', 'invoices', 'settings'].includes(section) && (
            <Finance
              mode={section as 'inventory' | 'invoices' | 'settings'}
              garageId={garage.id}
              garageName={garage.name}
              onReloadGarage={async () => {
                await load(garage.id);
              }}
              owner
              invoices={data.invoices}
              jobs={data.jobs}
            />
          )}

          {section === 'settings' && (
            <section className="panel">
              <h2>Speech &amp; recognition preferences</h2>
              <label style={{ maxWidth: 320 }}>
                Preferred speech language
                <select
                  defaultValue={localStorage.getItem('billbol.speech.language') || 'hi-IN'}
                  onChange={(e) => localStorage.setItem('billbol.speech.language', e.target.value)}
                >
                  <option value="hi-IN">हिन्दी / Hinglish</option>
                  <option value="en-IN">Indian English</option>
                </select>
              </label>
            </section>
          )}
        </>
      )}
    </GarageShell>
  );
}

const jobBadge = {
  active: ['Active', 'bb-badge bb-badge-amber'],
  review: ['Awaiting approval', 'bb-badge bb-badge-blue'],
  invoiced: ['Invoiced', 'bb-badge bb-badge-green'],
} as const;

function CloudCard({
  job,
  data,
  owner,
  disabled,
  submit,
}: {
  job: CloudJob;
  data: GarageData;
  owner: boolean;
  disabled: boolean;
  submit: Submit;
}) {
  const vehicle = data.vehicles.find((v) => v.id === job.vehicle_id)!;
  const customer = data.customers.find((c) => c.id === job.customer_id)!;
  const rows = data.entries.filter((e) => e.job_id === job.id);
  const prices = data.prices.map(asPrice);
  const aiReady = Boolean(data.aiConfigured ?? data.geminiConfigured);

  const [draft, setDraft] = useState<Job>(() => ({
    ...newJob({
      customer: customer.name,
      phone: customer.phone,
      registration: vehicle.registration,
      category: vehicle.category,
      manufacturer: vehicle.manufacturer,
      model: vehicle.model,
      mechanic: job.mechanic,
      complaint: '',
      odometer: '',
    }),
    entries: rows.map(asEntry),
  }));

  const extractLock = useRef(false);
  const [input, setInput] = useState('');
  const [lastSpoken, setLastSpoken] = useState('');
  const [notice, setNotice] = useState('');
  const [ai, setAI] = useState(aiReady);
  const [processing, process] = useState(false);
  const [showReassign, setShowReassign] = useState(false);
  const [showFinalise, setShowFinalise] = useState(false);
  const [showVoid, setShowVoid] = useState(false);
  const [confirmZero, setConfirmZero] = useState(false);

  const draftKey = ['billbol.unsynced', data.userId, data.garageId, job.id, job.version].join('.');
  const [restored, restore] = useState(false);
  const [lang, language] = useState(() => localStorage.getItem('billbol.speech.language') || 'hi-IN');
  const evidence = useRef({ origin: 'text', transcript: '', recordingMs: 0 });

  useEffect(() => {
    try {
      const raw = sessionStorage.getItem(draftKey);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.expires > Date.now()) {
          setInput(saved.input);
          setDraft((v) => ({ ...v, draft: saved.draft }));
          evidence.current = saved.evidence;
        } else {
          sessionStorage.removeItem(draftKey);
        }
      }
    } catch {}
    restore(true);
  }, [draftKey]);

  useEffect(() => {
    if (!restored) return;
    try {
      if (!draft.draft && !input) {
        sessionStorage.removeItem(draftKey);
      } else {
        sessionStorage.setItem(
          draftKey,
          JSON.stringify({
            input,
            draft: draft.draft,
            evidence: evidence.current,
            expires: Date.now() + 12 * 3600000,
          }),
        );
      }
    } catch {}
  }, [draftKey, input, draft, restored]);

  const base = { jobId: job.id, version: job.version };
  const invoice = data.invoices.find((i) => i.job_id === job.id && !i.voided_at);

  async function parse(inputText: string, voice = false) {
    if (!inputText.trim() || extractLock.current || processing || disabled) return;
    const clearReviewed = () => {
      if (!voice) setInput((current) => (current === inputText ? '' : current));
    };
    setNotice('');
    setLastSpoken(inputText.trim());
    const next = structuredClone(draft);
    if (!draft.draft) {
      evidence.current.transcript = '';
      evidence.current.origin = voice ? 'voice' : 'text';
      if (!voice) evidence.current.recordingMs = 0;
    }
    if (voice) evidence.current.origin = 'voice';
    evidence.current.transcript = (evidence.current.transcript + ' ' + inputText.trim()).trim().slice(-4000);

    if (/^(confirm|save|haan|yes|हाँ)( kar do)?[.!?]?$/i.test(inputText.trim())) {
      setNotice('Use Confirm and save below to write your reviewed changes.');
      return;
    }

    if (ai && !next.draft) {
      extractLock.current = true;
      process(true);
      try {
        const proposal = await cloudExtract(
          data.garageId!,
          inputText,
          rows.slice(0, 20).map((e) => e.name),
        );
        if (proposal.uncertain) {
          if (voice) setInput(inputText);
          setNotice(proposal.clarification || 'Please clarify the repair.');
          return;
        }
        if (['ADD_ITEM', 'REQUEST_APPROVAL', 'RECOMMEND_ITEM'].includes(proposal.intent) && proposal.items.length) {
          const items = [...next.entries];
          for (const p of proposal.items) {
            const matched = matchApprovedPrice(prices, p.name, p.category);
            if (matched.kind === 'ambiguous') {
              setNotice(
                `Multiple approved items match "${p.name}": ${matched.matches.map((m) => m.name).join(', ')}. Please specify the exact item.`,
              );
              return;
            }
            const list = matched.kind === 'match' ? matched.price : undefined;
            const resolvedName = list?.name ?? p.name;
            if (items.some((e) => e.name.toLowerCase() === resolvedName.toLowerCase())) {
              throw Error('Repair already exists. Use garage parsing to correct its price.');
            }
            const explicit = p.explicitPriceWords ? amount(p.explicitPriceWords) : null;
            const paise = p.explicitPriceWords ? explicit : (list?.unitPaise ?? null);
            items.push({
              id: crypto.randomUUID(),
              name: resolvedName,
              category: list?.category ?? p.category,
              quantity: p.quantity,
              unit: list?.unit || p.unit,
              approval: p.approval,
              completed: p.completed,
              paise,
              source: explicit !== null ? 'Mechanic input' : paise !== null ? 'Garage price list' : 'Missing',
              origin: voice ? 'voice' : 'text',
              by: job.mechanic,
              at: new Date().toISOString(),
            });
          }
          next.draft = { items };
          setDraft(next);
          clearReviewed();
          if (proposal.clarification && items.some((i) => i.paise === null)) {
            setNotice(proposal.clarification);
          }
          return;
        }
      } catch (e) {
        if (voice) setInput(inputText);
        setNotice(errorText(e) + ' Garage parsing is available.');
        return;
      } finally {
        extractLock.current = false;
        process(false);
      }
    }

    hear(next, inputText, prices, voice ? 'voice' : 'text');
    setDraft(next);
    if (voice && !next.draft) setInput(inputText);
    if (JSON.stringify(next.draft) !== JSON.stringify(draft.draft)) clearReviewed();
  }

  async function save() {
    const proposal = draft.draft;
    if (!proposal || proposal.choice) return;
    const adds = proposal.items.filter((i) => !rows.some((r) => r.id === i.id));
    const removed = rows.filter((r) => !proposal.items.some((i) => i.id === r.id));
    const edited = proposal.items.filter((i) => {
      const old = rows.find((r) => r.id === i.id);
      return old && (i.quantity !== Number(old.quantity) || i.paise !== old.unit_paise || i.completed !== old.completed);
    });
    if ((adds.length ? 1 : 0) + removed.length + edited.length !== 1) {
      setNotice('Confirm one edit at a time, or submit one group of new repairs.');
      return;
    }
    if (adds.length) {
      await submit('save_entries', {
        ...base,
        capture: evidence.current,
        entries: adds.map((e) => ({
          name: e.name,
          category: e.category,
          quantity: e.quantity,
          unit: e.unit,
          unitPaise: e.paise,
          source: e.paise === null ? null : /garage.*price list/i.test(e.source) ? 'price_list' : 'mechanic',
          priceId: /garage.*price list/i.test(e.source)
            ? prices.find((p) => p.name.toLowerCase() === e.name.toLowerCase() && p.active)?.id
            : undefined,
          approval: e.approval,
          completed: e.completed,
        })),
      });
    }
    if (removed.length) {
      await submit('remove_entry', { ...base, capture: evidence.current, entryId: removed[0].id });
    }
    if (edited.length) {
      const e = edited[0];
      const old = rows.find((r) => r.id === e.id)!;
      await submit('edit_entry', {
        ...base,
        capture: evidence.current,
        entryId: e.id,
        unitPaise: e.paise !== old.unit_paise ? e.paise : undefined,
        completed: e.completed,
        quantity: e.quantity,
      });
    }
  }

  const hasZeroCompleted = Boolean(
    draft.draft?.items.some((e) => e.completed && ['approved', 'none'].includes(e.approval) && e.paise === 0),
  );
  const canSave =
    draft.draft &&
    !draft.draft.choice &&
    !draft.draft.items.some((e) => e.completed && e.paise === null) &&
    (!hasZeroCompleted || confirmZero);

  const receipt =
    invoice &&
    [
      'BILLBOL — SERVICE RECEIPT',
      invoice.snapshot.garage,
      'BB-' + invoice.number,
      invoice.snapshot.customer,
      invoice.snapshot.vehicle + ' · ' + invoice.snapshot.registration,
      displayDate(invoice.created_at),
      '',
      ...invoice.snapshot.items.map((e) => e.name + ' (' + e.quantity + ' ' + e.unit + ') — ' + money(e.line_paise)),
      '',
      'Total ' + money(invoice.total_paise),
      'Thank you for visiting!',
    ].join('\n');

  const [statusLabel, statusClass] = jobBadge[job.status];

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      <section className="panel" style={{ margin: 0 }}>
        <div className="pipeline-title" style={{ marginBottom: 0 }}>
          <div>
            <h2 style={{ marginBottom: 4 }}>
              {vehicle.manufacturer} {vehicle.model} · {vehicle.registration}
            </h2>
            <p style={{ margin: 0 }}>
              {customer.name} ({customer.phone}) · Mechanic: {job.mechanic}
            </p>
          </div>
          <span className={statusClass}>{statusLabel}</span>
        </div>
      </section>

      {notice && (
        <p className="notice" role="status">
          <AlertCircle size={16} aria-hidden="true" />
          <span>{notice}</span>
        </p>
      )}

      <div className="bb-job-grid">
        {job.status === 'active' && (
          <section className="panel" style={{ margin: 0 }}>
            <div className="pipeline-title">
              <h2>Voice &amp; dictation workspace</h2>
              {aiReady && (
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={ai}
                    disabled={processing}
                    onChange={(e) => setAI(e.target.checked)}
                  />
                  <Sparkles size={14} aria-hidden="true" />
                  <span>{data.aiProvider === 'gemini' ? 'Gemini AI' : 'Groq AI'}</span>
                </label>
              )}
            </div>

            <label style={{ maxWidth: 240 }}>
              Speech language
              <select value={lang} onChange={(e) => language(e.target.value)}>
                <option value="hi-IN">हिन्दी / Hinglish</option>
                <option value="en-IN">Indian English</option>
              </select>
            </label>

            <Voice
              lang={lang}
              threshold={0.65}
              onAttempt={(seconds, failed) => {
                if (!failed) {
                  evidence.current.recordingMs = Math.min(
                    600000,
                    (draft.draft ? evidence.current.recordingMs : 0) + Math.round(seconds * 1000),
                  );
                }
              }}
              onTranscript={(t) => void parse(t, true)}
              onTranscribeAudio={data.whisperConfigured ? (blob) => cloudTranscribe(data.garageId!, blob) : undefined}
              disabled={disabled || processing}
            />

            <TranscriptField
              value={input}
              change={setInput}
              submit={() => void parse(input)}
              busy={processing || disabled}
              label={draft.draft ? 'Reply or correct the proposed work' : 'Repair update or clarification'}
              action="Review update"
            />

            {(input || draft.draft) && <small>Unsynced draft · this browser tab</small>}

            <p role="status" style={{ marginTop: 10, fontWeight: 500, color: 'var(--os-fg)' }}>
              {prompt(draft)}
            </p>

            {draft.draft?.choice?.map((id) => (
              <button
                key={id}
                type="button"
                className="secondary"
                style={{ marginRight: 6, marginBottom: 6 }}
                onClick={() => {
                  const next = structuredClone(draft);
                  const entry = next.draft!.items.find((e) => e.id === id);
                  if (entry) {
                    const cmd = next.draft!.command || '';
                    next.draft = { items: next.draft!.items };
                    hear(next, entry.name + ' ' + cmd, prices, 'text');
                    setDraft(next);
                  }
                }}
              >
                {draft.draft!.items.find((e) => e.id === id)?.name}
              </button>
            ))}

            {draft.draft && (
              <div
                style={{
                  marginTop: 14,
                  padding: 14,
                  borderRadius: 10,
                  background: 'var(--os-elevated)',
                  border: '1px solid var(--os-line)',
                }}
              >
                <div className="pipeline-title">
                  <h3>AI repair review</h3>
                  <strong>{money(total(draft.draft.items))}</strong>
                </div>

                {lastSpoken && (
                  <p style={{ fontSize: 12, marginTop: 0 }}>
                    Transcript: &ldquo;{lastSpoken}&rdquo;
                  </p>
                )}

                <div>
                  {draft.draft.items.map((e) => (
                    <div key={e.id} className="bb-entry-row">
                      <div>
                        <strong>{e.name}</strong>{' '}
                        <span className="bb-badge bb-badge-neutral">{e.category}</span>
                        <small style={{ display: 'block', marginTop: 2 }}>
                          {e.quantity} {e.unit} · {e.source} ·{' '}
                          {e.approval === 'none' ? (e.completed ? 'completed' : 'incomplete') : e.approval}
                        </small>
                      </div>
                      <strong>{e.paise === null ? 'Price missing' : money(e.paise)}</strong>
                    </div>
                  ))}
                </div>

                {hasZeroCompleted && (
                  <label style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, fontSize: 13 }}>
                    <input
                      type="checkbox"
                      checked={confirmZero}
                      onChange={(e) => setConfirmZero(e.target.checked)}
                      style={{ width: 'auto' }}
                    />
                    <span>Confirm ₹0 complimentary / free service</span>
                  </label>
                )}

                <div className="tools" style={{ marginTop: 12 }}>
                  <button type="button" disabled={!canSave || disabled} onClick={() => void save()}>
                    Confirm and save
                  </button>
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => setDraft({ ...draft, draft: null, message: 'Update cancelled.' })}
                  >
                    Cancel update
                  </button>
                </div>
              </div>
            )}
          </section>
        )}

        <div style={{ display: 'grid', gap: 16 }}>
          {owner && <ShareRepair garageId={data.garageId!} jobId={job.id} />}

          <section className="panel" style={{ margin: 0 }}>
            <div className="pipeline-title">
              <h2>Confirmed work</h2>
              <strong>{money(total(rows.map(asEntry)))}</strong>
            </div>

            {!rows.length && <p>No confirmed entries yet.</p>}

            {rows.map((row) => (
              <div key={row.id} className="bb-entry-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                  <div>
                    <strong>{row.name}</strong>{' '}
                    <span className="bb-badge bb-badge-neutral">{row.category}</span>
                    <small style={{ display: 'block', marginTop: 2 }}>
                      {row.quantity} {row.unit} ·{' '}
                      {row.approval === 'none' ? 'Approval not required' : row.approval} ·{' '}
                      {row.completed ? 'completed' : 'incomplete'} · {row.price_source ?? 'Price missing'}
                      {row.unit_paise !== null ? ' · ' + money(row.unit_paise) + ' per ' + row.unit : ''}
                      {row.price_at ? ' · ' + displayDate(row.price_at) : ''}
                    </small>
                  </div>
                  <strong>{billable(asEntry(row)) ? money(line(asEntry(row))) : 'Excluded'}</strong>
                </div>

                {job.status === 'active' && owner && ['pending', 'recommended'].includes(row.approval) && (
                  <form
                    className="tools"
                    style={{ alignItems: 'flex-end' }}
                    onSubmit={(event) => {
                      event.preventDefault();
                      const price = amount(text(new FormData(event.currentTarget).get('quote')));
                      if (price === null) {
                        setNotice('Enter a valid quoted unit price.');
                        return;
                      }
                      void submit('edit_entry', { ...base, entryId: row.id, unitPaise: price });
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      {field('quote', 'Quoted unit price (₹)', {
                        defaultValue: row.unit_paise === null ? '' : String(row.unit_paise / 100),
                      })}
                    </div>
                    <button disabled={disabled || Boolean(draft.draft)}>Save estimate</button>
                  </form>
                )}

                {job.status === 'active' && !row.completed && ['approved', 'none'].includes(row.approval) && (
                  <form
                    className="tools"
                    style={{ alignItems: 'flex-end' }}
                    onSubmit={(e) => {
                      e.preventDefault();
                      const f = new FormData(e.currentTarget);
                      const p = amount(text(f.get('price')));
                      if (p === null) {
                        setNotice('Enter a valid unit price.');
                        return;
                      }
                      void submit('edit_entry', { ...base, entryId: row.id, completed: true, unitPaise: p });
                    }}
                  >
                    <div style={{ flex: 1 }}>
                      {field('price', 'Confirmed unit price (₹)', {
                        defaultValue: row.unit_paise !== null ? String(row.unit_paise / 100) : '',
                      })}
                    </div>
                    <button disabled={disabled || Boolean(draft.draft)}>Mark repair completed</button>
                  </form>
                )}
              </div>
            ))}

            <div className="tools" style={{ marginTop: 14 }}>
              {job.status === 'active' && (
                <button
                  type="button"
                  disabled={disabled || Boolean(draft.draft) || !rows.some((r) => r.completed)}
                  onClick={() => void submit('submit_review', base)}
                >
                  <Send size={15} aria-hidden="true" />
                  <span>Submit job for owner review</span>
                </button>
              )}

              {owner && job.status === 'active' && (
                <button type="button" className="secondary" onClick={() => setShowReassign((v) => !v)}>
                  {showReassign ? 'Hide assignment' : 'Change assignment'}
                </button>
              )}

              {job.status === 'review' && owner && (
                <>
                  <button
                    type="button"
                    className="secondary"
                    disabled={disabled}
                    onClick={() => void submit('reopen', base)}
                  >
                    Return to active repairs
                  </button>
                  <button type="button" onClick={() => setShowFinalise((v) => !v)}>
                    <FileText size={15} aria-hidden="true" />
                    <span>{showFinalise ? 'Hide invoice options' : 'Finalise invoice'}</span>
                  </button>
                </>
              )}
            </div>

            {owner && job.status === 'active' && showReassign && (
              <form
                style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--os-line)' }}
                className="tools"
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit('reassign', { ...base, assignedTo: new FormData(e.currentTarget).get('assignedTo') });
                }}
              >
                <div style={{ flex: 1 }}>
                  <Assignment garageId={data.garageId!} defaultId={job.assigned_to || undefined} />
                </div>
                <button disabled={disabled || Boolean(draft.draft)}>Save assignment</button>
              </form>
            )}

            {job.status === 'review' && owner && showFinalise && (
              <div style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--os-line)' }}>
                <InvoiceTerms garageId={data.garageId!} jobId={job.id} subtotalPaise={total(rows.map(asEntry))} />
                <p>Only completed, priced work with the required customer consent will be invoiced.</p>
                <button
                  type="button"
                  disabled={disabled || Boolean(draft.draft) || !rows.some((e) => billable(asEntry(e)))}
                  onClick={() => void submit('invoice', base)}
                >
                  Confirm and issue invoice
                </button>
              </div>
            )}
          </section>

          {receipt && invoice && (
            <section className="panel" style={{ margin: 0 }}>
              <h2>Receipt BB-{invoice.number}</h2>
              <InvoiceBreakdown invoice={invoice} />
              <pre
                style={{
                  whiteSpace: 'pre-wrap',
                  padding: 12,
                  borderRadius: 8,
                  background: 'var(--os-elevated)',
                  border: '1px solid var(--os-line)',
                  fontSize: 12.5,
                }}
              >
                {receipt}
              </pre>
              <div className="tools">
                <button
                  type="button"
                  onClick={() =>
                    void downloadInvoicePdf(invoice).catch(() =>
                      setNotice('Unable to generate PDF. Use Print receipt.'),
                    )
                  }
                >
                  <Download size={15} aria-hidden="true" />
                  <span>Download PDF</span>
                </button>
                <button
                  type="button"
                  className="secondary"
                  onClick={() =>
                    void navigator.clipboard.writeText(receipt).then(
                      () => setNotice('Receipt copied.'),
                      () => setNotice('Select and copy the receipt text.'),
                    )
                  }
                >
                  <Copy size={15} aria-hidden="true" />
                  <span>Copy WhatsApp Bill</span>
                </button>
                <a
                  className="action secondary"
                  href={'https://wa.me/91' + invoice.snapshot.phone + '?text=' + encodeURIComponent(receipt)}
                  target="_blank"
                  rel="noreferrer"
                >
                  Open WhatsApp draft
                </a>
                <button type="button" className="secondary" onClick={() => window.print()}>
                  <Printer size={15} aria-hidden="true" />
                  <span>Print receipt</span>
                </button>
                {owner && (
                  <button type="button" className="secondary" onClick={() => setShowVoid((v) => !v)}>
                    {showVoid ? 'Keep invoice' : 'Cancel invoice'}
                  </button>
                )}
              </div>

              {owner && showVoid && (
                <form
                  style={{ marginTop: 14, paddingTop: 14, borderTop: '1px solid var(--os-line)' }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    void submit('void_invoice', {
                      ...base,
                      note: text(new FormData(e.currentTarget).get('note')),
                    });
                  }}
                >
                  {field('note', 'Reason for cancellation')}
                  <button className="danger-btn" style={{ marginTop: 10 }} disabled={disabled}>
                    Confirm cancellation and reopen job
                  </button>
                </form>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
