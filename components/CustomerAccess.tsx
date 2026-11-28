'use client';
import { useEffect,useState } from 'react';
import { displayDate,money } from '../lib/engine';
import { downloadInvoicePdf,type PrintableInvoice } from '../lib/invoice-pdf';

type Item={id:string;name:string;category:string;quantity:number;unit:string;unit_paise:number|null;total:number|null;offered:boolean;approval:string;completed:boolean;reason:string|null};
type Invoice={number:number;date:string;total:number;garage:string;customer:string;vehicle:string;registration:string;garage_contact?:string;subtotal_paise?:number;discount_paise?:number;tax_bps?:number;tax_paise?:number;items:{name:string;quantity:number;unit:string;price:number;total:number}[]};
type Detail={garage:string;customer:string;registration:string;vehicle:string;opened:string;status:string;expires:string;entries:Item[];invoice:Invoice|null;history:{opened:string;status:string;repairs:string|null;total:number|null}[]};
async function request(token:string,entry?:string,decision?:string):Promise<Detail>{
 const response=await fetch('/api/customer/access',{method:'POST',cache:'no-store',referrerPolicy:'no-referrer',headers:{'Content-Type':'application/json'},body:JSON.stringify(entry?{action:'decide',token,entry,decision}:{action:'read',token})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Unable to load the repair record.');return data;
}
function invoiceModel(i:Invoice):PrintableInvoice{
 return {number:i.number,created_at:i.date,total_paise:i.total,snapshot:{...i,items:i.items.map(e=>({...e,unit_paise:e.price,line_paise:e.total}))}};
}
export default function CustomerAccess(){
 const [key,setKey]=useState(''),[detail,setDetail]=useState<Detail|null>(null),[busy,setBusy]=useState(true),[msg,setMsg]=useState(''),[choice,choose]=useState<{id:string,decision:string}|null>(null);
 useEffect(()=>{const token=new URLSearchParams(location.hash.slice(1)).get('key')??'';let current=true;
  if(!/^[A-Za-z0-9_-]{43}$/.test(token)){setBusy(false);setMsg('Open the private link shared by your garage.');return;}
  setKey(token);void request(token).then(d=>{if(current)setDetail(d)}).catch(e=>{if(current)setMsg(e.message)}).finally(()=>{if(current)setBusy(false)});return()=>{current=false};
 },[]);
 async function refresh(id?:string,decision?:string){setBusy(true);setMsg('');try{setDetail(await request(key,id,decision));choose(null);if(id)setMsg('Your decision has been recorded.');}catch(e){setMsg(e instanceof Error?e.message:'Could not save the decision.');}finally{setBusy(false);}}
 const i=detail?.invoice;
 return <main className="customer-record"><style>{'.customer-record{max-width:760px;margin:auto;padding:24px 16px 64px}.customer-record h1{font-size:clamp(32px,7vw,58px);letter-spacing:-.05em}.customer-record .panel{margin:16px 0}.customer-record .estimate{display:flex;flex-wrap:wrap;gap:18px}.customer-record .receipt-line{display:flex;align-items:start;justify-content:space-between;gap:12px;border-bottom:1px solid #d8dbcc;padding:8px 0}@media print{body *{visibility:hidden}.customer-record .customer-invoice,.customer-record .customer-invoice *{visibility:visible}.customer-record .customer-invoice{position:absolute;inset:0 auto auto 0;width:100%;border:0}.customer-invoice button{display:none}}'}</style>
 <small>BillBol · Customer repair record</small><h1>{detail?.vehicle||'Your repair record'}</h1>
 {detail&&<><p>{detail.registration} · {detail.customer} · {detail.garage}</p><p>Opened {displayDate(detail.opened)} IST · {detail.status}</p><button disabled={busy} className="secondary" onClick={()=>refresh()}>Refresh progress</button></>}
 {busy&&<p role="status">Loading repair record…</p>}{msg&&<p role="status">{msg}</p>}
 {detail&&<><section className="panel"><h2>Repair progress</h2>{detail.entries.length===0&&<p>Your garage has opened the job. Repairs will appear here as they are recorded.</p>}{detail.entries.map(e=><article key={e.id}><h3>{e.name}</h3><p>{e.quantity} {e.unit} · {e.approval==='approved'?'Customer approved':e.approval==='rejected'?'Customer rejected':e.approval==='pending'?'Awaiting your approval':e.approval==='recommended'?'Recommended repair':'Recorded repair'} · {e.completed?'Completed':'Work pending'}</p>
 {e.reason&&<p>Reason for work · {e.reason}</p>}
 <div className="estimate"><span>{e.category==='Part'?'Parts':e.category==='Labour'?'Labour':'Service'} · {e.total==null?'Price pending':money(e.total)}</span><strong>Line total · {e.total==null?'Price pending':money(e.total)}</strong></div>
 {e.offered&&<div className="tools">{choice?.id===e.id?<><p>Confirm that you {choice.decision==='approved'?'approve':'reject'} {e.name}{e.total==null?'':' at '+money(e.total)}?</p><button disabled={busy} onClick={()=>refresh(e.id,choice.decision)}>Confirm decision</button><button className="secondary" onClick={()=>choose(null)}>Cancel</button></>:<><button disabled={busy||e.total===null} onClick={()=>choose({id:e.id,decision:'approved'})}>Approve repair</button><button className="secondary" disabled={busy} onClick={()=>choose({id:e.id,decision:'rejected'})}>Reject repair</button></>}</div>}
 </article>)}</section>
 {i&&<section className="panel customer-invoice"><small>{i.garage}</small><h2>Invoice #{i.number}</h2>{i.garage_contact&&<p>{i.garage_contact}</p>}<p>{displayDate(i.date)} IST · {i.customer} · {i.registration}</p>{i.items.map((e,n)=><div key={n} className="receipt-line"><span>{e.name} · {e.quantity} {e.unit} × {money(e.price)}</span><strong>{money(e.total)}</strong></div>)}<p>Subtotal · {money(i.subtotal_paise??i.total)}</p>{!!i.discount_paise&&<p>Discount · {money(i.discount_paise)}</p>}{!!i.tax_paise&&<p>Tax ({(i.tax_bps??0)/100}%) · {money(i.tax_paise)}</p>}<h3>Total · {money(i.total)}</h3><div className="tools"><button onClick={()=>downloadInvoicePdf(invoiceModel(i)).catch(()=>setMsg('PDF unavailable. Use Print or save.'))}>Download invoice PDF</button><button className="secondary" onClick={()=>window.print()}>Print or save</button></div></section>}
 <section className="panel"><h2>Previous visits</h2>{detail.history.length===0?<p>No previous visits recorded for you and this vehicle at this garage.</p>:detail.history.map((h,n)=><p key={n}>{displayDate(h.opened)} · {h.repairs||h.status}{h.total!==null?' · '+money(h.total):''}</p>)}</section><p>Private access expires {displayDate(detail.expires)} IST.</p></>}
 </main>;
}
