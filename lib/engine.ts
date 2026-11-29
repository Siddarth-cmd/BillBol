export type Category = 'Part'|'Labour'|'Service';
export type Approval = 'none'|'pending'|'recommended'|'approved'|'rejected';
export type Origin = 'voice'|'text'|'simulation';
export type Price = {id:string,name:string,category:Category,aliases:string[],unitPaise:number,active:boolean,unit?:string,sparePartId?:string|null,compatibilityNote?:string,updatedAt?:string};
export type Entry = {id:string,name:string,category:Category,quantity:number,unit:string,paise:number|null,source:string,by:string,at:string,completed:boolean,approval:Approval,origin:Origin};
export type Vehicle = {customer:string,phone:string,registration:string,category:string,manufacturer:string,model:string,mechanic:string,complaint:string,odometer:string};
export type Event = {at:string,text:string,kind:string};
export type Draft = {items:Entry[],choice?:string[],command?:string};
export type Invoice = {id:string,at:string,items:Entry[],total:number,vehicle:Vehicle,garage:string};
export type Job = Vehicle & {id:string,created:string,version:number,entries:Entry[],draft:Draft|null,events:Event[],undo:Entry[][],invoice:Invoice|null,voided:Invoice[],message:string,scenario?:number,step:number,stats:{attempts:number,failed:number,seconds:number,corrections:number},lastKey?:string};
export const uid=()=>crypto.randomUUID();
const now=()=>new Date().toISOString();
export const money=(n:number)=>new Intl.NumberFormat('en-IN',{style:'currency',currency:'INR',minimumFractionDigits:n%100?2:0,maximumFractionDigits:2}).format(n/100);
export const displayDate=(v:string)=>new Intl.DateTimeFormat('en-IN',{timeZone:'Asia/Kolkata',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}).format(new Date(v));
const words:Record<string,number>={zero:0,ek:1,one:1,do:2,two:2,teen:3,three:3,chaar:4,char:4,four:4,paanch:5,panch:5,five:5,six:6,chhe:6,seven:7,saat:7,eight:8,aath:8,nine:9,nau:9,ten:10,das:10,eleven:11,gyarah:11,twelve:12,barah:12,thirteen:13,fourteen:14,fifteen:15,pandrah:15,sixteen:16,seventeen:17,eighteen:18,nineteen:19,twenty:20,bees:20,twentyfive:25,pachis:25,pachees:25,thirty:30,tees:30,thirtyfive:35,paintis:35,forty:40,chaalis:40,fortyfive:45,pentalis:45,fifty:50,pachaas:50,pachas:50,sixty:60,saath:60,seventy:70,sattar:70,pichattar:75,eighty:80,assi:80,ninety:90,nabbe:90,dedh:1.5,dhai:2.5};
const hindi:Record<string,string>={'एक':'ek','दो':'do','तीन':'teen','चार':'chaar','पांच':'paanch','पाँच':'paanch','दस':'das','बीस':'bees','पच्चीस':'pachees','तीस':'tees','चालीस':'chaalis','पचास':'pachaas','साठ':'saath','सत्तर':'sattar','अस्सी':'assi','नब्बे':'nabbe','डेढ़':'dedh','ढाई':'dhai','सौ':'sau','साढ़े':'saadhe','हजार':'hazaar','हज़ार':'hazaar','लेबर':'labour','ब्रेक पैड':'brake pads','इंजन ऑयल':'engine oil','एयर फिल्टर':'air filter','क्लच केबल':'clutch cable','स्पार्क प्लग':'spark plug','पंक्चर':'puncture','सर्विस':'service','एक्टिवा':'activa','चेंज':'change','रिप्लेस':'replace','लीटर':'litre','नहीं':'nahi','किया':'kiya','और':'aur','रुपये':'rupaye','चेन':'chain','टाइट':'tight'};
export function normalize(t:string){for(const [a,b] of Object.entries(hindi))t=t.replaceAll(a,b);return t.toLowerCase().replace(/[०-९]/g,c=>String(c.charCodeAt(0)-2406)).replace(/\s+/g,' ').trim()}
export function amount(text:string):number|null{
 const s=normalize(text).replace(/(?:rupees?|rupaye|rs\.?|inr|₹|only|karo|and|\bhai\b)/g,' ').trim();
 if(/^\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?$|^\d+(?:\.\d{1,2})?$/.test(s)){const [r,p='']=s.replaceAll(',','').split('.');const n=Number(r)*100+Number(p.padEnd(2,'0'));return n<=1e9?n:null}
 let chunk=0,total=0;const tokens=s.split(/[\s-]+/);if(!s||s.includes('-'))return null;
 for(const w of tokens){if(w in words)chunk+=words[w];else if(w==='saadhe')chunk+=0.5;else if(['sau','hundred'].includes(w))chunk=(chunk||1)*100;else if(['hazaar','hazar','thousand'].includes(w)){total+=(chunk||1)*1000;chunk=0}else return null}
 const n=(total+chunk)*100;return Number.isSafeInteger(n)&&n<=1e9?n:null
}
const catalog:[string,Category,string[]][]=[
 ['Brake pads','Part',['brake pads','brake pad']],['Engine oil','Part',['engine oil','mobil oil']],['Labour','Labour',['labour','labor','mazdoori']],['Chain sprocket','Part',['chain sprocket','sprocket']],['Chain adjustment','Service',['chain adjustment','chain tight']],['Air filter','Part',['air filter']],['Clutch cable','Part',['clutch cable']],['Spark plug','Part',['spark plug']],['Puncture repair','Service',['puncture repair','puncture']],['General service','Service',['general service']]
];
export const validQty=(q:number)=>Number.isFinite(q)&&q>0&&q<=1000&&Math.abs(q*1000-Math.round(q*1000))<1e-7;
export const billable=(e:Entry)=>e.completed&&['approved','none'].includes(e.approval)&&e.paise!==null;
export const line=(e:Entry)=>{if(!validQty(e.quantity)||e.paise===null||!Number.isSafeInteger(e.paise)||e.paise<0||e.paise>1e9)throw Error('Invalid line amount');return Math.floor((Math.round(e.quantity*1000)*e.paise+500)/1000)};
export const total=(es:Entry[])=>es.filter(billable).reduce((sum,e)=>sum+line(e),0);
export function newJob(v:Vehicle):Job{return {...v,id:uid(),created:now(),version:0,entries:[],draft:null,undo:[],events:[],invoice:null,voided:[],message:'Ready for your repair update.',step:0,stats:{attempts:0,failed:0,seconds:0,corrections:0}}}
export function record(j:Job,text:string,kind='assistant'){j.events.push({at:now(),text,kind});if(kind==='assistant')j.message=text}
export function setPrice(e:Entry,p:number,source:string,by:string){if(!Number.isSafeInteger(p)||p<0||p>1e9)throw Error('Enter a valid price');Object.assign(e,{paise:p,source,by,at:now()})}
const missing=(es:Entry[])=>es.find(e=>e.completed&&['none','approved'].includes(e.approval)&&e.paise===null);
export function prompt(j:Job){const d=j.draft;if(!d)return j.message;if(d.choice)return 'Which entry? Choose the repair to change.';const e=missing(d.items);return e?e.name+' ka unit price kitna hai?':d.items.map(x=>x.name+' '+(billable(x)?money(line(x)):'excluded')).join(', ')+'. Total '+money(total(d.items))+'. Save kar doon?'}
export function commit(j:Job){if(j.invoice||!j.draft||j.draft.choice||missing(j.draft.items))return;const before=j.entries;j.undo.push(structuredClone(before));j.entries=j.draft.items;j.draft=null;for(const e of j.entries){const old=before.find(x=>x.id===e.id);if(old?.paise!==e.paise||old?.quantity!==e.quantity)record(j,e.name+' • '+(old?.paise!=null?money(old.paise)+' → ':'')+(e.paise===null?'price pending':money(e.paise))+' • '+e.source+' • '+e.by,'audit')}record(j,'Saved to '+j.registration+'. Billable total '+money(total(j.entries))+'.')}
export function undo(j:Job){if(j.invoice)return;const old=j.undo.pop();if(old){j.entries=old;j.draft=null;record(j,'Last confirmed change undone.')}else record(j,'No confirmed change to undo.')}
export function hear(j:Job,raw:string,prices:Price[],origin:Origin='text',confidence?:number,threshold=.65){
 if(j.invoice)return;let s=normalize(raw).replace(/[.!?]+$/,'');if(!s||s.length>2000)return;
 if(confidence!==undefined&&confidence>0&&confidence<threshold){record(j,'Awaaz saaf nahi aayi, phir se bolo.');return}
 record(j,raw,origin);if(/^(cancel|radd|discard)/.test(s)){j.draft=null;record(j,'Pending changes cancelled.');return}
 if(/^(confirm|save|haan|yes|हाँ)( kar do)?$/.test(s)){commit(j);return}
 if(/^undo/.test(s)){undo(j);return}
 if(/^repeat/.test(s)){record(j,prompt(j));return}
 if(/total|kaam ho gaya|owner review/.test(s)){record(j,'Billable '+money(total(j.entries))+'. '+(j.draft?'Confirm or cancel your pending update. ':'')+j.entries.filter(e=>!billable(e)).length+' excluded or incomplete repairs. Open owner review for billing.');return}
 if(/price list/.test(s)){record(j,prices.filter(p=>p.active).map(p=>p.name+' '+money(p.unitPaise)).join(', ')||'No active garage prices.');return}
 const items=structuredClone(j.draft?.items??j.entries);
 const correction=/\bnahi\b|\binstead\b|\bcorrect\b|\bremove\b|\bdelete\b|\bhatao\b|\bquantity\b|\bmark completed\b/.test(s);
 if(j.draft?.choice&&!correction){const target=items.find(e=>j.draft?.choice?.includes(e.id)&&(e.id===s||e.name.toLowerCase()===s));if(!target){record(j,prompt(j));return}const cmd=j.draft.command!;j.draft={items};return change(j,items,target,cmd,origin)}
 if(correction){const named=items.filter(e=>s.includes(e.name.toLowerCase()));const old=amount(s.split('nahi')[0]);const matches=named.length?named:old!==null?items.filter(e=>e.paise===old):items;
 if(!matches.length){record(j,'No matching entry to change.');return}if(matches.length>1){j.draft={items,choice:matches.map(e=>e.id),command:s};record(j,prompt(j));return}return change(j,items,matches[0],s,origin)}
 const need=missing(items);if(j.draft&&need){const p=amount(s);if(p===null){record(j,'Enter one unit price for '+need.name+'.');return}setPrice(need,p,'Mechanic input',j.mechanic);j.draft={items};record(j,prompt(j));return}
 if(j.draft){record(j,'Confirm or cancel the pending update first.');return}
 const activePrices=prices.filter(p=>p.active);
 const choices:{name:string,category:Category,aliases:string[]}[]=activePrices.map(p=>({name:p.name,category:p.category,aliases:[p.name.toLowerCase(),...p.aliases.map(normalize)].filter(Boolean)}));
 const approvedAliases=new Set(choices.flatMap(c=>c.aliases));
 for(const [name,category,aliases] of catalog){
  const existing=choices.find(c=>c.name.toLowerCase()===name.toLowerCase());
  const filtered=aliases.filter(a=>!approvedAliases.has(a));
  if(existing){existing.aliases.push(...filtered)}
  else if(filtered.length){choices.push({name,category,aliases:filtered})}
 }
 // Bind the spoken labour amount to this service once, without adding a second labour charge.
 const chainLabour=s.match(/\bchain (?:adjustment|tight) ka ([^,.]{1,50}?) (?:labour|labor)(?: add karo)?(?=[,.]|$)/);
 if(chainLabour&&amount(chainLabour[1])!==null){
   choices.unshift({name:'Chain adjustment labour',category:'Labour',aliases:['chainservicecharge']});
   s=s.replace(chainLabour[0],'chainservicecharge '+chainLabour[1]);
 }
 const matches:{pos:number,len:number,item:typeof choices[number]}[]=[];
 for(const c of choices){for(const alias of [...new Set(c.aliases)].sort((a,b)=>b.length-a.length)){if(!alias)continue;const pos=s.indexOf(alias);if(pos>=0){matches.push({pos,len:alias.length,item:c});break}}}
 matches.sort((a,b)=>a.pos-b.pos);if(!matches.length){record(j,'Repair unclear. Name the part or add its alias in Garage Memory.');return}
 if(matches.some((m,i)=>i>0&&m.pos<matches[i-1].pos+matches[i-1].len)){record(j,'Multiple garage aliases match. Please clarify the repair name.');return}
 for(const [i,m] of matches.entries()){
 let phrase=s.slice(m.pos+m.len,matches[i+1]?.pos??s.length).replace(/[,.]\s*$/,'').trim();const unitMatch=phrase.match(/(\d+(?:\.\d+)?|ek|do|teen|one|two|three)\s*(litres?|liters?|litre|ltrs?|ltr|pcs|pieces?|units?|sets?|pairs?)/);
 const quantity=unitMatch?(Number(unitMatch[1])||words[unitMatch[1]]):1;if(!validQty(quantity)){record(j,'Quantity must be positive.');return}if(unitMatch)phrase=phrase.replace(unitMatch[0],' ');
 const pending=/pooch|puch|approval|permission/.test(phrase);const recommended=/recommend|suggest|salah/.test(phrase);
 const e:Entry={id:uid(),name:m.item.name,category:m.item.category,quantity,unit:unitMatch?(/lit|ltr/.test(unitMatch[2])?'litre':/set/.test(unitMatch[2])?'set':/pair/.test(unitMatch[2])?'pair':'piece'):'unit',paise:null,source:'Missing',by:j.mechanic,at:now(),completed:!pending&&!recommended,approval:pending?'pending':recommended?'recommended':'none',origin};
 const numeric=phrase.replace(/\b(replace[d]?|kiya|kiye|ki|ka|ke|ko|se|pe|par|mein|me|wala|wali|hua|hue|hui|lage|laga|lagaye|lagayi|liya|liye|diya|diye|bana|bane|kar|karna|change[d]?|daala|dala|hai|hain|customer|lagaya|repair|aur|add|tight|done|completed|price|rate|cost|worth|total|bill|charge[d]?|each|for|of|in|at|per|unit|poochna)\b/g,' ').replace(/^[\s,.:]+|[\s,.:]+$/g,'').trim();
 const p=amount(numeric);const list=prices.find(x=>x.active&&x.name.toLowerCase()===e.name.toLowerCase());
 if(numeric&&p===null&&/[\d-]|\bsau\b/.test(numeric)){record(j,'Amount unclear for '+e.name+'. Give a unit quantity and one price.');return}
 if(p!==null)setPrice(e,p,'Mechanic input',j.mechanic);else if(list)setPrice(e,list.unitPaise,'Garage-approved price list','Garage owner');
 if(items.some(x=>x.name.toLowerCase()===e.name.toLowerCase())){record(j,e.name+' already exists. Correct its price or quantity.');return}items.push(e)
 }
 j.draft={items};record(j,prompt(j))
}
function change(j:Job,items:Entry[],e:Entry,s:string,origin:Origin){
 if(/remove|delete|hatao/.test(s))items.splice(items.indexOf(e),1);
 else if(s.includes('mark completed')){if(!['none','approved'].includes(e.approval)){record(j,'Record customer approval first.');return}e.completed=true}
 else if(s.includes('quantity')){const n=amount(s.split('quantity').pop()!.trim());if(n===null||!validQty(n/100)){record(j,'Enter a valid quantity.');return}e.quantity=n/100}
 else {const tail=s.split(/nahi|instead|correct/).pop()!.replace(e.name.toLowerCase(),'').replace(/^[ ,:]+/,'').trim();const p=amount(tail);if(p===null){record(j,'Specify the corrected price.');return}setPrice(e,p,'Mechanic correction',j.mechanic)}
 if(origin==='voice')j.stats.corrections++;j.draft={items};record(j,prompt(j))
}
export function finalize(j:Job,garage:string){if(j.invoice)return j.invoice;if(j.draft||missing(j.entries)||!j.entries.some(billable))throw Error('Confirm pending changes and price all completed work first.');const {customer,phone,registration,category,manufacturer,model,mechanic,odometer,complaint}=j;j.invoice={id:'BB-'+uid().slice(0,12).toUpperCase(),at:now(),items:structuredClone(j.entries.filter(billable)),total:total(j.entries),vehicle:{customer,phone,registration,category,manufacturer,model,mechanic,odometer,complaint},garage};record(j,'Issued invoice '+j.invoice.id,'audit');return j.invoice}
export function receipt(i:Invoice){return ['BILLBOL — SERVICE RECEIPT',i.garage,i.id+' • '+displayDate(i.at),i.vehicle.customer,i.vehicle.model+' • '+i.vehicle.registration,'',...i.items.map(e=>e.name+' ('+e.quantity+' '+e.unit+') — '+money(line(e))),'','Total: '+money(i.total),'Thank you for visiting!'].join('\n')}

