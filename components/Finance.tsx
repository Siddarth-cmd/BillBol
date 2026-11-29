'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Archive, Boxes, CheckCircle, Package, Plus, Receipt, RefreshCw, RotateCcw, Search, Sparkles } from 'lucide-react';
import { money, displayDate } from '../lib/engine';
import type { CloudInvoice, CloudJob } from '../lib/cloud';
import { STARTER_PARTS } from '../lib/starter-catalogue';
import StarterCatalogueModal from './StarterCatalogueModal';
import {
  bulkInitStock,
  readFinance,
  readTerms,
  writeFinance,
  paise,
  paymentBalance,
  type FinanceData,
  type InvoiceAmounts,
  type Part,
} from '../lib/finance';

const field = (f: FormData, key: string) => String(f.get(key) ?? '').trim();
const problem = (e: unknown) => (e instanceof Error ? e.message : 'Unable to reach your garage.');
type Props = {
  mode?: 'summary' | 'inventory' | 'invoices' | 'settings';
  garageId: string;
  garageName?: string;
  onReloadGarage?: () => Promise<void>;
  owner: boolean;
  invoices: CloudInvoice[];
  jobs?: CloudJob[];
};
type Run = (action: string, body: () => Record<string, unknown>, done?: () => void) => void;

export function InvoiceBreakdown({ invoice }: { invoice: CloudInvoice }) {
  const snapshot = invoice.snapshot as InvoiceAmounts;
  return (
    <div className="billbol-invoice-amounts">
      {snapshot.garage_contact && <p>{snapshot.garage_contact}</p>}
      <p>
        Subtotal {money(snapshot.subtotal_paise ?? invoice.total_paise)}
        <br />
        Discount {money(snapshot.discount_paise ?? 0)}
        <br />
        Tax ({(snapshot.tax_bps ?? 0) / 100}%) {money(snapshot.tax_paise ?? 0)}
        <br />
        <strong>Grand total {money(invoice.total_paise)}</strong>
      </p>
    </div>
  );
}

export function InvoiceTerms({
  garageId,
  jobId,
  subtotalPaise,
}: {
  garageId: string;
  jobId: string;
  subtotalPaise?: number;
}) {
  const [terms, setTerms] = useState<{ discount: number; taxBps: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const lock = useRef(false);

  useEffect(() => {
    let live = true;
    readTerms(garageId, jobId).then(
      (t) => {
        if (live) setTerms(t);
      },
      (e) => {
        if (live) setMsg(problem(e));
      },
    );
    return () => {
      live = false;
    };
  }, [garageId, jobId]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = new FormData(event.currentTarget);
    lock.current = true;
    setBusy(true);
    setMsg('');
    try {
      const discount = paise(field(form, 'amount'));
      if (subtotalPaise !== undefined && discount > subtotalPaise) {
        throw Error('Discount exceeds the confirmed subtotal.');
      }
      await writeFinance(garageId, 'discount', { jobId, discount });
      setTerms(await readTerms(garageId, jobId));
      setMsg('Invoice discount saved.');
    } catch (e) {
      setMsg(problem(e));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  const base = subtotalPaise !== undefined && terms ? subtotalPaise - terms.discount : undefined;
  const tax =
    base !== undefined && base >= 0 && terms
      ? Number((BigInt(base) * BigInt(terms.taxBps) + 5000n) / 10000n)
      : undefined;

  return (
    <div className="panel">
      <h3>Invoice terms</h3>
      {terms ? (
        <>
          <p>
            Saved discount {money(terms.discount)} · Garage tax {terms.taxBps / 100}%
          </p>
          {base !== undefined && tax !== undefined && (
            <p>
              <strong>Payable {money(base + tax)}</strong>
            </p>
          )}
          <form key={jobId + terms.discount} onSubmit={save} className="tools" style={{ alignItems: 'flex-end' }}>
            <label style={{ flex: 1, minWidth: 180 }}>
              Invoice discount (₹)
              <input name="amount" type="number" min="0" step="0.01" required defaultValue={terms.discount / 100} />
            </label>
            <button disabled={busy}>Save discount</button>
          </form>
        </>
      ) : (
        !msg && <p>Loading invoice terms…</p>
      )}
      {msg && (
        <p className="notice" role="status">
          <span>{msg}</span>
        </p>
      )}
    </div>
  );
}

function StockForm({ part, busy, run }: { part?: Part; busy: boolean; run: Run }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const f = new FormData(form);
    run(
      'part',
      () => ({
        ...(part ? { id: part.id } : { name: field(f, 'name'), unit: field(f, 'unit') }),
        purchase: paise(field(f, 'purchase')),
        selling: paise(field(f, 'selling')),
        reorder: field(f, 'reorder'),
      }),
      () => {
        if (!part) form.reset();
      },
    );
  }
  return (
    <form className="formgrid" onSubmit={submit}>
      {!part && (
        <>
          <label>
            Repair item name
            <input required name="name" maxLength={80} placeholder="Engine oil" />
          </label>
          <label>
            Stock and repair unit
            <input required name="unit" maxLength={24} defaultValue="unit" list="stock-units" />
          </label>
          <datalist id="stock-units">
            <option value="unit" />
            <option value="piece" />
            <option value="litre" />
            <option value="set" />
          </datalist>
        </>
      )}
      <label>
        Purchase price (₹ per unit)
        <input
          required
          name="purchase"
          type="number"
          min="0"
          max="1000000"
          step=".01"
          defaultValue={part && part.purchase_paise / 100}
        />
      </label>
      <label>
        Selling price (₹ per unit)
        <input
          required
          name="selling"
          type="number"
          min="0"
          max="1000000"
          step=".01"
          defaultValue={part && part.selling_paise / 100}
        />
      </label>
      <label>
        Low stock threshold
        <input
          required
          name="reorder"
          type="number"
          min="0"
          max="1000000"
          step=".001"
          defaultValue={part?.reorder_level ?? 0}
        />
      </label>
      <div style={{ alignSelf: 'end' }}>
        <button disabled={busy}>{part ? 'Save stock settings' : 'Create stock item'}</button>
      </div>
    </form>
  );
}

export default function Finance(props: Props) {
  return props.owner ? <OwnerFinance key={props.garageId} {...props} /> : null;
}

function OwnerFinance({ garageId, garageName, onReloadGarage, invoices, mode }: Props) {
  const [data, setData] = useState<FinanceData | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const lock = useRef(false);
  const [search, setSearch] = useState('');
  const [low, setLow] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [partId, setPartId] = useState('');
  const [showAddPart, setShowAddPart] = useState(false);
  const [showStarter, setShowStarter] = useState(false);
  const [showBulkStock, setShowBulkStock] = useState(false);
  const [bulkQuantities, setBulkQuantities] = useState<Record<string, string>>({});
  const [limit, setLimit] = useState(20);
  const [invoiceId, setInvoiceId] = useState('');

  const load = useCallback(async () => {
    setData(await readFinance(garageId));
  }, [garageId]);

  useEffect(() => {
    let live = true;
    readFinance(garageId).then(
      (rows) => {
        if (live) setData(rows);
      },
      (e) => {
        if (live) setMsg(problem(e));
      },
    );
    return () => {
      live = false;
    };
  }, [garageId]);

  const run: Run = async (action, body, done) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setMsg('');
    try {
      await writeFinance(garageId, action, body());
      done?.();
      setMsg('Saved to your garage.');
    } catch (e) {
      setMsg(problem(e));
      setBusy(false);
      lock.current = false;
      return;
    }
    try {
      await load();
    } catch {
      setData(null);
      setMsg('Change saved. Refresh to load the updated balances.');
    } finally {
      setBusy(false);
      lock.current = false;
    }
  };

  if (!data) {
    return (
      <section className="panel">
        <h2>{mode === 'inventory' ? 'Inventory' : mode === 'settings' ? 'Billing preferences' : 'Invoices & payments'}</h2>
        <p role="status">{msg || 'Loading stock and payment records…'}</p>
        {msg && (
          <button type="button" onClick={() => void load().catch((e) => setMsg(problem(e)))}>
            Retry
          </button>
        )}
      </section>
    );
  }

  const activeParts = data.parts.filter((p) => p.active !== false);
  const parts = data.parts.filter(
    (p) =>
      (showArchived || p.active !== false) &&
      (p.name.toLowerCase().includes(search.toLowerCase()) ||
        (p.compatibility_note || '').toLowerCase().includes(search.toLowerCase())) &&
      (!low || (p.active !== false && Number(p.quantity) <= Number(p.reorder_level))),
  );
  const selected = data.parts.find((p) => p.id === partId);
  const activeInvoices = invoices.filter((i) => !i.voided_at);
  const invoice = activeInvoices.find((i) => i.id === invoiceId) ?? activeInvoices[0];
  const payments = data.payments.filter((p) => p.invoice_id === invoice?.id);
  const balance = invoice && paymentBalance(Number(invoice.total_paise), payments);
  const moves = data.moves.filter((m) => !selected || m.part_id === selected.id);
  const outstanding = activeInvoices.reduce(
    (n, i) => n + paymentBalance(Number(i.total_paise), data.payments.filter((p) => p.invoice_id === i.id)).outstanding,
    0,
  );
  const outOfStockCount = activeParts.filter((p) => Number(p.quantity) === 0).length;
  const lowCount = activeParts.filter((p) => Number(p.quantity) > 0 && Number(p.quantity) <= Number(p.reorder_level)).length;
  const inStockCount = activeParts.filter((p) => Number(p.quantity) > Number(p.reorder_level)).length;

  function openBulkStockPanel() {
    const initial: Record<string, string> = {};
    for (const p of activeParts) {
      initial[p.id] = String(p.quantity);
    }
    setBulkQuantities(initial);
    setShowBulkStock((v) => !v);
    setShowAddPart(false);
    setShowStarter(false);
  }

  function applySuggestedBulkQuantities() {
    const suggestedByName = new Map(
      STARTER_PARTS.map((item) => [item.name.toLowerCase(), item.suggestedStockQty]),
    );
    setBulkQuantities((prev) => {
      const next = { ...prev };
      for (const p of activeParts) {
        const suggested = suggestedByName.get(p.name.trim().toLowerCase());
        if (suggested !== undefined && Number(p.quantity) === 0) {
          next[p.id] = String(suggested);
        }
      }
      return next;
    });
  }

  async function submitBulkStock() {
    if (lock.current) return;
    const changes = activeParts
      .map((p) => ({ part: p, target: Number(bulkQuantities[p.id] ?? p.quantity) }))
      .filter(({ part, target }) => Number.isFinite(target) && target >= 0 && target !== Number(part.quantity));

    if (!changes.length) {
      setMsg('No quantity changes to apply.');
      return;
    }

    lock.current = true;
    setBusy(true);
    setMsg('');
    try {
      const res = await bulkInitStock(
        garageId,
        changes.map(({ part, target }) => ({
          id: part.id,
          quantity: target,
          reason: 'Opening stock (bulk setup)',
        })),
      );
      setShowBulkStock(false);
      await load();
      setMsg(`Opening stock updated for ${res.updated} spare ${res.updated === 1 ? 'part' : 'parts'}.`);
    } catch (e) {
      setMsg(problem(e));
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }

  if (mode === 'summary') {
    return (
      <div className="bb-kpi-grid" style={{ marginTop: 16 }}>
        <div className="bb-kpi-card">
          <small>Low-stock items</small>
          <strong>{lowCount}</strong>
        </div>
        <div className="bb-kpi-card">
          <small>Outstanding payments</small>
          <strong>{money(outstanding)}</strong>
        </div>
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {msg && (
        <p className="notice" role="status">
          <span>{msg}</span>
        </p>
      )}

      {(!mode || mode === 'inventory') && (
        <>
          <section className="panel">
            <div className="pipeline-title">
              <div>
                <h2>Spare parts inventory</h2>
                <p style={{ margin: 0 }}>
                  {activeParts.length} tracked {activeParts.length === 1 ? 'part' : 'parts'} · {inStockCount} in stock · {lowCount} low stock · {outOfStockCount} out of stock
                </p>
              </div>
              <div className="tools">
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() => void load().then(() => setMsg('Balances refreshed.'), (e) => setMsg(problem(e)))}
                >
                  <RefreshCw size={15} aria-hidden="true" />
                  <span>Refresh</span>
                </button>
                {activeParts.length > 0 && (
                  <button type="button" className="secondary" onClick={openBulkStockPanel}>
                    <Boxes size={15} aria-hidden="true" />
                    <span>{showBulkStock ? 'Close bulk setup' : 'Bulk stock setup'}</span>
                  </button>
                )}
                <button
                  type="button"
                  className="secondary"
                  onClick={() => {
                    setShowStarter((v) => !v);
                    setShowAddPart(false);
                    setShowBulkStock(false);
                  }}
                >
                  <Sparkles size={15} aria-hidden="true" />
                  <span>Import starter catalogue</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowAddPart((v) => !v);
                    setShowStarter(false);
                    setShowBulkStock(false);
                  }}
                >
                  <Plus size={15} aria-hidden="true" />
                  <span>{showAddPart ? 'Close form' : 'Add part'}</span>
                </button>
              </div>
            </div>

            <div className="bb-kpi-grid" style={{ marginBottom: 16 }}>
              <div className="bb-kpi-card">
                <small>Tracked parts</small>
                <strong>{activeParts.length}</strong>
              </div>
              <div className="bb-kpi-card">
                <small>In-stock items</small>
                <strong>{inStockCount}</strong>
              </div>
              <div className="bb-kpi-card">
                <small>Low-stock items</small>
                <strong>{lowCount}</strong>
              </div>
              <div className="bb-kpi-card">
                <small>Out-of-stock items</small>
                <strong>{outOfStockCount}</strong>
              </div>
            </div>

            {showBulkStock && (
              <div
                style={{
                  padding: 16,
                  borderRadius: 10,
                  background: 'var(--os-elevated)',
                  border: '1px solid var(--os-accent)',
                  marginBottom: 16,
                }}
              >
                <div className="pipeline-title">
                  <div>
                    <h3>Bulk opening stock setup</h3>
                    <p style={{ margin: 0 }}>
                      Review and edit opening quantities for your spare parts. Existing non-zero quantities are preserved unless you edit them.
                    </p>
                  </div>
                  <button type="button" className="secondary" onClick={applySuggestedBulkQuantities}>
                    <Sparkles size={14} aria-hidden="true" />
                    <span>Use suggested quantities</span>
                  </button>
                </div>

                <div className="bb-table-wrap" style={{ maxHeight: 360, overflowY: 'auto', marginBottom: 12 }}>
                  <table className="bb-table">
                    <thead>
                      <tr>
                        <th>Spare part</th>
                        <th>Unit</th>
                        <th>Current qty</th>
                        <th>Suggested</th>
                        <th>Opening / target qty</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeParts.map((p) => {
                        const suggested = STARTER_PARTS.find(
                          (s) => s.name.toLowerCase() === p.name.trim().toLowerCase(),
                        )?.suggestedStockQty;
                        return (
                          <tr key={p.id}>
                            <td>
                              <strong>{p.name}</strong>
                            </td>
                            <td>{p.unit}</td>
                            <td>{p.quantity}</td>
                            <td>{suggested ?? '—'}</td>
                            <td>
                              <input
                                type="number"
                                min="0"
                                max="1000000"
                                step="0.001"
                                aria-label={`Opening quantity for ${p.name}`}
                                value={bulkQuantities[p.id] ?? String(p.quantity)}
                                onChange={(e) =>
                                  setBulkQuantities((prev) => ({ ...prev, [p.id]: e.target.value }))
                                }
                                style={{ width: 104, marginTop: 0 }}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="tools" style={{ justifyContent: 'flex-end' }}>
                  <button type="button" className="secondary" onClick={() => setShowBulkStock(false)} disabled={busy}>
                    Cancel
                  </button>
                  <button type="button" disabled={busy} onClick={() => void submitBulkStock()}>
                    <CheckCircle size={15} aria-hidden="true" />
                    <span>{busy ? 'Applying…' : 'Confirm & apply opening stock'}</span>
                  </button>
                </div>
              </div>
            )}

            {showStarter && (
              <div style={{ marginBottom: 16 }}>
                <StarterCatalogueModal
                  garageId={garageId}
                  existingNames={data.parts.map((p) => p.name)}
                  onClose={() => setShowStarter(false)}
                  onImported={async (res) => {
                    setShowStarter(false);
                    await load();
                    setMsg(
                      `Starter catalogue imported: ${res.createdParts} parts, ${res.createdPrices} approved prices (${res.skipped} existing skipped).`,
                    );
                  }}
                />
              </div>
            )}

            {showAddPart && (
              <div style={{ padding: 16, borderRadius: 10, background: 'var(--os-elevated)', marginBottom: 16 }}>
                <h3>Add spare part</h3>
                <p style={{ marginTop: 0 }}>
                  Use the same name and unit on the stock item and repair entry. Confirming completed work deducts its
                  stock.
                </p>
                <StockForm
                  busy={busy}
                  run={(action, body, done) =>
                    run(action, body, () => {
                      done?.();
                      setShowAddPart(false);
                    })
                  }
                />
              </div>
            )}

            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: 12,
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 14,
              }}
            >
              <label className="pipeline-search" style={{ flex: '1 1 260px', margin: 0 }}>
                <Search size={16} aria-hidden="true" />
                <input
                  type="search"
                  aria-label="Search stock"
                  placeholder="Search spare parts or compatibility"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </label>
              <div style={{ display: 'flex', gap: 14, alignItems: 'center', flexWrap: 'wrap' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: 0, cursor: 'pointer' }}>
                  <input type="checkbox" checked={low} onChange={(e) => setLow(e.target.checked)} style={{ width: 'auto' }} />
                  <span>Low stock only</span>
                </label>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, margin: 0, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={showArchived}
                    onChange={(e) => setShowArchived(e.target.checked)}
                    style={{ width: 'auto' }}
                  />
                  <span>Show archived</span>
                </label>
              </div>
            </div>

            {!parts.length ? (
              <div style={{ padding: '18px 0 6px' }}>
                <p style={{ margin: '0 0 12px' }}>
                  {data.parts.length === 0
                    ? 'No spare parts tracked yet. Import the two-wheeler starter catalogue or add your first part.'
                    : 'No matching stock items.'}
                </p>
                {data.parts.length === 0 && (
                  <div className="tools">
                    <button type="button" onClick={() => setShowStarter(true)}>
                      <Sparkles size={15} aria-hidden="true" />
                      <span>Import starter catalogue</span>
                    </button>
                    <button type="button" className="secondary" onClick={() => setShowAddPart(true)}>
                      <Plus size={15} aria-hidden="true" />
                      <span>Add spare part</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="bb-table-wrap">
                <table className="bb-table">
                  <thead>
                    <tr>
                      <th>Part name</th>
                      <th>Quantity</th>
                      <th>Unit</th>
                      <th>Selling price</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parts.map((p) => {
                      const isArchived = p.active === false;
                      const qty = Number(p.quantity);
                      const isOut = !isArchived && qty === 0;
                      const isLow = !isArchived && qty > 0 && qty <= Number(p.reorder_level);
                      const statusLabel = isArchived
                        ? 'Archived'
                        : isOut
                          ? 'Out of stock'
                          : isLow
                            ? 'Low stock'
                            : 'In stock';
                      const statusClass = isArchived
                        ? 'bb-badge bb-badge-neutral'
                        : isOut
                          ? 'bb-badge bb-badge-red'
                          : isLow
                            ? 'bb-badge bb-badge-amber'
                            : 'bb-badge bb-badge-green';
                      return (
                        <tr key={p.id}>
                          <td>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                              <Package size={15} aria-hidden="true" />
                              <strong>{p.name}</strong>
                            </span>
                            {p.compatibility_note && (
                              <small style={{ display: 'block', marginTop: 2 }}>{p.compatibility_note}</small>
                            )}
                          </td>
                          <td>{p.quantity}</td>
                          <td>{p.unit}</td>
                          <td>{money(p.selling_paise)}</td>
                          <td>
                            <span className={statusClass}>{statusLabel}</span>
                          </td>
                          <td>
                            <div className="tools">
                              <button
                                type="button"
                                className={p.id === partId ? '' : 'secondary'}
                                onClick={() => setPartId(p.id === partId ? '' : p.id)}
                              >
                                {p.id === partId ? 'Selected' : 'Restock / Edit'}
                              </button>
                              <button
                                type="button"
                                className="secondary"
                                disabled={busy}
                                onClick={() => run('archive_part', () => ({ id: p.id, active: isArchived }))}
                              >
                                {isArchived ? <RotateCcw size={14} aria-hidden="true" /> : <Archive size={14} aria-hidden="true" />}
                                <span>{isArchived ? 'Restore' : 'Archive'}</span>
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {selected && (
            <section className="panel" key={selected.id}>
              <div className="pipeline-title">
                <h2>{selected.name}</h2>
                <button type="button" className="secondary" onClick={() => setPartId('')}>
                  Show all movements
                </button>
              </div>
              <p>
                On hand {selected.quantity} {selected.unit} · Purchase {money(selected.purchase_paise)} · Sell{' '}
                {money(selected.selling_paise)}
              </p>

              <form
                className="formgrid"
                onSubmit={(e) => {
                  e.preventDefault();
                  const form = e.currentTarget;
                  const f = new FormData(form);
                  run(
                    'stock',
                    () => ({
                      id: selected.id,
                      delta: Number(field(f, 'qty')) * (f.get('direction') === 'in' ? 1 : -1),
                      reason: field(f, 'reason'),
                    }),
                    () => form.reset(),
                  );
                }}
              >
                <label>
                  Movement
                  <select name="direction">
                    <option value="in">Stock addition or upward adjustment</option>
                    <option value="out">Workshop use or downward adjustment</option>
                  </select>
                </label>
                <label>
                  Quantity in {selected.unit}
                  <input required name="qty" type="number" min=".001" max="1000000" step=".001" />
                </label>
                <label>
                  Reason
                  <input
                    required
                    name="reason"
                    maxLength={250}
                    placeholder="Delivery, supplier return, damaged stock…"
                  />
                </label>
                <div style={{ alignSelf: 'end' }}>
                  <button disabled={busy}>Record movement</button>
                </div>
              </form>

              <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px solid var(--os-line)' }}>
                <h3>Edit prices &amp; threshold</h3>
                <StockForm part={selected} busy={busy} run={run} />
              </div>
            </section>
          )}

          <section className="panel">
            <h2>Stock movement history</h2>
            {!moves.length ? (
              <p>No stock movements recorded.</p>
            ) : (
              <div className="bb-table-wrap">
                <table className="bb-table">
                  <thead>
                    <tr>
                      <th>Part</th>
                      <th>Change</th>
                      <th>Reason</th>
                      <th>Balance</th>
                      <th>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {moves.slice(0, limit).map((m) => (
                      <tr key={m.id}>
                        <td>
                          <strong>{data.parts.find((p) => p.id === m.part_id)?.name}</strong>
                        </td>
                        <td>
                          <span className={m.delta > 0 ? 'bb-badge bb-badge-green' : 'bb-badge bb-badge-amber'}>
                            {m.delta > 0 ? '+' : ''}
                            {m.delta}
                          </span>
                        </td>
                        <td>{m.reason}</td>
                        <td>{m.balance}</td>
                        <td>{displayDate(m.created_at)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {moves.length > limit && (
              <button type="button" className="secondary" style={{ marginTop: 12 }} onClick={() => setLimit(limit + 20)}>
                Show older movements
              </button>
            )}
          </section>
        </>
      )}

      {(!mode || mode === 'settings') && (
        <section className="panel">
          <div className="pipeline-title">
            <div>
              <h2>Garage profile &amp; billing settings</h2>
              <p style={{ margin: 0 }}>
                Business details appear on future invoices, PDF receipts, and mechanic invitation emails.
              </p>
            </div>
          </div>
          <form
            className="formgrid"
            onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              run(
                'billing',
                () => ({
                  garageName: field(f, 'garageName'),
                  businessCategory: field(f, 'businessCategory'),
                  addressLine1: field(f, 'addressLine1'),
                  addressLine2: field(f, 'addressLine2'),
                  city: field(f, 'city'),
                  state: field(f, 'state'),
                  pinCode: field(f, 'pinCode'),
                  country: field(f, 'country'),
                  phone: field(f, 'phone'),
                  email: field(f, 'email'),
                  gstin: field(f, 'gstin'),
                  taxBps: paise(field(f, 'tax')),
                  invoicePrefix: field(f, 'invoicePrefix'),
                  invoiceNotes: field(f, 'invoiceNotes'),
                }),
                () => {
                  if (onReloadGarage) void onReloadGarage();
                },
              );
            }}
          >
            <label>
              Garage name
              <input
                required
                name="garageName"
                maxLength={100}
                defaultValue={garageName || ''}
                placeholder="Jaadu"
              />
            </label>
            <label>
              Business category
              <select
                name="businessCategory"
                defaultValue={data.billing.business_category || 'Two-wheeler workshop'}
              >
                <option value="Two-wheeler workshop">Two-wheeler workshop</option>
                <option value="Motorcycle & scooter service">Motorcycle &amp; scooter service</option>
                <option value="EV two-wheeler service">EV two-wheeler service</option>
                <option value="Multi-brand two-wheeler garage">Multi-brand two-wheeler garage</option>
              </select>
            </label>
            <label>
              Address line 1
              <input
                name="addressLine1"
                maxLength={120}
                defaultValue={data.billing.address_line1 || ''}
                placeholder="Street / shop number"
              />
            </label>
            <label>
              Address line 2
              <input
                name="addressLine2"
                maxLength={120}
                defaultValue={data.billing.address_line2 || ''}
                placeholder="Landmark / locality"
              />
            </label>
            <label>
              City
              <input name="city" maxLength={80} defaultValue={data.billing.city || ''} placeholder="Mysuru" />
            </label>
            <label>
              State
              <input name="state" maxLength={80} defaultValue={data.billing.state || ''} placeholder="Karnataka" />
            </label>
            <label>
              PIN code
              <input
                name="pinCode"
                maxLength={6}
                inputMode="numeric"
                defaultValue={data.billing.pin_code || ''}
                placeholder="570001"
              />
            </label>
            <label>
              Country
              <input name="country" maxLength={80} defaultValue={data.billing.country || 'India'} placeholder="India" />
            </label>
            <label>
              Business contact number
              <input
                name="phone"
                type="tel"
                maxLength={14}
                defaultValue={data.billing.phone || ''}
                placeholder="10-digit mobile number"
              />
            </label>
            <label>
              Business email
              <input
                name="email"
                type="email"
                maxLength={254}
                defaultValue={data.billing.email || ''}
                placeholder="contact@garage.in"
              />
            </label>
            <label>
              GSTIN (optional)
              <input
                name="gstin"
                maxLength={15}
                defaultValue={data.billing.gstin || ''}
                placeholder="15-character GSTIN"
              />
            </label>
            <label>
              Tax rate (%)
              <input
                required
                name="tax"
                type="number"
                min="0"
                max="100"
                step=".01"
                defaultValue={data.billing.tax_bps / 100}
              />
            </label>
            <label>
              Invoice prefix
              <input
                name="invoicePrefix"
                maxLength={12}
                defaultValue={data.billing.invoice_prefix || 'BB-'}
              />
            </label>
            <label>
              Invoice footer note (optional)
              <input
                name="invoiceNotes"
                maxLength={240}
                defaultValue={data.billing.invoice_notes || ''}
                placeholder="Thank you for servicing with us"
              />
            </label>
            <div style={{ gridColumn: '1 / -1' }}>
              <button disabled={busy}>Save garage profile &amp; billing settings</button>
            </div>
          </form>
          <p style={{ marginBottom: 0 }}>
            Tax applies to the discounted subtotal of future invoices. Issued invoice snapshots are never altered.
          </p>
        </section>
      )}

      {(!mode || mode === 'invoices') && (
        <section className="panel">
          <div className="pipeline-title">
            <div>
              <h2>Invoices &amp; payments</h2>
              <p style={{ margin: 0 }}>Outstanding across active invoices: {money(outstanding)}</p>
            </div>
            <button
              type="button"
              className="secondary"
              disabled={busy}
              onClick={() => void load().then(() => setMsg('Balances refreshed.'), (e) => setMsg(problem(e)))}
            >
              <RefreshCw size={15} aria-hidden="true" />
              Refresh
            </button>
          </div>

          {!invoice || !balance ? (
            <p>Issue an invoice from a completed job card to record a payment.</p>
          ) : (
            <div style={{ display: 'grid', gap: 16 }}>
              <label>
                Select invoice
                <select value={invoice.id} onChange={(e) => setInvoiceId(e.target.value)}>
                  {activeInvoices.map((i) => (
                    <option key={i.id} value={i.id}>
                      BB-{i.number} · {i.snapshot.customer} · {money(i.total_paise)}
                    </option>
                  ))}
                </select>
              </label>

              <div className="bb-kpi-grid" style={{ marginBottom: 0 }}>
                <div className="bb-kpi-card">
                  <small>Invoice total</small>
                  <strong>{money(invoice.total_paise)}</strong>
                </div>
                <div className="bb-kpi-card">
                  <small>Received</small>
                  <strong>{money(balance.received)}</strong>
                </div>
                <div className="bb-kpi-card">
                  <small>Outstanding</small>
                  <strong>{money(balance.outstanding)}</strong>
                </div>
                <div className="bb-kpi-card">
                  <small>Pending records</small>
                  <strong>{money(balance.pending)}</strong>
                </div>
              </div>

              {balance.available > 0 && (
                <form
                  key={invoice.id + ':' + balance.available}
                  className="formgrid"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    run('payment', () => ({
                      invoiceId: invoice.id,
                      amount: paise(field(f, 'amount')),
                      method: field(f, 'method'),
                      status: field(f, 'status'),
                      reference: field(f, 'reference'),
                    }));
                  }}
                >
                  <label>
                    Payment amount (₹)
                    <input
                      name="amount"
                      required
                      type="number"
                      min=".01"
                      step=".01"
                      max={balance.available / 100}
                      defaultValue={balance.available / 100}
                    />
                  </label>
                  <label>
                    Method
                    <select name="method">
                      {['Cash', 'UPI', 'Card', 'Bank transfer', 'Other'].map((m) => (
                        <option key={m}>{m}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Status
                    <select name="status">
                      <option value="pending">Pending</option>
                      <option value="completed">Received</option>
                    </select>
                  </label>
                  <label>
                    Reference (optional)
                    <input name="reference" maxLength={120} />
                  </label>
                  <div>
                    <button disabled={busy}>
                      <Receipt size={15} aria-hidden="true" />
                      Record payment
                    </button>
                  </div>
                </form>
              )}

              {payments.length > 0 && (
                <div className="bb-table-wrap">
                  <table className="bb-table">
                    <thead>
                      <tr>
                        <th>Amount</th>
                        <th>Method</th>
                        <th>Status</th>
                        <th>Reference</th>
                        <th>Date</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {payments.map((p) => (
                        <tr key={p.id}>
                          <td>
                            <strong>{money(p.amount_paise)}</strong>
                          </td>
                          <td>{p.method}</td>
                          <td>
                            <span className={p.status === 'completed' ? 'bb-badge bb-badge-green' : 'bb-badge bb-badge-amber'}>
                              {p.status}
                            </span>
                          </td>
                          <td>{p.reference || '—'}</td>
                          <td>{displayDate(p.created_at)}</td>
                          <td>
                            {p.status === 'pending' ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => run('settle', () => ({ invoiceId: invoice.id, id: p.id }))}
                              >
                                Mark received
                              </button>
                            ) : (
                              '—'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
