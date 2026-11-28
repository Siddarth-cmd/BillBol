import {describe,it,expect,vi} from 'vitest';
import {validateProposal} from '../lib/provider';
import {POST as extract} from '../app/api/extract/route';
import {POST as access} from '../app/api/customer/access/route';
import {readBody} from '../app/api/garage/server';
const item={name:'Engine oil',category:'Part',identifier:null,unit:'litre',quantity:1,completed:true,approval:'none',explicitPriceWords:null};
const wrap=(row:unknown)=>({intent:'ADD_ITEM',items:[row],targetName:null,missingFields:['price'],clarification:'Oil ka unit price?',uncertain:false});
const request=(data:unknown)=>new Request('https://example.invalid',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
describe('production boundaries',()=>{
 it('keeps a missing Gemini price unresolved',()=>expect(validateProposal(wrap(item),'engine oil ek litre').items[0].explicitPriceWords).toBeNull());
 it('rejects invented price evidence and completed work awaiting consent',()=>{expect(()=>validateProposal(wrap({...item,explicitPriceWords:'₹450'}),'engine oil ek litre')).toThrow();expect(()=>validateProposal(wrap({...item,approval:'pending'}),'engine oil poochna hai')).toThrow()});
 it('denies extraction before calling Google for a signed-out request',async()=>{vi.stubEnv('NEXT_PUBLIC_SUPABASE_URL','https://example.invalid');vi.stubEnv('NEXT_PUBLIC_SUPABASE_ANON_KEY','public-test-key');try{expect((await extract(request({transcript:'Labour teen sau'}))).status).toBe(401)}finally{vi.unstubAllEnvs()}});
 it('rejects malformed customer access tokens before looking up records',async()=>expect((await access(request({action:'read',token:'short'}))).status).toBe(400));
 it('enforces JSON body size before parsing',async()=>{await expect(readBody(request({text:'123456'}),5)).rejects.toMatchObject({status:413})});
});
