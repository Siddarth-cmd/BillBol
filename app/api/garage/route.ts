import { z } from 'zod';
import { authenticate, failure, readBody, RequestFailure, respond } from './server';

const uuid=z.uuid();
const short=z.string().trim().min(1).max(80);
const category=z.enum(['Part','Labour','Service']);
const paise=z.number().int().min(0).max(100000000);
const quantity=z.number().positive().max(1000).refine(q=>Math.abs(q*1000-Math.round(q*1000))<1e-8);
const capture=z.strictObject({origin:z.enum(['voice','text']),transcript:z.string().trim().min(1).max(4000),recordingMs:z.number().int().min(0).max(600000)}).optional();
const base={jobId:uuid,version:z.number().int().nonnegative()};
const reason=z.string().trim().min(1).max(500);
const entry=z.strictObject({
  name:short,category,quantity,unit:short.max(24),unitPaise:paise.nullable(),
  source:z.enum(['mechanic','price_list','owner']).nullable(),priceId:uuid.optional(),
  approval:z.enum(['none','pending','recommended']),completed:z.boolean(),
});
const actions={
  create_job:z.strictObject({intakeMs:z.number().int().min(0).max(86400000).optional(),customerName:short,phone:z.string().regex(/^[6-9]\d{9}$/),
    registration:short.max(18),category:z.enum(['Motorcycle','Scooter','Electric two-wheeler']),manufacturer:z.string().max(60),
    model:short,assignedTo:uuid,complaint:z.string().max(1000).optional(),odometer:z.number().int().min(0).max(9999999).optional()}),
  submit_review:z.strictObject(base),reopen:z.strictObject(base),reassign:z.strictObject({...base,assignedTo:uuid}),
  save_entries:z.strictObject({...base,capture,entries:z.array(entry).min(1).max(20)}),
  edit_entry:z.strictObject({...base,capture,entryId:uuid,quantity:quantity.optional(),unitPaise:paise.optional(),completed:z.boolean().optional()}),
  remove_entry:z.strictObject({...base,capture,entryId:uuid}),invoice:z.strictObject(base),
  void_invoice:z.strictObject({...base,note:reason}),
  price:z.strictObject({id:uuid.optional(),name:short,category,unitPaise:paise,aliases:z.array(short).max(20),active:z.boolean()}),
} as const;

export async function POST(request:Request) {
  try {
    const {db}=await authenticate(request);
    const body=z.strictObject({garageId:uuid,action:z.enum(Object.keys(actions) as [keyof typeof actions,...(keyof typeof actions)[]]),payload:z.unknown(),key:uuid}).parse(await readBody(request));
    const payload=actions[body.action].parse(body.payload);
    const {data,error}=await db.rpc('billbol_action',{p_garage:body.garageId,p_action:body.action,p_data:payload,p_key:body.key});
    if(error){
      if(error.code==='42501') throw new RequestFailure(403,'This action requires garage permission.');
      if(error.code==='P0001') throw new RequestFailure(409,error.message);
      throw new RequestFailure(400,'Check the repair details and price.');
    }
    return respond(data);
  } catch(error){return failure(error);}
}

export async function GET(request:Request) {
  try {
    const {db,user}=await authenticate(request);
    const membership=await db.from('garage_members').select('garage_id,role,garages(name)').eq('user_id',user.id);
    if(membership.error) throw new Error('Membership read failed');
    const garages=membership.data.map(row=>({id:row.garage_id as string,role:row.role as string,
      name:(row.garages as unknown as {name:string}).name}));
    const requested=new URL(request.url).searchParams.get('garageId');
    const garageId=requested?uuid.parse(requested):garages[0]?.id;
    if(garageId&&!garages.some(g=>g.id===garageId)) throw new RequestFailure(403,'Garage membership required.');
    const tables={captures:'voice_transcripts',jobs:'jobs',entries:'job_entries',prices:'garage_price_list',invoices:'invoices',events:'audit_events',customers:'customers',vehicles:'vehicles'} as const;
    const results=await Promise.all(Object.entries(tables).map(async ([key,table])=>{
      if(!garageId) return [key,[]];
      const rows:unknown[]=[];
      for(let offset=0;;offset+=500){
        const page=await db.from(table).select(table==='voice_transcripts'?'id,job_id,origin,recording_ms,corrected,created_at':'*').eq('garage_id',garageId).order('id').range(offset,offset+499);
        if(page.error) throw new Error('Garage read failed');
        rows.push(...page.data);
        if(page.data.length<500) break;
      }
      return [key,rows];
    }));
    const aiProvider=(process.env.AI_PROVIDER||'').trim().toLowerCase()==='gemini'?'gemini':((process.env.AI_PROVIDER||'').trim().toLowerCase()==='groq'||Boolean((process.env.GROQ_API_KEY||'').trim()))?'groq':'gemini';
    const aiConfigured=aiProvider==='groq'?Boolean((process.env.GROQ_API_KEY||'').trim()):Boolean((process.env.GEMINI_API_KEY||'').trim());
    const whisperConfigured=Boolean((process.env.GROQ_API_KEY||'').trim());
    return respond({userId:user.id,garages,garageId,aiConfigured,aiProvider,whisperConfigured,geminiConfigured:Boolean(process.env.GEMINI_API_KEY),...Object.fromEntries(results)});
  } catch(error){return failure(error);}
}

