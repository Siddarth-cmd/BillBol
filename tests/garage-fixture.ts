import type {Page} from '@playwright/test';
import type {GarageData} from '../lib/cloud';
export const ids={garage:'20000000-0000-4000-8000-000000000001',user:'20000000-0000-4000-8000-000000000002',job:'20000000-0000-4000-8000-000000000003',vehicle:'20000000-0000-4000-8000-000000000004',customer:'20000000-0000-4000-8000-000000000005'};
export async function mockGarage(page:Page,role:'owner'|'mechanic'='mechanic'){
 const fixture:GarageData={userId:ids.user,garageId:ids.garage,geminiConfigured:false,garages:[{id:ids.garage,name:'Workshop QA',role}],captures:[],jobs:[{id:ids.job,customer_id:ids.customer,vehicle_id:ids.vehicle,version:0,intake_ms:null,assigned_to:ids.user,mechanic:'Mohan',status:'active',created_at:'2026-11-28T06:00:00Z'}],entries:[],prices:[],invoices:[],events:[],customers:[{id:ids.customer,name:'Ravi QA',phone:'9000000000'}],vehicles:[{id:ids.vehicle,model:'Activa',manufacturer:'Honda',category:'Scooter',registration:'KA09AB1234'}]};
 const writes:{action:string;payload:unknown}[]=[];
 await page.addInitScript(user=>{
  localStorage.setItem('billbol.garage.auth',JSON.stringify({access_token:'synthetic-test-token',refresh_token:'synthetic-refresh',expires_at:9999999999,token_type:'bearer',user:{id:user,email:'mechanic@example.invalid',role:'authenticated',aud:'authenticated',user_metadata:{},app_metadata:{}}}));
 },ids.user);
 await page.route('https://billbol-qa.invalid/**',r=>r.fulfill({json:[],headers:{'access-control-allow-origin':'*'}}));
 await page.route('**/api/garage*',async route=>{
  if(route.request().method()==='POST'){
   const write=route.request().postDataJSON();writes.push(write);
   // Delay to exercise double-click protection while the request is in flight.
   await new Promise(resolve=>setTimeout(resolve,120));
   fixture.jobs[0].version++;
   await route.fulfill({json:{id:ids.job}});return;
  }
  await route.fulfill({json:fixture});
 });
 await page.goto('/login');
 return writes;
}
