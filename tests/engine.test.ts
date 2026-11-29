import {describe,it,expect} from 'vitest';
import {amount,newJob,hear,commit,total,undo,finalize,money,receipt,line} from '../lib/engine';
import {sample,validate,scripts,seed} from '../lib/store';
const job=()=>newJob(sample);
describe('mechanic amounts',()=>{for(const [s,n] of Object.entries({'ek sau':100,'dedh sau':150,'do sau':200,'dhai sau':250,'do sau assi':280,'teen sau':300,'saadhe teen sau':350,'chaar sau pachaas':450,'paanch sau':500,'ek hazaar':1000,'two hundred and eighty':280,'तीन सौ':300,'20.05':20.05})){it(s,()=>expect(amount(s)).toBe(Math.round(n*100)))}for(const s of ['-9','1.123','please guess','NaN','3/5'])it('refuses '+s,()=>expect(amount(s)).toBe(null))});
describe('garage lifecycle',()=>{
it('clarifies one price at a time across reload, preserves exact money, freezes an invoice',()=>{let j=job();validate(j);for(const [i,s] of scripts[0].entries()){hear(j,s,[]);expect(j.entries).toHaveLength(0);if(i===0){expect(j.draft?.items[1]).toMatchObject({name:'Engine oil',quantity:1,paise:null});expect(j.message).toContain('Brake pads')}if(i===1)expect(j.message).toContain('Engine oil');j=JSON.parse(JSON.stringify(j))}commit(j);commit(j);expect(total(j.entries)).toBe(103000);expect(j.entries).toHaveLength(3);const inv=finalize(j,'Demo');expect(finalize(j,'Demo').id).toBe(inv.id);expect(receipt(inv)).toContain('₹1,030');j.entries[0].paise=10;expect(inv.items[0].paise).toBe(28000)});
it('rejects noise, preserves existing entries and accepts cancellation',()=>{const j=job();hear(j,'Labour teen sau',[],'simulation',.4);expect(j.message).toContain('Awaaz');expect(j.draft).toBeNull();hear(j,'Labour teen sau',[]);hear(j,'cancel',[]);expect(j.draft).toBeNull();expect(j.entries).toHaveLength(0)});
it('updates labour in place and keeps approval distinct from completion',()=>{const j=job();for(const s of scripts[2]){hear(j,s,[]);commit(j)}expect(j.entries).toHaveLength(2);expect(total(j.entries)).toBe(20000);const e=j.entries[1];e.approval='approved';e.paise=50000;expect(total(j.entries)).toBe(20000);e.completed=true;expect(total(j.entries)).toBe(70000);undo(j);expect(j.entries).toHaveLength(1)});
it('asks which same-price entry to correct',()=>{const j=job();hear(j,'Labour teen sau, brake pads teen sau',[]);commit(j);hear(j,'Teen sau nahi, do sau karo',[]);expect(j.draft?.choice).toHaveLength(2);hear(j,'labour',[]);commit(j);expect(j.entries.map(e=>e.paise)).toEqual([20000,30000])});
it('snapshots garage price provenance and rounds fractional quantities exactly',()=>{const j=job(),s=seed();hear(j,'chain tight kiya',s.prices);commit(j);s.prices[0].unitPaise=999;expect(j.entries[0]).toMatchObject({paise:15000,source:'Garage-approved price list'});expect(line({...j.entries[0],quantity:.125,paise:12345})).toBe(1543);expect(money(1543)).toBe('₹15.43')});
it('blocks empty and pending invoices',()=>{const j=job();expect(()=>finalize(j,'Garage')).toThrow();hear(j,'Engine oil one litre',[]);expect(()=>finalize(j,'Garage')).toThrow()});
it('supports older and BH registrations and rejects malformed identities',()=>{for(const registration of ['MYX 123','22 BH 1234 AB','KA-09-AB-1234'])validate({...sample,registration});expect(()=>validate({...sample,phone:'12345'})).toThrow()})
});

it('binds explicitly priced chain labour to the correct repair while asking for missing part prices',()=>{
 const j=newJob(sample);
 hear(j,'Activa ka engine oil change kiya, brake pads replace kiye, chain adjustment ka 150 labour add karo.',[]);
 expect(j.draft?.items.map(e=>[e.name,e.paise])).toEqual([['Engine oil',null],['Brake pads',null],['Chain adjustment labour',15000]]);
 expect(j.message).toContain('Engine oil');
});

describe('natural Hinglish engine oil & multi-item phrases',()=>{
 for(const phrase of [
  'Engine oil change kiya 350 rupees.',
  'Engine oil change kiya 350 rupaye.',
  'Engine oil ek litre 350 rupaye.',
  'Engine oil 350 ka.',
  'Engine oil change three hundred fifty rupees.',
  'Engine oil change teen sau pachaas rupaye.',
 ]){
  it('parses '+phrase, ()=>{
   const j=newJob(sample);
   hear(j,phrase,[],'voice');
   expect(j.draft?.items).toHaveLength(1);
   expect(j.draft?.items[0].name).toBe('Engine oil');
   expect(j.draft?.items[0].paise).toBe(35000);
   expect(j.message).not.toContain('Amount unclear');
  });
 }

 it('parses Activa multi-item repair into three entries with ₹1,000 subtotal',()=>{
  const j=newJob(sample);
  hear(j,'Activa ka engine oil change kiya 350 rupees, brake pads replace kiye 450 rupees aur labour 200 rupees.',[],'voice');
  expect(j.draft?.items).toHaveLength(3);
  expect(j.draft?.items.map(e=>[e.name,e.paise])).toEqual([['Engine oil',35000],['Brake pads',45000],['Labour',20000]]);
  expect(total(j.draft!.items)).toBe(100000);
 });
});
