"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { money, displayDate } from "../lib/engine";
import type { CloudInvoice, CloudJob } from "../lib/cloud";
import { readFinance, readTerms, writeFinance, paise, paymentBalance, type FinanceData, type InvoiceAmounts, type Part } from "../lib/finance";

const field = (f: FormData, key: string) => String(f.get(key) ?? "").trim();
const problem = (e: unknown) => e instanceof Error ? e.message : "Unable to reach your garage.";
type Props = { mode?: "summary"|"inventory"|"invoices"|"settings"; garageId: string; owner: boolean; invoices: CloudInvoice[]; jobs?: CloudJob[] };
type Run = (action: string, body: () => Record<string, unknown>, done?: () => void) => void;

export function InvoiceBreakdown({ invoice }: { invoice: CloudInvoice }) {
  const snapshot = invoice.snapshot as InvoiceAmounts;
  return <div className="billbol-invoice-amounts">
    {snapshot.garage_contact && <p>{snapshot.garage_contact}</p>}
    <p>Subtotal {money(snapshot.subtotal_paise ?? invoice.total_paise)}<br/>
      Discount {money(snapshot.discount_paise ?? 0)}<br/>Tax ({(snapshot.tax_bps ?? 0) / 100}%) {money(snapshot.tax_paise ?? 0)}<br/>
      <strong>Grand total {money(invoice.total_paise)}</strong></p>
  </div>;
}

export function InvoiceTerms({ garageId, jobId, subtotalPaise }: { garageId: string; jobId: string; subtotalPaise?: number }) {
  const [terms, setTerms] = useState<{ discount: number; taxBps: number } | null>(null);
  const [busy, setBusy] = useState(false), [msg, setMsg] = useState(""), lock = useRef(false);
  useEffect(() => {
    let live = true;
    readTerms(garageId, jobId).then(t => { if (live) setTerms(t); }, e => { if (live) setMsg(problem(e)); });
    return () => { live = false; };
  }, [garageId, jobId]);
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current) return;
    const form = new FormData(event.currentTarget);
    lock.current = true; setBusy(true); setMsg("");
    try {
      const discount = paise(field(form, "amount"));
      if (subtotalPaise !== undefined && discount > subtotalPaise) throw Error("Discount exceeds the confirmed subtotal.");
      await writeFinance(garageId, "discount", { jobId, discount });
      setTerms(await readTerms(garageId, jobId)); setMsg("Invoice discount saved.");
    } catch (e) { setMsg(problem(e)); } finally { setBusy(false); lock.current = false; }
  }
  const base = subtotalPaise !== undefined && terms ? subtotalPaise - terms.discount : undefined;
  const tax = base !== undefined && base >= 0 && terms ? Number((BigInt(base) * BigInt(terms.taxBps) + 5000n) / 10000n) : undefined;
  return <div className="panel"><h3>Invoice terms</h3>
    {terms ? <><p>Saved discount {money(terms.discount)} · Garage tax {terms.taxBps / 100}%</p>
      {base !== undefined && tax !== undefined && <strong>Payable {money(base + tax)}</strong>}
      <form key={jobId + terms.discount} onSubmit={save}><label>Invoice discount (₹)
        <input name="amount" type="number" min="0" step="0.01" required defaultValue={terms.discount / 100}/></label>
        <button disabled={busy}>Save invoice discount</button></form></> : !msg && <p>Loading invoice terms…</p>}
    <p role="status">{msg}</p>
  </div>;
}

function StockForm({ part, busy, run }: { part?: Part; busy: boolean; run: Run }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget, f = new FormData(form);
    run("part", () => ({ ...(part ? { id: part.id } : { name: field(f, "name"), unit: field(f, "unit") }),
      purchase: paise(field(f, "purchase")), selling: paise(field(f, "selling")), reorder: field(f, "reorder") }), () => { if (!part) form.reset(); });
  }
  return <form className="formgrid" onSubmit={submit}>
    {!part && <><label>Repair item name<input required name="name" maxLength={80} placeholder="Engine oil"/></label>
      <label>Stock and repair unit<input required name="unit" maxLength={24} defaultValue="unit" list="stock-units"/></label>
      <datalist id="stock-units"><option value="unit"/><option value="piece"/><option value="litre"/><option value="set"/></datalist></>}
    <label>Purchase price (₹ per unit)<input required name="purchase" type="number" min="0" max="1000000" step=".01" defaultValue={part && part.purchase_paise / 100}/></label>
    <label>Selling price (₹ per unit)<input required name="selling" type="number" min="0" max="1000000" step=".01" defaultValue={part && part.selling_paise / 100}/></label>
    <label>Low stock threshold<input required name="reorder" type="number" min="0" max="1000000" step=".001" defaultValue={part?.reorder_level ?? 0}/></label>
    <button disabled={busy}>{part ? "Save stock settings" : "Create stock item"}</button>
  </form>;
}

export default function Finance(props: Props) {

  return props.owner ? <OwnerFinance key={props.garageId} {...props}/> : null;
}
function OwnerFinance({ garageId, invoices, mode }: Props) {
  const [data, setData] = useState<FinanceData | null>(null), [busy, setBusy] = useState(false), [msg, setMsg] = useState("");
  const lock = useRef(false);
  const [search, setSearch] = useState(""), [low, setLow] = useState(false), [partId, setPartId] = useState(""), [limit, setLimit] = useState(20);
  const [invoiceId, setInvoiceId] = useState("");
  const load = useCallback(async () => { setData(await readFinance(garageId)); }, [garageId]);
  useEffect(() => { let live = true; readFinance(garageId).then(rows => { if (live) setData(rows); }, e => { if (live) setMsg(problem(e)); }); return () => { live = false; }; }, [garageId]);
  const run: Run = async (action, body, done) => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setMsg("");
    try { await writeFinance(garageId, action, body()); done?.(); setMsg("Saved to your garage."); }
    catch (e) { setMsg(problem(e)); setBusy(false); lock.current = false; return; }
    try { await load(); } catch { setData(null); setMsg("Change saved. Refresh to load the updated balances."); }
    finally { setBusy(false); lock.current = false; }
  };
  if (!data) return <section className="panel"><h2>Inventory and payments</h2><p role="status">{msg || "Loading stock and payment records…"}</p>
    {msg && <button onClick={() => void load().catch(e => setMsg(problem(e)))}>Retry</button>}</section>;
  const parts = data.parts.filter(p => p.name.toLowerCase().includes(search.toLowerCase()) && (!low || Number(p.quantity) <= Number(p.reorder_level)));
  const selected = data.parts.find(p => p.id === partId);
  const activeInvoices = invoices.filter(i => !i.voided_at);
  const invoice = activeInvoices.find(i => i.id === invoiceId) ?? activeInvoices[0];
  const payments = data.payments.filter(p => p.invoice_id === invoice?.id);
  const balance = invoice && paymentBalance(Number(invoice.total_paise), payments);
  const moves = data.moves.filter(m => !selected || m.part_id === selected.id);
  const outstanding = activeInvoices.reduce((n,i)=>n + paymentBalance(Number(i.total_paise), data.payments.filter(p=>p.invoice_id===i.id)).outstanding, 0);
  const lowCount = data.parts.filter(p=>Number(p.quantity)<=Number(p.reorder_level)).length;
  return <section className="panel"><h2>Inventory and payments</h2>
    <p>{lowCount} low-stock items · Outstanding payments {money(outstanding)}</p>
    <button className="secondary" disabled={busy} onClick={()=>void load().then(()=>setMsg("Balances refreshed."),e=>setMsg(problem(e)))}>Refresh balances</button>
    <p role="status">{msg}</p>
    {(!mode||mode==="inventory")&&<details open={mode==="inventory"}><summary>Spare parts and stock movements</summary>
      <p>Use the same name and unit on the stock item and repair entry. Confirming completed work deducts its stock. Updating the quantity records the difference.</p>
      <details><summary>Add a spare part</summary><StockForm busy={busy} run={run}/></details>
      <label>Search stock<input value={search} onChange={e=>setSearch(e.target.value)}/></label>
      <label><input type="checkbox" checked={low} onChange={e=>setLow(e.target.checked)}/> Low stock only</label>
      {!parts.length && <p>No matching stock items.</p>}
      <div className="tools">{parts.map(p=><button type="button" className="secondary" aria-pressed={p.id===partId} key={p.id} onClick={()=>setPartId(p.id)}>
        {p.name} · {p.quantity} {p.unit}{Number(p.quantity)<=Number(p.reorder_level) ? " · Low stock" : ""}</button>)}</div>
      {selected && <article key={selected.id}><h3>{selected.name}</h3>
        <p>On hand {selected.quantity} {selected.unit} · Purchase {money(selected.purchase_paise)} · Sell {money(selected.selling_paise)}</p>
        <form className="formgrid" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,f=new FormData(form);
          run("stock",()=>({id:selected.id,delta:Number(field(f,"qty"))*(f.get("direction")==="in"?1:-1),reason:field(f,"reason")}),()=>form.reset());}}>
          <label>Movement<select name="direction"><option value="in">Stock addition or upward adjustment</option><option value="out">Workshop use or downward adjustment</option></select></label>
          <label>Quantity in {selected.unit}<input required name="qty" type="number" min=".001" max="1000000" step=".001"/></label>
          <label>Reason<input required name="reason" maxLength={250} placeholder="Delivery, supplier return, damaged stock…"/></label>
          <button disabled={busy}>Record stock movement</button>
        </form><details><summary>Edit prices and threshold</summary><StockForm part={selected} busy={busy} run={run}/></details>
        <button className="secondary" onClick={()=>setPartId("")}>Show all movements</button>
      </article>}
      <h3>Inventory history</h3>{!moves.length&&<p>No stock movements recorded.</p>}
      {moves.slice(0,limit).map(m=><p key={m.id}><strong>{data.parts.find(p=>p.id===m.part_id)?.name} · {m.delta>0?"+":""}{m.delta}</strong><br/>
        {m.reason} · Balance {m.balance} · {displayDate(m.created_at)}</p>)}
      {moves.length>limit&&<button className="secondary" onClick={()=>setLimit(limit+20)}>Show older movements</button>}
    </details>
    }{(!mode||mode==="settings")&&<details open={mode==="settings"}><summary>Billing preferences</summary>
      <form className="formgrid" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);
        run("billing",()=>({contact:field(f,"contact"),taxBps:paise(field(f,"tax"))}));}}>
        <label>Garage address and contact for receipts<textarea name="contact" maxLength={240} defaultValue={data.billing.contact}/></label>
        <label>Tax rate (%)<input required name="tax" type="number" min="0" max="100" step=".01" defaultValue={data.billing.tax_bps/100}/></label>
        <button disabled={busy}>Save billing preferences</button>
      </form><p>Tax applies to the discounted subtotal of future invoices.</p>
    </details>
    }{(!mode||mode==="invoices")&&<details open={mode==="invoices"}><summary>Payments</summary>
      {!invoice||!balance?<p>Issue an invoice to record a payment.</p>:<>
      <label>Invoice<select value={invoice.id} onChange={e=>setInvoiceId(e.target.value)}>{activeInvoices.map(i=><option key={i.id} value={i.id}>BB-{i.number} · {i.snapshot.customer} · {money(i.total_paise)}</option>)}</select></label>
      <p>Received {money(balance.received)} · Awaiting payment {money(balance.outstanding)} · Pending records {money(balance.pending)}</p>
      {balance.available>0&&<form key={invoice.id+":"+balance.available} className="formgrid" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);
        run("payment",()=>({invoiceId:invoice.id,amount:paise(field(f,"amount")),method:field(f,"method"),status:field(f,"status"),reference:field(f,"reference")}));}}>
        <label>Payment amount (₹)<input name="amount" required type="number" min=".01" step=".01" max={balance.available/100} defaultValue={balance.available/100}/></label>
        <label>Method<select name="method">{["Cash","UPI","Card","Bank transfer","Other"].map(m=><option key={m}>{m}</option>)}</select></label>
        <label>Status<select name="status"><option value="pending">Pending</option><option value="completed">Received</option></select></label>
        <label>Reference (optional)<input name="reference" maxLength={120}/></label><button disabled={busy}>Record payment</button>
      </form>}
      {payments.map(p=><article key={p.id}><p>{money(p.amount_paise)} · {p.method} · {p.status} · {p.reference} · {displayDate(p.created_at)}</p>
        {p.status==="pending"&&<button disabled={busy} onClick={()=>run("settle",()=>({invoiceId:invoice.id,id:p.id}))}>Mark received</button>}
        {p.status!=="reversed"&&<details><summary>Reverse record</summary><form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);
          run("reverse",()=>({invoiceId:invoice.id,id:p.id,reason:field(f,"reason")}));}}>
          <label>Reason for reversal<input name="reason" required maxLength={250}/></label>
          <button disabled={busy}>Confirm payment record reversal</button>
        </form><p>Record a reversal after reconciling any funds outside BillBol.</p></details>}
      </article>)}</>}
    </details>}
  </section>;
}




