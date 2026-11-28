'use client';
import {useState} from 'react';
import {money} from '../lib/engine';
import type {GarageData} from '../lib/cloud';
export function Insights({data,open}:{data:GarageData,open:(id:string)=>void}){
 const [days,setDays]=useState(7),today=new Date().toLocaleDateString('en-CA',{timeZone:'Asia/Kolkata'});
 const midnight=Date.parse(today+'T00:00:00+05:30');
 const since=(n:number)=>midnight-(n-1)*86400000;
 const invoices=data.invoices.filter(i=>!i.voided_at);
 const revenue=(n:number)=>money(invoices.filter(i=>Date.parse(i.created_at)>=since(n)).reduce((sum,i)=>sum+i.total_paise,0));
 const logs=data.captures.filter(e=>Date.parse(e.created_at)>=since(days)),voice=logs.filter(e=>e.origin==='voice');
 const warnings=data.jobs.flatMap(j=>{
 const rows=data.entries.filter(e=>e.job_id===j.id);const issued=invoices.find(i=>i.job_id===j.id);
 const messages:string[]=[];if(!rows.length)messages.push('No captured repairs');
 const names=new Set<string>();
 for(const e of rows){const name=e.name.toLowerCase().trim();if(names.has(name))messages.push(e.name+' appears twice');names.add(name);
 if(e.approval==='pending')messages.push(e.name+' awaits customer consent');
 if(e.completed&&e.unit_paise===null)messages.push(e.name+' needs a price');
 if(issued&&e.completed&&['approved','none'].includes(e.approval)&&!issued.snapshot.items.some(item=>item.id===e.id))messages.push(e.name+' missing from invoice');}
 return messages.length?[{id:j.id,label:data.vehicles.find(v=>v.id===j.vehicle_id)?.registration,messages}]:[];
 });
 const timings=data.jobs.filter(j=>j.intake_ms!=null&&Date.parse(j.created_at)>=since(days));
 const metrics=[['Mean job intake time',timings.length?(timings.reduce((sum,j)=>sum+j.intake_ms!,0)/timings.length/1000).toFixed(1)+' s':'—'],['Vehicles invoiced today',new Set(invoices.filter(i=>Date.parse(i.created_at)>=midnight).map(i=>data.jobs.find(j=>j.id===i.job_id)?.vehicle_id)).size],['Active jobs',data.jobs.filter(j=>j.status!=='invoiced').length],['Completed jobs',invoices.length],['Pending approvals',data.entries.filter(e=>e.approval==='pending').length],['Today’s billed revenue',revenue(1)],['Last 7 days',revenue(7)],['Last 30 days',revenue(30)],['Voice share of saved updates',logs.length?Math.round(100*voice.length/logs.length)+'%':'—'],['Voice updates correcting an entry',voice.length?Math.round(100*voice.filter(e=>e.corrected).length/voice.length)+'%':'—'],['Average recorded speech per voice update',voice.length?(voice.reduce((a,e)=>a+e.recording_ms,0)/voice.length/1000).toFixed(1)+' s':'—']];
 return <section className="panel"><h2>Workshop insights</h2><label>Voice and productivity period<select value={days} onChange={e=>setDays(+e.target.value)}><option value={1}>Today</option><option value={7}>Last 7 days</option><option value={30}>Last 30 days</option></select></label><div className="stats">{metrics.map(([label,v])=><div key={label}><small>{label}</small><strong>{v}</strong></div>)}</div><h3>Mechanic productivity</h3>{Object.entries(data.jobs.filter(j=>invoices.some(i=>i.job_id===j.id&&Date.parse(i.created_at)>=since(days))).reduce<Record<string,number>>((acc,j)=>({...acc,[j.mechanic]:(acc[j.mechanic]||0)+1}),{})).map(([name,n])=><p key={name}>{name} · {n} invoiced jobs</p>)}<h3>Billing checks</h3>{warnings.length?warnings.map(w=><button className="jobcard" key={w.id} onClick={()=>open(w.id)}>{w.label} · {w.messages.join(' · ')}</button>):<p>No outstanding billing checks.</p>}</section>;
}

