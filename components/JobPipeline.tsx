'use client';
import {useState} from 'react';
import {ArrowUpRight, Bike, Search} from 'lucide-react';
import {money,displayDate} from '../lib/engine';
import type {GarageData} from '../lib/cloud';
const labels={active:'Active',review:'Owner review',invoiced:'Invoiced'};
export default function JobPipeline({data,open,owner,approvals=false}:{data:GarageData;open:(id:string)=>void;owner:boolean;approvals?:boolean}){
 const [filter,setFilter]=useState('all'),[query,search]=useState('');
 const jobs=data.jobs.filter(job=>!approvals||data.entries.some(e=>e.job_id===job.id&&e.approval==='pending'));
 const visible=jobs.filter(job=>{const v=data.vehicles.find(v=>v.id===job.vehicle_id),c=data.customers.find(c=>c.id===job.customer_id);return (filter==='all'||job.status===filter)&&[v?.registration,v?.model,c?.name,job.mechanic].join(' ').toLowerCase().includes(query.toLowerCase().trim())}).sort((a,b)=>b.created_at.localeCompare(a.created_at));
 return <section className="panel pipeline"><div className="pipeline-title"><h2>{approvals?'Customer approvals':owner?'Repair pipeline':'Your assigned repairs'}</h2><span>{jobs.length} jobs</span></div><div className="tools"><label className="pipeline-search"><Search size={16}/><input type="search" aria-label="Search job cards" placeholder="Search registration, vehicle or customer" value={query} onChange={e=>search(e.target.value)}/></label><select aria-label="Filter by job status" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All stages</option>{Object.entries(labels).map(([key,name])=><option key={key} value={key}>{name} ({jobs.filter(j=>j.status===key).length})</option>)}</select></div>
 {visible.map(job=>{const v=data.vehicles.find(v=>v.id===job.vehicle_id),c=data.customers.find(c=>c.id===job.customer_id),inv=data.invoices.find(i=>i.job_id===job.id&&!i.voided_at);return <button key={job.id} className="jobcard os-job-row" onClick={()=>open(job.id)}><Bike aria-hidden="true"/><span><strong>{v?.manufacturer} {v?.model}</strong><small>{v?.registration} · {c?.name}</small></span><span><b>{labels[job.status]}</b><small>{inv?money(inv.total_paise):job.mechanic}</small></span><ArrowUpRight size={18}/></button>})}
 {!visible.length&&<p>{jobs.length?'No jobs match this search.':approvals?'No repair is waiting for a customer decision.':owner?'Open a job card to start recording repairs.':'Your assigned repair jobs will appear here.'}</p>}</section>;
}
export function Activity({data}:{data:GarageData}){return <section className="panel"><h2>Recent activity</h2>{!data.events.length&&<p>Changes to jobs will appear here.</p>}{[...data.events].sort((a,b)=>b.created_at.localeCompare(a.created_at)).slice(0,5).map(e=><p key={e.id} className="activity">{e.action.replaceAll('_',' ')} <small>{displayDate(e.created_at)}</small></p>)}</section>}
