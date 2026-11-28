'use client';
import {useState} from 'react';
import {cloudClient,type GarageData} from '../lib/cloud';
export default function Directory({data,refresh,open}:{data:GarageData,refresh:()=>Promise<unknown>,open:(id:string)=>void}){
 const [q,query]=useState(''),[msg,message]=useState(''),[busy,lock]=useState(false);
 async function edit(kind:string,id:string,e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();if(busy)return;lock(true);
  try{const {error}=await cloudClient().rpc('billbol_directory_edit',{p_garage:data.garageId,p_id:id,p_kind:kind,p_data:Object.fromEntries(new FormData(e.currentTarget))});
   if(error)throw Error('Check these details, including whether the registration or mobile number already exists.');
   await refresh();message('Directory updated.');
  }catch(e){message(e instanceof Error?e.message:'Directory unavailable.')}finally{lock(false)}
 }
 const term=q.toLowerCase().trim();
 return <details className="panel"><summary>Customers and vehicle history</summary><label>Find a customer, mobile number or registration<input value={q} onChange={e=>query(e.target.value)}/></label>
 {data.customers.map(c=>{const jobs=data.jobs.filter(j=>j.customer_id===c.id),vehicles=data.vehicles.filter(v=>jobs.some(j=>j.vehicle_id===v.id));if(!(c.name+c.phone+vehicles.map(v=>v.registration).join()).toLowerCase().includes(term))return null;
 return <details key={c.id}><summary>{c.name} · {c.phone}</summary><form onSubmit={e=>edit('customer',c.id,e)} className="formgrid"><label>Name<input required name="name" maxLength={80} defaultValue={c.name}/></label><label>Mobile<input name="phone" required pattern="[6-9][0-9]{9}" defaultValue={c.phone}/></label><button disabled={busy}>Update customer</button></form>
 {vehicles.map(v=><form className="formgrid" onSubmit={e=>edit('vehicle',v.id,e)} key={v.id}><label>Registration<input required name="registration" defaultValue={v.registration}/></label><label>Manufacturer<input name="manufacturer" defaultValue={v.manufacturer}/></label><label>Model<input required name="model" defaultValue={v.model}/></label><label>Category<select name="category" defaultValue={v.category}>{['Motorcycle','Scooter','Electric two-wheeler'].map(o=><option key={o}>{o}</option>)}</select></label><button disabled={busy}>Update vehicle</button></form>)}
 {jobs.map(j=><button key={j.id} className="secondary" onClick={()=>open(j.id)}>{new Date(j.created_at).toLocaleDateString('en-IN',{timeZone:'Asia/Kolkata'})} · {j.status}</button>)}</details>})}{!data.customers.length&&<p>Customers appear here when their first job is opened.</p>}<p role="status">{msg}</p></details>;
}

