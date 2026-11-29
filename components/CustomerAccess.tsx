'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, CheckCircle, Download, Printer, RefreshCw } from 'lucide-react';
import BrandLogo from './BrandLogo';
import { ThemeToggle } from './Theme';
import { displayDate, money } from '../lib/engine';
import { downloadInvoicePdf, type PrintableInvoice } from '../lib/invoice-pdf';

type Item = {
  id: string;
  name: string;
  category: string;
  quantity: number;
  unit: string;
  unit_paise: number | null;
  total: number | null;
  offered: boolean;
  approval: string;
  completed: boolean;
  reason: string | null;
};

type Invoice = {
  number: number;
  date: string;
  total: number;
  garage: string;
  customer: string;
  vehicle: string;
  registration: string;
  garage_contact?: string;
  subtotal_paise?: number;
  discount_paise?: number;
  tax_bps?: number;
  tax_paise?: number;
  items: { name: string; quantity: number; unit: string; price: number; total: number }[];
};

type Detail = {
  garage: string;
  customer: string;
  registration: string;
  vehicle: string;
  opened: string;
  status: string;
  expires: string;
  entries: Item[];
  invoice: Invoice | null;
  history: { opened: string; status: string; repairs: string | null; total: number | null }[];
};

async function request(token: string, entry?: string, decision?: string): Promise<Detail> {
  const response = await fetch('/api/customer/access', {
    method: 'POST',
    cache: 'no-store',
    referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(entry ? { action: 'decide', token, entry, decision } : { action: 'read', token }),
  });
  const data = await response.json();
  if (!response.ok) throw Error(data.error || 'Unable to load the repair record.');
  return data;
}

function invoiceModel(i: Invoice): PrintableInvoice {
  return {
    number: i.number,
    created_at: i.date,
    total_paise: i.total,
    snapshot: {
      ...i,
      items: i.items.map((e) => ({ ...e, unit_paise: e.price, line_paise: e.total })),
    },
  };
}

function approvalBadge(approval: string) {
  if (approval === 'approved') return ['Customer approved', 'bb-badge bb-badge-green'] as const;
  if (approval === 'rejected') return ['Customer rejected', 'bb-badge bb-badge-red'] as const;
  if (approval === 'pending') return ['Awaiting your approval', 'bb-badge bb-badge-amber'] as const;
  if (approval === 'recommended') return ['Recommended repair', 'bb-badge bb-badge-blue'] as const;
  return ['Recorded repair', 'bb-badge bb-badge-neutral'] as const;
}

export default function CustomerAccess() {
  const [key, setKey] = useState('');
  const [detail, setDetail] = useState<Detail | null>(null);
  const [busy, setBusy] = useState(true);
  const [msg, setMsg] = useState('');
  const [isError, setIsError] = useState(false);
  const [choice, choose] = useState<{ id: string; decision: string } | null>(null);

  useEffect(() => {
    const token = new URLSearchParams(location.hash.slice(1)).get('key') ?? '';
    let current = true;
    if (!/^[A-Za-z0-9_-]{43}$/.test(token)) {
      setBusy(false);
      setMsg('Open the private link shared by your garage.');
      return;
    }
    setKey(token);
    void request(token)
      .then((d) => {
        if (current) setDetail(d);
      })
      .catch((e) => {
        if (current) {
          setIsError(true);
          setMsg(e.message);
        }
      })
      .finally(() => {
        if (current) setBusy(false);
      });
    return () => {
      current = false;
    };
  }, []);

  async function refresh(id?: string, decision?: string) {
    setBusy(true);
    setMsg('');
    setIsError(false);
    try {
      setDetail(await request(key, id, decision));
      choose(null);
      if (id) setMsg('Your decision has been recorded.');
    } catch (e) {
      setIsError(true);
      setMsg(e instanceof Error ? e.message : 'Could not save the decision.');
    } finally {
      setBusy(false);
    }
  }

  const i = detail?.invoice;

  return (
    <div className="customer-portal-shell">
      <header className="os-top customer-portal-bar">
        <BrandLogo size="sm" />
        <ThemeToggle />
      </header>

      <main className="work customer-record">
        <div className="bb-page-head">
          <div>
            <small>Customer repair record</small>
            <h1>{detail?.vehicle || 'Your repair record'}</h1>
            {detail && (
              <p className="bb-page-head-sub">
                {detail.registration} · {detail.customer} · {detail.garage} · Opened {displayDate(detail.opened)} IST ·{' '}
                {detail.status}
              </p>
            )}
          </div>
          {detail && (
            <button type="button" disabled={busy} className="secondary" onClick={() => void refresh()}>
              <RefreshCw size={15} aria-hidden="true" />
              <span>Refresh progress</span>
            </button>
          )}
        </div>

        {busy && (
          <p className="notice" role="status">
            <span>Loading repair record…</span>
          </p>
        )}

        {msg && (
          <p className="notice" role={isError ? 'alert' : 'status'}>
            {isError ? <AlertCircle size={16} aria-hidden="true" /> : <CheckCircle size={16} aria-hidden="true" />}
            <span>{msg}</span>
          </p>
        )}

        {detail && (
          <>
            <section className="panel">
              <h2>Repair progress</h2>
              {detail.entries.length === 0 && (
                <p>Your garage has opened the job. Repairs will appear here as they are recorded.</p>
              )}

              <div>
                {detail.entries.map((e) => {
                  const [badgeText, badgeClass] = approvalBadge(e.approval);
                  return (
                    <article key={e.id} className="bb-entry-row" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                        <div>
                          <h3 style={{ margin: '0 0 4px' }}>{e.name}</h3>
                          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                            <span className="bb-badge bb-badge-neutral">
                              {e.category === 'Part' ? 'Parts' : e.category === 'Labour' ? 'Labour' : 'Service'}
                            </span>
                            <span className={badgeClass}>{badgeText}</span>
                            <span className={e.completed ? 'bb-badge bb-badge-green' : 'bb-badge bb-badge-neutral'}>
                              {e.completed ? 'Completed' : 'Work pending'}
                            </span>
                          </div>
                          <small style={{ display: 'block', marginTop: 6 }}>
                            Quantity: {e.quantity} {e.unit}
                          </small>
                          {e.reason && (
                            <p style={{ margin: '4px 0 0', fontSize: 13 }}>
                              Reason for work · {e.reason}
                            </p>
                          )}
                        </div>

                        <div style={{ textAlign: 'right' }}>
                          <strong style={{ fontSize: 16 }}>
                            {e.total === null ? 'Price pending' : money(e.total)}
                          </strong>
                          {e.total === 0 && (
                            <small style={{ display: 'block' }}>Complimentary / ₹0 confirmed</small>
                          )}
                        </div>
                      </div>

                      {e.offered && (
                        <div className="tools" style={{ marginTop: 10 }}>
                          {choice?.id === e.id ? (
                            <>
                              <p style={{ margin: 0, width: '100%' }}>
                                Confirm that you {choice.decision === 'approved' ? 'approve' : 'reject'} {e.name}
                                {e.total === null ? '' : ' at ' + money(e.total)}?
                              </p>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void refresh(e.id, choice.decision)}
                              >
                                Confirm decision
                              </button>
                              <button type="button" className="secondary" onClick={() => choose(null)}>
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                disabled={busy || e.total === null}
                                onClick={() => choose({ id: e.id, decision: 'approved' })}
                              >
                                Approve repair
                              </button>
                              <button
                                type="button"
                                className="secondary"
                                disabled={busy}
                                onClick={() => choose({ id: e.id, decision: 'rejected' })}
                              >
                                Reject repair
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </article>
                  );
                })}
              </div>
            </section>

            {i && (
              <section className="panel customer-invoice" aria-label="Invoice preview">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
                  <div>
                    <BrandLogo theme="light" size="sm" href={null} />
                    <h2 style={{ margin: '10px 0 4px' }}>{i.garage}</h2>
                    {i.garage_contact && <p style={{ margin: 0 }}>{i.garage_contact}</p>}
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong style={{ fontSize: 18 }}>Invoice #{i.number}</strong>
                    <p style={{ margin: '4px 0 0' }}>{displayDate(i.date)} IST</p>
                  </div>
                </div>

                <p style={{ margin: '0 0 12px', fontWeight: 500 }}>
                  {i.customer} · {i.vehicle} · {i.registration}
                </p>

                <div>
                  {i.items.map((e, n) => (
                    <div key={n} className="receipt-line">
                      <span>
                        {e.name} · {e.quantity} {e.unit} × {money(e.price)}
                      </span>
                      <strong>{money(e.total)}</strong>
                    </div>
                  ))}
                </div>

                <div style={{ marginTop: 14, display: 'grid', gap: 4, textAlign: 'right' }}>
                  <p style={{ margin: 0 }}>Subtotal · {money(i.subtotal_paise ?? i.total)}</p>
                  {!!i.discount_paise && <p style={{ margin: 0 }}>Discount · {money(i.discount_paise)}</p>}
                  {!!i.tax_paise && (
                    <p style={{ margin: 0 }}>
                      Tax ({(i.tax_bps ?? 0) / 100}%) · {money(i.tax_paise)}
                    </p>
                  )}
                  <h3 style={{ margin: '6px 0 0', fontSize: 20 }}>Total · {money(i.total)}</h3>
                </div>

                <div className="tools" style={{ marginTop: 16 }}>
                  <button
                    type="button"
                    onClick={() =>
                      void downloadInvoicePdf(invoiceModel(i)).catch(() => {
                        setIsError(true);
                        setMsg('PDF unavailable. Use Print or save.');
                      })
                    }
                  >
                    <Download size={15} aria-hidden="true" />
                    <span>Download invoice PDF</span>
                  </button>
                  <button type="button" className="secondary" onClick={() => window.print()}>
                    <Printer size={15} aria-hidden="true" />
                    <span>Print or save</span>
                  </button>
                </div>
              </section>
            )}

            <section className="panel">
              <h2>Previous visits</h2>
              {detail.history.length === 0 ? (
                <p>No previous visits recorded for you and this vehicle at this garage.</p>
              ) : (
                detail.history.map((h, n) => (
                  <p key={n}>
                    {displayDate(h.opened)} · {h.repairs || h.status}
                    {h.total !== null ? ' · ' + money(h.total) : ''}
                  </p>
                ))
              )}
            </section>

            <p>Private access expires {displayDate(detail.expires)} IST.</p>
          </>
        )}
      </main>
    </div>
  );
}
