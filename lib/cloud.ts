'use client';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { Category, Approval } from './engine';
import type { Proposal } from './provider';

const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
const key=process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
let browserClient:SupabaseClient|undefined;
export function cloudConfigured(){
  const u = (process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim();
  const k = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "").trim();
  return Boolean(u && k);
}
export function cloudClient(){
  if(!url||!key) throw new Error('Connect Supabase to open a production garage.');
  return browserClient??=createClient(url,key,{auth:{storageKey:'billbol.garage.auth',persistSession:true,detectSessionInUrl:true}});
}
export async function cloudLogin(email:string,password:string){
  const {error}=await cloudClient().auth.signInWithPassword({email,password});if(error)throw Error('Sign-in failed. Check your email and password.');
}
export async function cloudLogout(){const {error}=await cloudClient().auth.signOut({scope:'local'});if(error)throw Error('Unable to sign out.');}
export async function cloudSignedIn(){return Boolean((await cloudClient().auth.getSession()).data.session);}
export class GarageRequestError extends Error {
  constructor(readonly status:number,message:string){super(message);}
}
async function api<T>(path:string,body?:unknown):Promise<T>{
  const token=(await cloudClient().auth.getSession()).data.session?.access_token;
  if(!token)throw Error('Sign in to open your garage.');
  const response=await fetch(path,{method:body?'POST':'GET',cache:'no-store',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
  const result=await response.json();if(!response.ok)throw new GarageRequestError(response.status,result.error||'Garage request failed.');return result as T;
}
export type GarageRow={id:string;name:string;role:'owner'|'mechanic'};
export type CloudJob={id:string;intake_ms:number|null;customer_id:string;vehicle_id:string;mechanic:string;version:number;assigned_to:string|null;status:'active'|'review'|'invoiced';created_at:string};
export type CloudEntry={id:string;job_id:string;name:string;category:Category;quantity:number;unit:string;unit_paise:number|null;price_source:'mechanic'|'price_list'|'owner'|null;price_by:string|null;price_at:string|null;approval:Approval;completed:boolean};
export type CloudInvoice={id:string;job_id:string;number:number;total_paise:number;created_at:string;voided_at:string|null;snapshot:{customer:string;vehicle:string;registration:string;garage:string;phone:string;items:Array<CloudEntry&{line_paise:number}>}};
export type CloudPrice={id:string;name:string;category:Category;unit_paise:number;unit?:string;spare_part_id?:string|null;compatibility_note?:string;updated_at?:string;active:boolean;aliases:string[]};
export type GarageData={userId:string;captures:{job_id:string;origin:string;recording_ms:number;corrected:boolean;created_at:string}[];garageId?:string;garages:GarageRow[];aiConfigured?:boolean;aiProvider?:'groq'|'gemini';whisperConfigured?:boolean;geminiConfigured:boolean;jobs:CloudJob[];entries:CloudEntry[];prices:CloudPrice[];invoices:CloudInvoice[];
  vehicles:{id:string;category:string;model:string;registration:string;manufacturer:string}[];customers:{id:string;name:string;phone:string}[];events:{id:string;job_id:string;action:string;created_at:string}[]};
export function cloudGarage(garageId?:string){return api<GarageData>('/api/garage'+(garageId?'?garageId='+encodeURIComponent(garageId):''));}
export function cloudAction(garageId:string,action:string,payload:unknown,idempotencyKey=crypto.randomUUID()){return api<{id?:string}>('/api/garage',{garageId,action,payload,key:idempotencyKey});}
export async function cloudExtract(garageId:string,transcript:string,items:string[]=[]){return (await api<{provider?:'groq'|'gemini';proposal:Proposal}>('/api/extract',{garageId,transcript,items})).proposal;}
export async function cloudTranscribe(garageId:string,audio:Blob):Promise<string>{
  const token=(await cloudClient().auth.getSession()).data.session?.access_token;
  if(!token)throw Error('Sign in to open your garage.');
  const form=new FormData();
  form.append('garageId',garageId);
  form.append('audio',audio,'repair.webm');
  const response=await fetch('/api/transcribe',{method:'POST',cache:'no-store',headers:{Authorization:'Bearer '+token},body:form});
  const result=await response.json() as {transcript?:string;error?:string};
  if(!response.ok)throw new GarageRequestError(response.status,result.error||'Audio transcription failed.');
  if(!result.transcript)throw Error('No speech detected in audio.');
  return result.transcript;
}

