'use client';
import { useEffect,useState } from 'react';
import { cloudClient } from '../lib/cloud';

type Status={active?:boolean;expires?:string;delivery?:string;businessConfigured?:boolean;token?:string;phone?:string;error?:string};
export default function ShareRepair({garageId,jobId}:{garageId:string;jobId:string}){
 const [data,setData]=useState<Status>({}),[link,setLink]=useState(''),[reason,setReason]=useState(''),[optIn,setOptIn]=useState(false),[busy,setBusy]=useState(false),[msg,setMsg]=useState('');
 async function call(action:string,extra:Record<string,unknown>={}){
  const session=(await cloudClient().auth.getSession()).data.session;
  if(!session)throw Error('Sign in again to manage customer access.');
  const r=await fetch('/api/customer/share',{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+session.access_token,'Content-Type':'application/json'},body:JSON.stringify({action,garageId,jobId,...extra})});
  const val:Status=await r.json();if(!r.ok)throw Error(val.error??'Could not update this customer link.');return val;
 }
 useEffect(()=>{let current=true;setData({});setLink('');setMsg('');setReason('');setOptIn(false);
  void call('status').then(v=>{if(current)setData(v)}).catch(e=>{if(current)setMsg(e.message)});
  return ()=>{current=false};
 // Requests are scoped to this garage and job.
 // eslint-disable-next-line react-hooks/exhaustive-deps
 },[garageId,jobId]);
 async function act(action:string){
  setBusy(true);setMsg('');
  try{
   const val=await call(action,action==='create'?{reason}:action==='send'?{token:data.token,optIn}:{});
   if(action==='create'){setData({...val,active:true,delivery:'prepared'});setLink(location.origin+'/customer#key='+val.token);setOptIn(false);setMsg('Link prepared. Share it privately with this customer.');}
   else if(action==='send'){setData({...data,...val});setMsg('Business message status updated.');}
   else if(action==='status'){setData({...data,...val});if(!val.active)setLink('');}
   else {setData({});setLink('');setMsg('Customer link revoked.');}
  }catch(e){setMsg(e instanceof Error?e.message:'Action unavailable.');}finally{setBusy(false);}
 }
 const draft='Your garage repair record, repair approvals and invoice: '+link;
 return <section className="panel"><h3>Share with customer</h3><p>Private access to this job and the customer’s service history for this vehicle expires after 72 hours. Creating a new link revokes the previous link.</p>
 <label>Reason for additional repairs<textarea value={reason} maxLength={500} onChange={e=>setReason(e.target.value)} placeholder="Explain the requested work before asking for a decision."/></label>
 <div className="tools"><button disabled={busy} onClick={()=>act('create')}>{data.active?'Replace customer link':'Create customer link'}</button>{data.active&&<button className="secondary" disabled={busy} onClick={()=>act('revoke')}>Revoke access</button>}</div>
 {link&&<><div className="tools"><a className="action" href={'https://wa.me/91'+data.phone+'?text='+encodeURIComponent(draft)} target="_blank" rel="noreferrer">Open WhatsApp draft</a><button className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(link);setMsg('Private link copied.');}catch{setMsg('Select and copy the link below.');}}}>Copy private link</button></div><input aria-label="Private customer link" readOnly value={link}/></>}
 {data.expires&&data.active&&<p>Valid until {new Date(data.expires).toLocaleString('en-IN',{timeZone:'Asia/Kolkata'})} IST.</p>}
 {data.businessConfigured&&data.active&&<><p>WhatsApp Business status · {data.delivery}</p>{link&&data.delivery==='prepared'&&<><label><input type="checkbox" checked={optIn} onChange={e=>setOptIn(e.target.checked)}/> Customer has opted in to WhatsApp service updates.</label><button disabled={!optIn||busy} onClick={()=>act('send')}>Submit via WhatsApp Business</button></>}<button className="secondary" disabled={busy} onClick={()=>act('status')}>Refresh delivery status</button></>}
 {msg&&<p role="status">{msg}</p>}</section>;
}
