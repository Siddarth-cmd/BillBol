import { createHmac, timingSafeEqual } from 'node:crypto';
import { publicDb } from '../server';
import { respond } from '../../garage/server';
export function GET(request:Request){
 const q=new URL(request.url).searchParams;
 if(process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN && q.get('hub.mode')==='subscribe' && q.get('hub.verify_token')===process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN)return new Response(q.get('hub.challenge'),{headers:{'Cache-Control':'no-store'}});
 return respond({error:'Verification failed.'},403);
}
export async function POST(request:Request){
 const secret=process.env.WHATSAPP_APP_SECRET;
 const signature=request.headers.get('x-hub-signature-256');
 if(!secret||!signature?.match(/^sha256=[0-9a-f]{64}$/))return respond({error:'Invalid signature.'},403);
 const reader=request.body?.getReader(); if(!reader)return respond({error:'Missing body.'},400);
 let length=0;const chunks:Uint8Array[]=[];
 for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>524288){await reader.cancel();return respond({},413);}chunks.push(value);}
 const raw=Buffer.concat(chunks);
 const expected=createHmac('sha256',secret).update(raw).digest();
 if(!timingSafeEqual(expected,Buffer.from(signature.slice(7),'hex')))return respond({},403);
 try{
  const event=JSON.parse(raw.toString());
  for(const entry of event.entry??[])for(const change of entry.changes??[]){
   if(change.value?.metadata?.phone_number_id!==process.env.WHATSAPP_PHONE_NUMBER_ID)continue;
   for(const s of change.value?.statuses??[])if(typeof s.id==='string'&&['delivered','read','failed'].includes(s.status)){
    const {error}=await publicDb(true).rpc('billbol_delivery_update',{p_link:null,p_message:s.id,p_state:s.status});if(error)return respond({},503);
   }
  }
  return respond({received:true});
 }catch{return respond({},503);}
}
