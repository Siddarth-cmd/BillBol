import { readFile } from 'node:fs/promises';
import { createHash,randomBytes,randomUUID } from 'node:crypto';
import { PGlite } from '@electric-sql/pglite';
import { expect,it } from 'vitest';

it('scopes and rotates customer links, preserves quotes, and records each real decision once',async()=>{
 const db=new PGlite();
 try{
  await db.exec("create role authenticated;create role anon;create role service_role;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz);create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;");
  for(const name of ['202611270001_billbol','202611270002_accounts','202611270003_customer']) await db.exec(await readFile('supabase/migrations/'+name+'.sql','utf8'));
  const owner=randomUUID(),garage=randomUUID(),customer=randomUUID(),vehicle=randomUUID(),job=randomUUID(),entry=randomUUID();
  await db.query('insert into auth.users values($1,$2,now())',[owner,'garage@example.test']);
  await db.query('insert into public.garages(id,name)values($1,$2)',[garage,'Test garage']);
  await db.query("insert into public.garage_members values($1,$2,'owner')",[garage,owner]);
  await db.query("insert into public.customers(id,garage_id,name,phone)values($1,$2,'Customer','9000000011')",[customer,garage]);
  await db.query("insert into public.vehicles(id,garage_id,registration,category,manufacturer,model)values($1,$2,'KA05AB1234','Scooter','Honda','Activa')",[vehicle,garage]);
  await db.query("insert into public.jobs(id,garage_id,customer_id,vehicle_id,mechanic)values($1,$2,$3,$4,'Mohan')",[job,garage,customer,vehicle]);
  await db.query("insert into public.job_entries(id,garage_id,job_id,name,category,quantity,unit,unit_paise,price_source,price_by,price_at,approval,completed)values($1,$2,$3,'Sprocket','Part',1,'unit',65000,'owner',$4,now(),'pending',false)",[entry,garage,job,owner]);
  const mint=async()=>{
   const token=randomBytes(32).toString('base64url'),hash=createHash('sha256').update(token).digest('hex');
   await db.query("select billbol_manage_link($1,$2,'create',$3,'Worn teeth on sprocket')",[garage,job,hash]);return token;
  };
  const open=async(token:string,id:string|null=null,decision:string|null=null)=>(await db.query<{view:{entries:{offered:boolean;approval:string;completed:boolean}[];invoice:unknown}}>('select billbol_customer_access($1,$2,$3) as view',[token,id,decision])).rows[0].view;
  await expect(mint()).rejects.toThrow(); // unauthenticated issuance
  await db.query("select set_config('request.jwt.claim.sub',$1,false)",[owner]);
  const first=await mint(),second=await mint();
  await expect(open(first)).rejects.toThrow('Link unavailable');
  await expect(db.query("update job_entries set approval='approved' where id=$1",[entry])).rejects.toThrow('Customer decision required');
  await db.query("update job_entries set unit_paise=70000 where id=$1",[entry]);
  expect((await open(second)).entries[0].offered).toBe(false);
  await expect(open(second,entry,'approved')).rejects.toThrow('Quote changed');
  const current=await mint();
  await db.exec('set role anon');
  await expect(open(current,randomUUID(),'approved')).rejects.toThrow();
  expect((await open(current,entry,'approved')).entries[0]).toMatchObject({approval:'approved',completed:false});
  await open(current,entry,'approved');
  await expect(open(current,entry,'rejected')).rejects.toThrow('Decision already recorded');
  await expect(db.query('select * from billbol_private.customer_links')).rejects.toThrow();
  await db.exec('reset role');
  expect((await db.query('select * from customer_decisions')).rows).toHaveLength(1);
  await expect(db.query("update job_entries set unit_paise=71000 where id=$1",[entry])).rejects.toThrow('Approved quote is locked');
  await db.query("update billbol_private.customer_links set expires_at=now()-interval '1 second' where job_id=$1",[job]);
  await expect(open(current)).rejects.toThrow('Link unavailable');
 }finally{await db.close();}
},45000);
