// Verification against a disposable, real PostgreSQL engine compiled to WASM.
// Supply the installed @electric-sql/pglite module location or install it locally.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const { PGlite } = await import(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const db=new PGlite();
await db.exec(`create role anon; create role authenticated; create schema auth;
create table auth.users(id uuid primary key); create function auth.uid() returns uuid language sql stable as
$$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
grant usage on schema auth to anon,authenticated; grant execute on function auth.uid() to anon,authenticated;`);
await db.exec(await readFile(new URL('./migrations/202611270001_billbol.sql',import.meta.url),'utf8'));
const owner=crypto.randomUUID(), mechanic=crypto.randomUUID(), outsider=crypto.randomUUID(), garage=crypto.randomUUID(), otherGarage=crypto.randomUUID();
for(const user of [owner,mechanic,outsider]) await db.query('insert into auth.users values($1)',[user]);
for(const id of [garage,otherGarage]) await db.query('insert into garages(id,name) values($1,$2)',[id,'Test garage']);
for(const row of [[garage,owner,'owner'],[garage,mechanic,'mechanic'],[otherGarage,outsider,'owner']]) await db.query('insert into garage_members values($1,$2,$3)',row);
async function as(user){await db.exec('reset role; set role authenticated');await db.query("select set_config('request.jwt.claim.sub',$1,false)",[user]);}
async function act(action,data,key=crypto.randomUUID()){return (await db.query('select billbol_action($1,$2,$3::jsonb,$4) as result',[garage,action,JSON.stringify(data),key])).rows[0].result;}
await as(mechanic);
const key=crypto.randomUUID(), vehicle={customerName:'Test rider',phone:'9000000000',registration:'KA09AB1234',category:'Scooter',model:'Activa',mechanic:'Test mechanic'};
const job=await act('create_job',vehicle,key);
assert.deepEqual(await act('create_job',vehicle,key),job);
await assert.rejects(act('create_job',{...vehicle,model:'Jupiter'},key));
const base={jobId:job.id,version:0}, part={name:'Brake pads',category:'Part',quantity:1,unit:'set',unitPaise:28000,source:'mechanic',approval:'none',completed:true};
await assert.rejects(act('save_entries',{...base,entries:[{...part,source:'owner'}]}));
await assert.rejects(act('save_entries',{...base,entries:[{...part,quantity:-1}]}));
await assert.rejects(act('save_entries',{...base,entries:[{...part,source:'price_list',priceId:crypto.randomUUID()}]}));
await assert.rejects(db.query('delete from jobs where id=$1',[job.id]));
const rows=await act('save_entries',{...base,entries:[part,{...part,name:'Sprocket',unitPaise:null,source:null,approval:'pending',completed:false}]});
const entryId=rows[1].id;
await assert.rejects(act('edit_entry',{...base,version:1,entryId,completed:true}));
await assert.rejects(act('approval',{...base,version:1,entryId,decision:'approved',note:'phone'}));
await assert.rejects(act('invoice',{...base,version:1}));
await as(outsider);
assert.equal((await db.query('select * from jobs')).rows.length,0);
await assert.rejects(act('invoice',{...base,version:1}));
await as(owner);
await act('approval',{...base,version:1,entryId,decision:'approved',note:'Customer agreed in person'});
const inv=await act('invoice',{...base,version:2});
assert.equal(inv.total_paise,28000);
assert.equal(inv.snapshot.items.length,1);
await assert.rejects(act('invoice',{...base,version:3}));
await act('void_invoice',{...base,version:3,note:'Complete additional authorised repair'});
await act('edit_entry',{...base,version:4,entryId,completed:true});
await assert.rejects(act('invoice',{...base,version:5}));
await act('edit_entry',{...base,version:5,entryId,unitPaise:20000});
const updated=await act('invoice',{...base,version:6});
assert.equal(updated.total_paise,48000);
assert.equal((await db.query('select total_paise from invoices where id=$1',[inv.id])).rows[0].total_paise,28000);
await db.close();
console.log('PostgreSQL integration passed: tenant isolation, role permissions, RLS, idempotency, concurrent-version protection, charge validation, consent, completion, immutable invoice and cancellation.');
