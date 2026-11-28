import { z } from 'zod';
import { readBody, respond, failure } from '../../garage/server';
import { allowAccess, publicDb } from '../server';
const schema=z.discriminatedUnion('action',[
 z.object({action:z.literal('read'),token:z.string().regex(/^[A-Za-z0-9_-]{43}$/)}).strict(),
 z.object({action:z.literal('decide'),token:z.string().regex(/^[A-Za-z0-9_-]{43}$/),entry:z.uuid(),decision:z.enum(['approved','rejected'])}).strict()
]);
export async function POST(request:Request){
 try {
  allowAccess(request);
  const input=schema.parse(await readBody(request,2048));
  const {data,error}=await publicDb().rpc('billbol_customer_access',{p_token:input.token,p_entry:input.action==='decide'?input.entry:null,p_decision:input.action==='decide'?input.decision:null});
  if(error)return respond({error:input.action==='decide'?'This quote is unavailable or already decided. Refresh the repair record.':'This link is expired, revoked or invalid.'},input.action==='decide'?409:404);
  return respond(data);
 }catch(e){return failure(e);}
}
