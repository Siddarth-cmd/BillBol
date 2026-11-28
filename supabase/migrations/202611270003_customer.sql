begin;
create table billbol_private.customer_links (
 id uuid primary key default gen_random_uuid(), garage_id uuid not null, job_id uuid not null,
 token_hash text not null unique check(token_hash ~ '^[0-9a-f]{64}$'),
 created_by uuid not null, reason text not null check(length(reason)<=500),
 expires_at timestamptz not null default (now()+interval '72 hours'), revoked_at timestamptz,
 quotes jsonb not null, delivery text not null default 'prepared'
   check(delivery in ('prepared','submitting','submitted','failed','uncertain','delivered','read')),
 message_id text unique, created_at timestamptz not null default now(),
 foreign key(garage_id,job_id) references public.jobs(garage_id,id)
);
create unique index billbol_current_customer_link on billbol_private.customer_links(job_id) where revoked_at is null;
create table public.customer_decisions(
 id uuid primary key default gen_random_uuid(), garage_id uuid not null, job_id uuid not null,
 entry_id uuid not null, link_id uuid not null references billbol_private.customer_links,
 decision text not null check(decision in ('approved','rejected')), quote jsonb not null,
 decided_at timestamptz not null default now(), unique(link_id,entry_id),
 foreign key(garage_id,job_id) references public.jobs(garage_id,id)
);
alter table public.customer_decisions enable row level security;
revoke all on public.customer_decisions from public,anon,authenticated;
grant select on public.customer_decisions to authenticated;
create policy decision_owner_read on public.customer_decisions for select to authenticated using
(exists(select 1 from public.garage_members m where m.user_id=(select auth.uid()) and m.garage_id=customer_decisions.garage_id and m.role='owner'));
revoke all on billbol_private.customer_links from public,anon,authenticated;
create function billbol_private.quote(e public.job_entries) returns jsonb language sql immutable set search_path='' as $$
 select jsonb_build_object('id',e.id,'name',e.name,'category',e.category,'quantity',e.quantity,'unit',e.unit,'unit_paise',e.unit_paise,'total',round(e.quantity*e.unit_paise))
$$;
create function public.billbol_manage_link(p_garage uuid,p_job uuid,p_action text,p_hash text default null,p_reason text default '') returns jsonb
language plpgsql security definer set search_path='' as $$
declare j public.jobs; l billbol_private.customer_links; proposals jsonb; phone_text text;
begin
 if not exists(select 1 from public.garage_members where garage_id=p_garage and user_id=auth.uid() and role='owner') then raise insufficient_privilege; end if;
 select * into strict j from public.jobs where garage_id=p_garage and id=p_job for update;
 select * into l from billbol_private.customer_links where job_id=p_job and revoked_at is null for update;
 if p_action='status' then
  return jsonb_build_object('active',coalesce(l.expires_at>now(),false),'expires',l.expires_at,'delivery',l.delivery);
 elsif p_action='revoke' then
  update billbol_private.customer_links set revoked_at=now() where id=l.id;
 elsif p_action='create' then
  if length(trim(coalesce(p_reason,'')))>500 or p_hash is null or p_hash!~'^[0-9a-f]{64}$' then raise exception 'Invalid link request'; end if;
  select coalesce(jsonb_object_agg(e.id::text,billbol_private.quote(e)),'{}') into proposals from public.job_entries e where e.job_id=p_job and e.approval in ('recommended','pending');
  if proposals<>'{}' and length(trim(coalesce(p_reason,'')))<1 then raise exception 'Explain why the extra work is needed'; end if;
  update billbol_private.customer_links set revoked_at=now() where id=l.id;
  insert into billbol_private.customer_links(garage_id,job_id,created_by,reason,token_hash,quotes) values(p_garage,p_job,auth.uid(),trim(p_reason),p_hash,proposals) returning * into l;
 elsif p_action='claim_send' then
  if l.token_hash is distinct from p_hash or l.expires_at is null or l.expires_at<=now() or l.delivery<>'prepared' then raise exception 'Link unavailable for submission'; end if;
  update billbol_private.customer_links set delivery='submitting' where id=l.id;
 else raise exception 'Unknown link operation'; end if;
 select phone into phone_text from public.customers where id=j.customer_id and garage_id=p_garage;
 insert into public.audit_events(garage_id,job_id,actor,action,after_value) values(p_garage,p_job,auth.uid(),'customer_link_'||p_action,jsonb_build_object('link_id',l.id));
 return jsonb_build_object('id',l.id,'phone',phone_text,'expires',l.expires_at);
end $$;
revoke all on function public.billbol_manage_link(uuid,uuid,text,text,text) from public,anon;
grant execute on function public.billbol_manage_link(uuid,uuid,text,text,text) to authenticated;

create function public.billbol_customer_access(p_token text,p_entry uuid default null,p_decision text default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare l billbol_private.customer_links; j public.jobs; e public.job_entries; items jsonb; history jsonb; invoice_data jsonb; header jsonb; q jsonb; old_decision text;
begin
 if p_token is null or p_token!~'^[A-Za-z0-9_-]{43}$' then raise exception 'Link unavailable'; end if;
 select * into l from billbol_private.customer_links where token_hash=encode(sha256(convert_to(p_token,'UTF8')),'hex') and revoked_at is null and expires_at>now();
 if not found then raise exception 'Link unavailable'; end if;
 select * into strict j from public.jobs where id=l.job_id for update;
 if not exists(select 1 from billbol_private.customer_links where id=l.id and revoked_at is null and expires_at>clock_timestamp()) then raise exception 'Link unavailable'; end if;
 if p_entry is not null or p_decision is not null then
  if p_entry is null or p_decision is null or p_decision not in ('approved','rejected') then raise exception 'Invalid decision'; end if;
  select decision into old_decision from public.customer_decisions where entry_id=p_entry and link_id=l.id;
  if old_decision is null then
   select * into e from public.job_entries where job_id=j.id and id=p_entry for update;
   q:=l.quotes->p_entry::text;
   if not found or q is null or j.status='invoiced' or e.approval not in ('pending','recommended') or billbol_private.quote(e)<>q
    or (p_decision='approved' and e.unit_paise is null) then raise exception 'Quote changed or unavailable'; end if;
   insert into public.customer_decisions(garage_id,job_id,entry_id,link_id,decision,quote) values(j.garage_id,j.id,e.id,l.id,p_decision,q||jsonb_build_object('reason',l.reason));
   update public.job_entries set approval=p_decision where id=e.id;
   update public.jobs set version=version+1,updated_at=now() where id=j.id;
  elsif old_decision<>p_decision then raise exception 'Decision already recorded'; end if;
 end if;
 select jsonb_build_object('garage',g.name,'customer',c.name,'registration',v.registration,'vehicle',trim(v.manufacturer||' '||v.model),'status',j.status,'opened',j.created_at)
 into header from public.garages g,public.customers c,public.vehicles v where g.id=j.garage_id and c.id=j.customer_id and v.id=j.vehicle_id;
 select coalesce(jsonb_agg(billbol_private.quote(x)||jsonb_build_object('completed',x.completed,'approval',x.approval,'reason',case when l.quotes ? x.id::text then l.reason end,
  'offered',coalesce((l.quotes->x.id::text)=billbol_private.quote(x),false) and x.approval in ('pending','recommended') and j.status<>'invoiced') order by x.created_at),'[]') into items
 from public.job_entries x where x.job_id=j.id;
 select coalesce(jsonb_agg(jsonb_build_object('opened',p.created_at,'status',p.status,'repairs',p.repairs,'total',p.total) order by p.created_at desc),'[]') into history from (
  select k.created_at,k.status,i.total_paise as total,(select string_agg(n.name,', ' order by n.name) from public.job_entries n where n.job_id=k.id and n.completed) as repairs
  from public.jobs k left join public.invoices i on i.job_id=k.id and i.voided_at is null where k.garage_id=j.garage_id and k.vehicle_id=j.vehicle_id and k.customer_id=j.customer_id and k.id<>j.id order by k.created_at desc limit 30
 ) p;
 select jsonb_build_object('number',i.number,'date',i.created_at,'total',i.total_paise,'garage',i.snapshot->>'garage','customer',i.snapshot->>'customer','vehicle',i.snapshot->>'vehicle','registration',i.snapshot->>'registration','garage_contact',i.snapshot->>'garage_contact','subtotal_paise',i.snapshot->'subtotal_paise','discount_paise',i.snapshot->'discount_paise','tax_bps',i.snapshot->'tax_bps','tax_paise',i.snapshot->'tax_paise',
 'items',(select coalesce(jsonb_agg(jsonb_build_object('name',v->>'name','quantity',v->'quantity','unit',v->>'unit','price',v->'unit_paise','total',v->'line_paise')),'[]') from jsonb_array_elements(i.snapshot->'items') v))
 into invoice_data from public.invoices i where i.job_id=j.id and i.voided_at is null;
 return header||jsonb_build_object('entries',items,'invoice',invoice_data,'history',history,'expires',l.expires_at);
end $$;
revoke all on function public.billbol_customer_access(text,uuid,text) from public;
grant execute on function public.billbol_customer_access(text,uuid,text) to anon,authenticated;

create function billbol_private.guard_decision() returns trigger language plpgsql set search_path='' as $$
begin
 if new.approval in ('approved','rejected') and (tg_op='INSERT' or new.approval<>old.approval) and
 not exists(select 1 from public.customer_decisions d where d.entry_id=new.id and d.job_id=new.job_id and d.decision=new.approval) then raise exception 'Customer decision required'; end if;
 if tg_op='UPDATE' and old.approval='approved' and billbol_private.quote(new)<>billbol_private.quote(old) then raise exception 'Approved quote is locked. Request a new quote for changed work.'; end if;
 return new;
end $$;
create trigger billbol_require_customer_decision before insert or update on public.job_entries for each row execute function billbol_private.guard_decision();

create function public.billbol_delivery_update(p_link uuid,p_state text,p_message text) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_link is not null and p_state in ('submitted','failed','uncertain') then
  update billbol_private.customer_links set delivery=p_state,message_id=p_message where id=p_link and delivery='submitting';
 elsif p_link is null and p_message is not null and p_state in ('delivered','read','failed') then
  update billbol_private.customer_links set delivery=p_state where message_id=p_message and (delivery='submitted' or (delivery='delivered' and p_state='read'));
 else raise exception 'Invalid delivery update'; end if;
end $$;
revoke all on function public.billbol_delivery_update(uuid,text,text) from public,anon,authenticated;
grant execute on function public.billbol_delivery_update(uuid,text,text) to service_role;
commit;

