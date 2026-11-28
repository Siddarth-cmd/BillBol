'use client';
import GarageShell,{type GarageSection} from './GarageShell';
import AuthShell from './AuthShell';
import JobPipeline,{Activity} from './JobPipeline';
import { useEffect, useRef, useState } from 'react';
import { ArrowLeft } from 'lucide-react';
import Voice from './Voice';
import TranscriptField from './TranscriptField';
import { LoginForm, Onboard, TeamSettings, Assignment } from './Account';
import Directory from './Directory';
import Finance,{InvoiceTerms,InvoiceBreakdown} from './Finance';
import ShareRepair from './ShareRepair';
import {downloadInvoicePdf} from '../lib/invoice-pdf';
import {Insights} from './Insights';
import { GarageRequestError, cloudClient, cloudAction, cloudConfigured, cloudExtract, cloudGarage, cloudLogout, cloudSignedIn, type CloudEntry, type CloudJob, type CloudPrice, type GarageData } from '../lib/cloud';
import { amount, billable, displayDate, hear, line, money, newJob, prompt, total, type Entry, type Job, type Price } from '../lib/engine';

type Submit = (action:string,data:Record<string,unknown>)=>Promise<boolean>;
const text=(value:FormDataEntryValue|null)=>typeof value==='string'?value.trim():'';
const errorText=(e:unknown)=>e instanceof Error?e.message:'Unable to reach the garage.';
const field=(name:string,label:string,options:{required?:boolean;type?:string;defaultValue?:string;maxLength?:number}={})=><label key={name}>{label}<input name={name} required={options.required??true} maxLength={options.maxLength??80} type={options.type??'text'} defaultValue={options.defaultValue}/></label>;
function asEntry(row:CloudEntry):Entry{return {id:row.id,name:row.name,category:row.category,quantity:Number(row.quantity),unit:row.unit,paise:row.unit_paise,source:row.price_source??'Missing',by:row.price_by??'',at:row.price_at??'',approval:row.approval,completed:row.completed,origin:'text'};}
function asPrice(row:CloudPrice):Price{return {...row,unitPaise:row.unit_paise};}

export default function Cloud(){
  const [data,setData]=useState<GarageData|null>(null),[signed,setSigned]=useState(false),[ready,setReady]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState(''),[selected,select]=useState('');
  const [section,setSection]=useState<GarageSection>('overview');
  const intakeStart=useRef<number|null>(null);
  const lock=useRef(false),pending=useRef<{signature:string;key:ReturnType<typeof crypto.randomUUID>}|null>(null);
  useEffect(()=>{let active=true;async function start(){try{
    if(cloudConfigured()&&await cloudSignedIn()){if(active)setSigned(true);const result=await cloudGarage();if(active)setData(result);}
  }catch(e){if(active)setMessage(errorText(e));}finally{if(active)setReady(true);}}void start();return()=>{active=false;};},[]);
  useEffect(()=>{
    if(!cloudConfigured())return;
    let previousUser:string|undefined;
    const {data:{subscription}}=cloudClient().auth.onAuthStateChange((event,session)=>{
      const nextUser=session?.user.id;
      if(event==='SIGNED_OUT'){
        setData(null);setSigned(false);select('');pending.current=null;
      }else if(previousUser&&nextUser&&previousUser!==nextUser){
        location.reload();
      }
      previousUser=nextUser;
    });
    return ()=>subscription.unsubscribe();
  },[]);
  async function load(id?:string){const result=await cloudGarage(id);setData(result);return result;}
  const garage=data?.garages.find(g=>g.id===data.garageId);
  const activeGarage=garage?.id;
  useEffect(()=>{
    if(!activeGarage||!signed)return;
    let current=true,reading=false;
    async function refresh(){
      if(!current||reading||lock.current||document.visibilityState==='hidden')return;
      reading=true;
      try{const fresh=await cloudGarage(activeGarage);if(current&&!lock.current)setData(old=>old!==null&&old.garageId===activeGarage&&old.jobs.every(j=>(fresh.jobs.find(n=>n.id===j.id)?.version??Infinity)>=j.version)?fresh:old)}
      catch(e){
        if(current){
          setMessage(errorText(e));
          if(e instanceof GarageRequestError&&(e.status===401||e.status===403)){
            setData(null);select('');if(e.status===401)setSigned(false);
          }
        }
      }finally{reading=false}
    }
    const client=cloudClient();
    const channel=client.channel('workshop-'+activeGarage).on('postgres_changes',{event:'UPDATE',schema:'public',table:'jobs',filter:'garage_id=eq.'+activeGarage},refresh).subscribe();
    const timer=setInterval(refresh,30000);
    window.addEventListener('focus',refresh);
    return ()=>{current=false;clearInterval(timer);window.removeEventListener('focus',refresh);void client.removeChannel(channel)};
  },[activeGarage,signed]);
  async function guarded(fn:()=>Promise<void>){if(lock.current)return false;lock.current=true;setBusy(true);setMessage('');try{await fn();return true;}catch(e){setMessage(errorText(e));return false;}finally{lock.current=false;setBusy(false);}}
  const submit:Submit=(action,payload)=>guarded(async()=>{
    if(!garage)throw Error('Select an authorised garage.');
    const signature=JSON.stringify([garage.id,action,payload]);
    if(pending.current?.signature!==signature)pending.current={signature,key:crypto.randomUUID()};
    const result=await cloudAction(garage.id,action,payload,pending.current.key);
    await load(garage.id);pending.current=null;
    if(action==='create_job'&&result.id)select(result.id);
    setMessage('Saved to your garage.');
  });
  const job=data?.jobs.find(j=>j.id===selected);
  function navigate(next:GarageSection){select('');setSection(next)}
  const signOut=()=>void guarded(async()=>{await cloudLogout();setSigned(false);setData(null);navigate('overview');pending.current=null});
  const notice=message&&<p className="notice" role="status">{message}</p>;
  if(!signed||!ready||!cloudConfigured())return <AuthShell>{notice}{!ready?<p role="status">Checking session…</p>:<LoginForm onLogin={async()=>{setSigned(true);await load()}}/>}</AuthShell>;
  if(!data||!garage)return <AuthShell>{notice}{!data?<button onClick={()=>void guarded(()=>load().then(()=>{}))}>Retry garage connection</button>:<Onboard onComplete={async id=>{await load(id)}}/>}<button className="secondary" onClick={signOut}>Sign out</button></AuthShell>;
  const owner=garage.role==='owner';
  return <GarageShell garage={garage.name} role={garage.role} section={section} onNavigate={navigate} onSignOut={signOut} onRefresh={()=>void guarded(async()=>{await load(garage.id)})} busy={busy}>
   {notice}{data&&data.garages.length>1&&<label>Garage<select value={garage?.id} disabled={busy} onChange={e=>{const id=e.target.value;void guarded(async()=>{await load(id);select('');});}}>{data.garages.map(g=><option key={g.id} value={g.id}>{g.name}</option>)}</select></label>}
   {job?<><button className="secondary" onClick={()=>select('')}><ArrowLeft size={16}/> Back to jobs</button><CloudCard key={garage.id+job.id+job.version} job={job} data={data} submit={submit} disabled={busy} owner={owner}/></>:<>
   {location.pathname==='/invite'&&<Onboard onComplete={async id=>{await load(id)}}/>}
   {(section==='overview'||section==='jobs')&&<>{garage.role==='owner'&&<details className="panel" onToggle={e=>{intakeStart.current=e.currentTarget.open?performance.now():null}}><summary>Start Repair</summary><form className="formgrid" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget);const fields=Object.fromEntries(f);void submit('create_job',{...fields,intakeMs:intakeStart.current===null?undefined:Math.min(86400000,Math.round(performance.now()-intakeStart.current)),phone:text(f.get('phone')).replace(/^\+91[ -]?/,'').replace(/[ -]/g,''),odometer:f.get('odometer')?Number(f.get('odometer')):undefined});}}>
    {field('customerName','Customer name')}{field('phone','Indian mobile number',{type:'tel'})}{field('registration','Registration number')}<label>Vehicle category<select name="category"><option>Motorcycle</option><option>Scooter</option><option>Electric two-wheeler</option></select></label>
    {field('manufacturer','Manufacturer',{required:false})}{field('model','Vehicle model')}<Assignment garageId={garage.id}/>{field('odometer','Odometer in km',{type:'number',required:false})}<label>Customer complaint or notes<textarea name="complaint" rows={2} maxLength={500}/></label><button disabled={busy}>Open job card</button></form></details>}
<JobPipeline data={data} open={select} owner={owner}/></>}
   {section==='overview'&&owner&&<><Finance mode="summary" garageId={garage.id} owner invoices={data.invoices} jobs={data.jobs}/><Insights data={data} open={select}/><Activity data={data}/></>}
   {section==='mechanics'&&owner&&<TeamSettings garageId={garage.id} reload={async()=>{await load(garage.id)}}/>}
   {section==='customers'&&owner&&<Directory data={data} open={select} refresh={()=>load(garage.id)}/>}
   {section==='approvals'&&owner&&<JobPipeline data={data} open={select} owner approvals/>}
   {section==='insights'&&owner&&<Insights data={data} open={select}/>}
   {section==='price-list'&&<><details className="panel" open><summary>Garage Memory</summary>{data.prices.map(p=><p key={p.id}>{p.name} · {money(p.unit_paise)} · {p.active?'Active':'Inactive'} {garage.role==='owner'&&<button disabled={busy} className="secondary" onClick={()=>void submit('price',{id:p.id,name:p.name,category:p.category,unitPaise:p.unit_paise,active:!p.active,aliases:p.aliases})}>{p.active?'Deactivate':'Activate'}</button>}</p>)}
    {garage.role==='owner'&&<form className="formgrid" onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),name=text(f.get('name')),existing=data.prices.find(p=>p.name.toLowerCase()===name.toLowerCase());void submit('price',{id:existing?.id,name,active:true,category:f.get('category'),aliases:text(f.get('aliases')).split(',').map(x=>x.trim()).filter(Boolean),unitPaise:amount(text(f.get('price')))});}}>{field('name','Item name (use the same name to update)')}{field('price','Approved unit price (₹)')}{field('aliases','Aliases, comma separated',{required:false})}<label>Category<select name="category"><option>Part</option><option>Service</option><option>Labour</option></select></label><button disabled={busy}>Save approved price</button></form>}</details></>}
   {owner&&['inventory','invoices','settings'].includes(section)&&<Finance mode={section as 'inventory'|'invoices'|'settings'} garageId={garage.id} owner invoices={data.invoices} jobs={data.jobs}/>}
   {section==='settings'&&<label>Preferred speech language<select defaultValue={localStorage.getItem('billbol.speech.language')||'hi-IN'} onChange={e=>localStorage.setItem('billbol.speech.language',e.target.value)}><option value="hi-IN">हिन्दी / Hinglish</option><option value="en-IN">Indian English</option></select></label>}
   </>}
  </GarageShell>;
}

function CloudCard({job,data,owner,disabled,submit}:{job:CloudJob;data:GarageData;owner:boolean;disabled:boolean;submit:Submit}){
  const vehicle=data.vehicles.find(v=>v.id===job.vehicle_id)!,customer=data.customers.find(c=>c.id===job.customer_id)!;
  const rows=data.entries.filter(e=>e.job_id===job.id), prices=data.prices.map(asPrice);
  const [draft,setDraft]=useState<Job>(()=>({...newJob({customer:customer.name,phone:customer.phone,registration:vehicle.registration,category:vehicle.category,manufacturer:vehicle.manufacturer,model:vehicle.model,mechanic:job.mechanic,complaint:'',odometer:''}),entries:rows.map(asEntry)}));
  const extractLock=useRef(false);
  const [input,setInput]=useState(''),[notice,setNotice]=useState(''),[ai,setAI]=useState(false),[processing,process]=useState(false);
  const draftKey=['billbol.unsynced',data.userId,data.garageId,job.id,job.version].join('.');
  const [restored,restore]=useState(false),[lang,language]=useState(()=>localStorage.getItem('billbol.speech.language')||'hi-IN');
  const evidence=useRef({origin:'text',transcript:'',recordingMs:0});
  useEffect(()=>{try{const raw=sessionStorage.getItem(draftKey);if(raw){const saved=JSON.parse(raw);if(saved.expires>Date.now()){setInput(saved.input);setDraft(v=>({...v,draft:saved.draft}));evidence.current=saved.evidence}else sessionStorage.removeItem(draftKey)}}catch{}restore(true)},[draftKey]);
  useEffect(()=>{if(!restored)return;try{if(!draft.draft&&!input)sessionStorage.removeItem(draftKey);else sessionStorage.setItem(draftKey,JSON.stringify({input,draft:draft.draft,evidence:evidence.current,expires:Date.now()+12*3600000}))}catch{}},[draftKey,input,draft,restored]);
  const base={jobId:job.id,version:job.version};
  const invoice=data.invoices.find(i=>i.job_id===job.id&&!i.voided_at);
  async function parse(inputText:string,voice=false){
    if(!inputText.trim()||extractLock.current||processing||disabled)return;
    const clearReviewed=()=>{if(!voice)setInput(current=>current===inputText?'':current)};
    setNotice('');const next=structuredClone(draft);
    if(!draft.draft){evidence.current.transcript='';evidence.current.origin=voice?'voice':'text';if(!voice)evidence.current.recordingMs=0}
    if(voice)evidence.current.origin='voice';
    evidence.current.transcript=(evidence.current.transcript+' '+inputText.trim()).trim().slice(-4000);
    if(/^(confirm|save|haan|yes|हाँ)( kar do)?[.!?]?$/i.test(inputText.trim())){setNotice('Use Confirm and save below to write your reviewed changes.');return;}
    if(ai&&!next.draft){
      extractLock.current=true;process(true);
      try{
        const proposal=await cloudExtract(data.garageId!,inputText,rows.slice(0,20).map(e=>e.name));
        if(proposal.uncertain){setNotice(proposal.clarification||'Please clarify the repair.');return;}
        if(['ADD_ITEM','REQUEST_APPROVAL','RECOMMEND_ITEM'].includes(proposal.intent)&&proposal.items.length){
          const items=[...next.entries];for(const p of proposal.items){
            if(items.some(e=>e.name.toLowerCase()===p.name.toLowerCase()))throw Error('Repair already exists. Use garage parsing to correct its price.');
            const list=prices.find(x=>x.active&&x.name.toLowerCase()===p.name.toLowerCase()&&x.category===p.category);
            const explicit=p.explicitPriceWords?amount(p.explicitPriceWords):null;
            const paise=p.explicitPriceWords?explicit:(list?.unitPaise??null);
            items.push({id:crypto.randomUUID(),name:p.name,category:p.category,quantity:p.quantity,unit:p.unit,approval:p.approval,completed:p.completed,paise,source:explicit!==null?'Mechanic input':paise!==null?'Garage price list':'Missing',origin:voice?'voice':'text',by:job.mechanic,at:new Date().toISOString()});
          }
          next.draft={items};setDraft(next);clearReviewed();return;
        }
      }catch(e){setNotice(errorText(e)+' Garage parsing is available.');return;}finally{extractLock.current=false;process(false);}
    }
    hear(next,inputText,prices,voice?'voice':'text');setDraft(next);if(JSON.stringify(next.draft)!==JSON.stringify(draft.draft))clearReviewed();
  }
  async function save(){
    const proposal=draft.draft;if(!proposal||proposal.choice)return;
    const adds=proposal.items.filter(i=>!rows.some(r=>r.id===i.id)),removed=rows.filter(r=>!proposal.items.some(i=>i.id===r.id)),edited=proposal.items.filter(i=>{const old=rows.find(r=>r.id===i.id);return old&&(i.quantity!==Number(old.quantity)||i.paise!==old.unit_paise||i.completed!==old.completed);});
    if((adds.length?1:0)+removed.length+edited.length!==1){setNotice('Confirm one edit at a time, or submit one group of new repairs.');return;}
    if(adds.length)await submit('save_entries',{...base,capture:evidence.current,entries:adds.map(e=>({name:e.name,category:e.category,quantity:e.quantity,unit:e.unit,unitPaise:e.paise,source:e.paise===null?null:/garage.*price list/i.test(e.source)?'price_list':'mechanic',priceId:/garage.*price list/i.test(e.source)?prices.find(p=>p.name.toLowerCase()===e.name.toLowerCase()&&p.active)?.id:undefined,approval:e.approval,completed:e.completed}))});
    if(removed.length)await submit('remove_entry',{...base,capture:evidence.current,entryId:removed[0].id});
    if(edited.length){const e=edited[0],old=rows.find(r=>r.id===e.id)!;await submit('edit_entry',{...base,capture:evidence.current,entryId:e.id,unitPaise:e.paise!==old.unit_paise?e.paise:undefined,completed:e.completed,quantity:e.quantity});}
  }
  const canSave=draft.draft&&!draft.draft.choice&&!draft.draft.items.some(e=>e.completed&&e.paise===null);
  const receipt=invoice&&['BILLBOL — SERVICE RECEIPT',invoice.snapshot.garage,'BB-'+invoice.number,invoice.snapshot.customer,invoice.snapshot.vehicle+' · '+invoice.snapshot.registration,displayDate(invoice.created_at),'',...invoice.snapshot.items.map(e=>e.name+' ('+e.quantity+' '+e.unit+') — '+money(e.line_paise)),'','Total '+money(invoice.total_paise),'Thank you for visiting!'].join('\n');
  return <><h2>{vehicle.model} · {vehicle.registration}</h2><p>{customer.name} · {job.mechanic} · {job.status}</p>
    {job.status==='active'&&<section className="panel"><h2>Bolke batao, kaam automatically add ho jayega.</h2>{data.geminiConfigured&&<label><input type="checkbox" checked={ai} disabled={processing} onChange={e=>setAI(e.target.checked)}/> Use Gemini · sends repair text and up to 20 item names to Google</label>}
    <label>Speech language<select value={lang} onChange={e=>language(e.target.value)}><option value="hi-IN">हिन्दी / Hinglish</option><option value="en-IN">Indian English</option></select></label><Voice lang={lang} threshold={0.65} onAttempt={(seconds,failed)=>{if(!failed)evidence.current.recordingMs=Math.min(600000,(draft.draft?evidence.current.recordingMs:0)+Math.round(seconds*1000))}} onTranscript={t=>void parse(t,true)} disabled={disabled||processing}/>
    <TranscriptField value={input} change={setInput} submit={()=>void parse(input)} busy={processing||disabled} label={draft.draft?"Reply or correct the proposed work":"Repair update or clarification"} action="Review update"/>
    {(input||draft.draft)&&<small>Unsynced draft · this browser tab</small>}<p role="status">{prompt(draft)}</p>{draft.draft?.choice?.map(id=><button key={id} onClick={()=>{const next=structuredClone(draft),entry=next.draft!.items.find(e=>e.id===id);if(entry){const cmd=next.draft!.command||'';next.draft={items:next.draft!.items};hear(next,entry.name+' '+cmd,prices,'text');setDraft(next);}}}>{draft.draft!.items.find(e=>e.id===id)?.name}</button>)}
    {draft.draft&&<><ul>{draft.draft.items.map(e=><li key={e.id}>{e.name} · {e.quantity} {e.unit} · {e.paise===null?'Price missing':money(e.paise)+' per '+e.unit} · {e.source} · {e.approval==='none'?(e.completed?'completed':'incomplete'):e.approval}</li>)}</ul><button disabled={!canSave||disabled} onClick={()=>void save()}>Confirm and save</button> <button className="secondary" onClick={()=>setDraft({...draft,draft:null,message:'Update cancelled.'})}>Cancel update</button></>}
    </section>}
    {notice&&<p role="status">{notice}</p>}{owner&&<ShareRepair garageId={data.garageId!} jobId={job.id}/>}
    <section className="panel"><h2>Owner review · {money(total(rows.map(asEntry)))}</h2>{!rows.length&&<p>No confirmed entries.</p>}
    {rows.map(row=><div key={row.id}><p><b>{row.name}</b> · {row.quantity} {row.unit} · {billable(asEntry(row))?money(line(asEntry(row))):'Excluded'}<br/><small>{row.approval==='none'?'Approval not required':row.approval} · {row.completed?'completed':'incomplete'} · {row.price_source??'Price missing'}{row.unit_paise!==null?' · '+money(row.unit_paise)+' per '+row.unit:''}{row.price_at?' · '+displayDate(row.price_at):''}</small></p>
    {job.status==='active'&&owner&&['pending','recommended'].includes(row.approval)&&<form onSubmit={event=>{event.preventDefault();const price=amount(text(new FormData(event.currentTarget).get('quote')));if(price===null){setNotice('Enter a valid quoted unit price.');return}void submit('edit_entry',{...base,entryId:row.id,unitPaise:price})}}>{field('quote','Quoted unit price (₹)',{defaultValue:row.unit_paise===null?'':String(row.unit_paise/100)})}<button disabled={disabled||Boolean(draft.draft)}>Save estimate</button></form>}
    {job.status==='active'&&!row.completed&&['approved','none'].includes(row.approval)&&<form onSubmit={e=>{e.preventDefault();const f=new FormData(e.currentTarget),value=text(f.get('price')),p=amount(value);if(p===null){setNotice('Enter a valid unit price.');return;}void submit('edit_entry',{...base,entryId:row.id,completed:true,unitPaise:p});}}>{field('price','Confirmed unit price (₹)',{defaultValue:row.unit_paise!==null?String(row.unit_paise/100):''})}<button disabled={disabled||Boolean(draft.draft)}>Mark repair completed</button></form>}</div>)}
    {job.status==='active'&&<button disabled={disabled||Boolean(draft.draft)||!rows.some(r=>r.completed)} onClick={()=>void submit('submit_review',base)}>Submit job for owner review</button>}
    {owner&&job.status==='active'&&<details><summary>Change assignment</summary><form onSubmit={e=>{e.preventDefault();void submit('reassign',{...base,assignedTo:new FormData(e.currentTarget).get('assignedTo')});}}><Assignment garageId={data.garageId!} defaultId={job.assigned_to||undefined}/><button disabled={disabled||Boolean(draft.draft)}>Save assignment</button></form></details>}
    {job.status==='review'&&<p>Submitted for owner review.</p>}{job.status==='review'&&owner&&<button className="secondary" disabled={disabled} onClick={()=>void submit('reopen',base)}>Return to active repairs</button>}
    {job.status==='review'&&owner&&<details><summary>Finalise invoice</summary><InvoiceTerms garageId={data.garageId!} jobId={job.id} subtotalPaise={total(rows.map(asEntry))}/><p>Only completed, priced work with the required customer consent will be invoiced.</p><button disabled={disabled||Boolean(draft.draft)||!rows.some(e=>billable(asEntry(e)))} onClick={()=>void submit('invoice',base)}>Confirm and issue invoice</button></details>}</section>
    {receipt&&invoice&&<section className="panel"><h2>Receipt BB-{invoice.number}</h2><InvoiceBreakdown invoice={invoice}/><button onClick={()=>void downloadInvoicePdf(invoice).catch(()=>setNotice("Unable to generate PDF. Use Print receipt."))}>Download PDF</button><pre style={{whiteSpace:'pre-wrap'}}>{receipt}</pre><button onClick={()=>void navigator.clipboard.writeText(receipt).then(()=>setNotice('Receipt copied.'),()=>setNotice('Select and copy the receipt text.'))}>Copy WhatsApp Bill</button> <a href={'https://wa.me/91'+invoice.snapshot.phone+'?text='+encodeURIComponent(receipt)} target="_blank" rel="noreferrer">Open WhatsApp draft</a> <button onClick={()=>window.print()}>Print receipt</button>
    {owner&&<details><summary>Cancel this invoice</summary><form onSubmit={e=>{e.preventDefault();void submit('void_invoice',{...base,note:text(new FormData(e.currentTarget).get('note'))});}}>{field('note','Reason for cancellation')}<button disabled={disabled}>Confirm cancellation and reopen job</button></form></details>}</section>}
  </>;
}

