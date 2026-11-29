import { createClient } from '@supabase/supabase-js';
import { createHash } from 'node:crypto';
import { RequestFailure } from '../garage/server';
import { resolveAppOrigin } from '../../../lib/origin';
export const digest = (token:string) => createHash('sha256').update(token).digest('hex');
export function publicDb(privileged=false) {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key=privileged?process.env.SUPABASE_SERVICE_ROLE_KEY:process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if(!url||!key) throw new RequestFailure(503,'Customer service is unavailable.');
  return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
export function businessConfigured(garage:string){
  const origin=resolveAppOrigin();
  return garage===process.env.WHATSAPP_GARAGE_ID && Boolean(process.env.WHATSAPP_ACCESS_TOKEN && process.env.WHATSAPP_PHONE_NUMBER_ID && process.env.WHATSAPP_TEMPLATE_NAME && process.env.WHATSAPP_GRAPH_VERSION?.match(/^v[0-9]+\.[0-9]+$/) && origin?.startsWith('https://') && process.env.SUPABASE_SERVICE_ROLE_KEY);
}
const accessBuckets=new Map<string,{until:number,count:number}>();
export function allowAccess(request:Request){
  const now=Date.now();
  if(accessBuckets.size>5000) for(const [k,v] of accessBuckets){if(v.until<=now)accessBuckets.delete(k);}
  const key=digest(request.headers.get('x-vercel-forwarded-for')?.split(',')[0] || request.headers.get('x-real-ip') || 'local');
  const bucket=accessBuckets.get(key);
  if(bucket && bucket.until>now){if(++bucket.count>120)throw new RequestFailure(429,'Too many requests. Try again in a minute.');}
  else accessBuckets.set(key,{count:1,until:now+60000});
}
