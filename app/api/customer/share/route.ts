import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { authenticate, failure, readBody, RequestFailure, respond } from '../../garage/server';
import { businessConfigured, digest, publicDb } from '../server';
import { resolveAppOrigin } from '../../../../lib/origin';
const base={garageId:z.uuid(),jobId:z.uuid()};
const schema=z.discriminatedUnion('action',[
 z.object({...base,action:z.literal('create'),reason:z.string().trim().max(500)}).strict(),
 z.object({...base,action:z.enum(['revoke','status'])}).strict(),
 z.object({...base,action:z.literal('send'),token:z.string().regex(/^[A-Za-z0-9_-]{43}$/),optIn:z.literal(true)}).strict()
]);
export async function POST(request:Request){
 try{
  const {db}=await authenticate(request);
  const input=schema.parse(await readBody(request,3000));
  const auto=businessConfigured(input.garageId);
  if(input.action==='send'&&!auto)throw new RequestFailure(503,'WhatsApp Business is not configured for this garage.');
  const token=input.action==='create'?randomBytes(32).toString('base64url'):input.action==='send'?input.token:undefined;
  const {data,error}=await db.rpc('billbol_manage_link',{p_garage:input.garageId,p_job:input.jobId,p_action:input.action==='send'?'claim_send':input.action,p_hash:token?digest(token):null,p_reason:input.action==='create'?input.reason:''});
  if(error)throw new RequestFailure(error.code==='42501'?403:409,error.code==='42501'?'Owner access required.':'Action unavailable. Explain any proposed repairs and refresh the job.');
  if(input.action!=='send')return respond({...data,token,businessConfigured:auto});
  const origin=resolveAppOrigin();
  if(!origin)throw new RequestFailure(503,'Public application origin is not configured.');
  const url=new URL('/customer',origin);url.hash='key='+token;
  let status='uncertain', message:string|null=null;
  try{
   const result=await fetch('https://graph.facebook.com/'+process.env.WHATSAPP_GRAPH_VERSION+'/'+encodeURIComponent(process.env.WHATSAPP_PHONE_NUMBER_ID!)+'/messages',{
    method:'POST',signal:AbortSignal.timeout(12000),headers:{Authorization:'Bearer '+process.env.WHATSAPP_ACCESS_TOKEN,'Content-Type':'application/json'},
    body:JSON.stringify({messaging_product:'whatsapp',to:'91'+data.phone,type:'template',template:{name:process.env.WHATSAPP_TEMPLATE_NAME,language:{code:process.env.WHATSAPP_TEMPLATE_LANGUAGE||'en_US'},components:[{type:'body',parameters:[{type:'text',text:url.href}]}]}})
   });
   const response=await result.json();
   message=result.ok&&typeof response.messages?.[0]?.id==='string'?response.messages[0].id:null;
   status=message?'submitted':result.status<500?'failed':'uncertain';
  }catch{ /* Provider acceptance can be unknown after a connection failure. */ }
  const saved=await publicDb(true).rpc('billbol_delivery_update',{p_link:data.id,p_state:status,p_message:message});
  if(saved.error)throw new RequestFailure(503,'Submission status could not be stored. Check the Business account before retrying.');
  return respond({delivery:status},status==='submitted'?200:502);
 }catch(e){return failure(e);}
}
