begin;

create table public.garages (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 100),
  created_at timestamptz not null default now()
);

create table public.garage_members (
  garage_id uuid not null references public.garages,
  user_id uuid not null references auth.users on delete cascade,
  role text not null check (role in ('mechanic','owner')),
  primary key (garage_id,user_id)
);
create index on public.garage_members(user_id);

create table public.customers (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null references public.garages,
  name text not null check (length(trim(name)) between 1 and 80),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  unique (garage_id,phone), unique (garage_id,id)
);
create table public.vehicles (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null references public.garages,
  registration text not null check (registration ~ '^[A-Z0-9]{4,14}$' and registration ~ '[A-Z]' and registration ~ '[0-9]'),
  category text not null check (category in ('Motorcycle','Scooter')),
  manufacturer text not null check(length(manufacturer)<=60),
  model text not null check(length(trim(model)) between 1 and 80),
  unique (garage_id,registration), unique (garage_id,id)
);

create table public.jobs (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null references public.garages,
  customer_id uuid not null, vehicle_id uuid not null,
  mechanic text not null check(length(trim(mechanic)) between 1 and 80), complaint text check(length(complaint)<=1000),
  odometer integer check(odometer between 0 and 9999999),
  version integer not null default 0, status text not null default 'active' check(status in ('active','invoiced')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  unique(garage_id,id),
  foreign key(garage_id,customer_id) references public.customers(garage_id,id),
  foreign key(garage_id,vehicle_id) references public.vehicles(garage_id,id)
);
create index on public.jobs(garage_id,created_at desc);

create table public.garage_price_list (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null references public.garages,
  name text not null check(length(trim(name)) between 1 and 80), category text not null check(category in ('Part','Labour','Service')),
  unit_paise bigint not null check(unit_paise between 0 and 100000000),
  aliases text[] not null default '{}', active boolean not null default true,
  updated_by uuid not null, updated_at timestamptz not null default now(),
  unique(garage_id,id), unique(garage_id,name)
);

create table public.job_entries (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null, job_id uuid not null,
  name text not null check(length(trim(name)) between 1 and 80), category text not null check(category in ('Part','Labour','Service')),
  quantity numeric not null check(quantity > 0 and quantity <=1000 and scale(quantity)<=3),
  unit text not null check(length(trim(unit)) between 1 and 24),
  unit_paise bigint check(unit_paise between 0 and 100000000),
  price_source text check(price_source in ('mechanic','owner','price_list')), price_by uuid, price_at timestamptz,
  price_id uuid,
  approval text not null check(approval in ('none','recommended','pending','approved','rejected')),
  completed boolean not null, created_at timestamptz not null default now(),
  check ((unit_paise is null and price_source is null and price_by is null and price_at is null)
      or (unit_paise is not null and price_source is not null and price_by is not null and price_at is not null)),
  check (not completed or approval in ('approved','none')),
  foreign key(garage_id,job_id) references public.jobs(garage_id,id),
  foreign key(garage_id,price_id) references public.garage_price_list(garage_id,id)
);
create index on public.job_entries(garage_id,job_id);
create unique index billbol_one_item_per_job on public.job_entries(job_id,lower(trim(name)));

create table public.invoices (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null, job_id uuid not null,
  number bigint generated always as identity unique,
  total_paise bigint not null check(total_paise>=0), snapshot jsonb not null,
  created_by uuid not null, created_at timestamptz not null default now(),
  voided_at timestamptz, void_reason text check(length(void_reason)<=500),
  foreign key(garage_id,job_id) references public.jobs(garage_id,id)
);
create unique index billbol_current_invoice on public.invoices(job_id) where voided_at is null;

create table public.audit_events (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null references public.garages,
  job_id uuid, actor uuid not null, action text not null, before_value jsonb, after_value jsonb,
  created_at timestamptz not null default now(),
  foreign key(garage_id,job_id) references public.jobs(garage_id,id)
);
create index on public.audit_events(garage_id,job_id,created_at);

-- Request keys and limits are deliberately inaccessible through the public Data API.
create schema if not exists billbol_private;
revoke all on schema billbol_private from public, anon, authenticated;
create table billbol_private.requests (
  garage_id uuid not null, actor uuid not null, request_key uuid not null,
  request jsonb not null, response jsonb not null, created_at timestamptz not null default now(),
  primary key(garage_id,actor,request_key)
);
create table billbol_private.rate_limits (
  actor uuid not null, purpose text not null, bucket timestamptz not null, calls integer not null,
  primary key(actor,purpose)
);

alter table public.garage_members enable row level security;
create policy own_memberships on public.garage_members for select to authenticated using(user_id=(select auth.uid()));
revoke all on public.garage_members from public,anon,authenticated;
grant select on public.garage_members to authenticated;

do $$
declare relation text; column_name text;
begin
  foreach relation in array array['garages','customers','vehicles','jobs','job_entries','garage_price_list','invoices','audit_events'] loop
    column_name := case when relation='garages' then 'id' else 'garage_id' end;
    execute format('alter table public.%I enable row level security',relation);
    execute format('revoke all on public.%I from public,anon,authenticated',relation);
    execute format('grant select on public.%I to authenticated',relation);
    execute format('create policy member_read on public.%I for select to authenticated using (%I in (select garage_id from public.garage_members where user_id = (select auth.uid())))',relation,column_name);
  end loop;
end $$;

create function public.billbol_extract_quota(p_garage uuid) returns boolean
language plpgsql security definer set search_path='' as $$
declare n integer; period timestamptz:=date_trunc('minute',now());
begin
  if not exists(select 1 from public.garage_members where garage_id=p_garage and user_id=auth.uid()) then
    raise insufficient_privilege;
  end if;
  insert into billbol_private.rate_limits as lim values(auth.uid(),'extract',period,1)
    on conflict(actor,purpose) do update set bucket=excluded.bucket,
    calls=case when lim.bucket=excluded.bucket then least(lim.calls+1,31) else 1 end returning calls into n;
  return n<=30;
end $$;
revoke all on function public.billbol_extract_quota(uuid) from public,anon;
grant execute on function public.billbol_extract_quota(uuid) to authenticated;

create function public.billbol_action(p_garage uuid,p_action text,p_data jsonb,p_key uuid)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid:=auth.uid(); member_role text; job public.jobs; item public.job_entries;
  active_price public.garage_price_list; inv public.invoices; existing billbol_private.requests;
  customer_key uuid; vehicle_key uuid; job_key uuid; price_key uuid; result jsonb; row_data jsonb;
  previous jsonb; audit_value jsonb; lines jsonb; amount bigint; source_name text; input_price bigint; alias_list text[];
begin
  select role into member_role from public.garage_members where garage_id=p_garage and user_id=actor_id for share;
  if member_role is null then raise insufficient_privilege; end if;
  if p_key is null or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>16000 then
    raise exception 'Invalid request'; end if;
  if p_action in ('price','approval','invoice','void_invoice') and member_role<>'owner' then raise insufficient_privilege; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_garage::text||actor_id::text||p_key::text,0));
  select * into existing from billbol_private.requests where garage_id=p_garage and actor=actor_id and request_key=p_key;
  if found then
    if existing.request<>jsonb_build_array(p_action,p_data) then raise exception 'Request key reused'; end if;
    return existing.response;
  end if;
  if p_action='create_job' then
    insert into public.customers(garage_id,name,phone) values(p_garage,trim(p_data->>'customerName'),p_data->>'phone')
      on conflict(garage_id,phone) do update set name=excluded.name returning id into customer_key;
    insert into public.vehicles(garage_id,registration,category,manufacturer,model)
      values(p_garage,regexp_replace(upper(p_data->>'registration'),'[ -]','','g'),p_data->>'category',coalesce(p_data->>'manufacturer',''),trim(p_data->>'model'))
      on conflict(garage_id,registration) do update set model=excluded.model,category=excluded.category,manufacturer=excluded.manufacturer returning id into vehicle_key;
    insert into public.jobs(garage_id,customer_id,vehicle_id,mechanic,complaint,odometer)
      values(p_garage,customer_key,vehicle_key,trim(p_data->>'mechanic'),p_data->>'complaint',(p_data->>'odometer')::integer) returning * into job;
    job_key:=job.id; result:=jsonb_build_object('id',job.id,'version',job.version);
  elsif p_action='price' then
    alias_list:=array(select jsonb_array_elements_text(p_data->'aliases'));
    if cardinality(alias_list)>20 or exists(select 1 from unnest(alias_list) n where length(n)>80) then raise exception 'Invalid aliases'; end if;
    price_key:=(p_data->>'id')::uuid;
    if price_key is null then
      insert into public.garage_price_list(garage_id,name,category,unit_paise,aliases,active,updated_by)
      values(p_garage,trim(p_data->>'name'),p_data->>'category',(p_data->>'unitPaise')::bigint,alias_list,(p_data->>'active')::boolean,actor_id)
      returning * into active_price;
    else
      select to_jsonb(p) into previous from public.garage_price_list p where garage_id=p_garage and id=price_key for update;
      if not found then raise exception 'Unknown price'; end if;
      update public.garage_price_list set name=trim(p_data->>'name'), category=p_data->>'category', unit_paise=(p_data->>'unitPaise')::bigint,
        aliases=alias_list,active=(p_data->>'active')::boolean,updated_by=actor_id,updated_at=now()
        where garage_id=p_garage and id=price_key returning * into active_price;
    end if;
    result:=to_jsonb(active_price);
  else
    job_key:=(p_data->>'jobId')::uuid;
    select * into job from public.jobs where garage_id=p_garage and id=job_key for update;
    if not found then raise exception 'Unknown job'; end if;
    if (p_data->>'version')::int is distinct from job.version then raise exception 'Job changed. Reload before saving.'; end if;
    if job.status='invoiced' and p_action<>'void_invoice' then raise exception 'Invoice is locked'; end if;
    if p_action='save_entries' then
      if jsonb_typeof(p_data->'entries') is distinct from 'array' or jsonb_array_length(p_data->'entries') not between 1 and 20 then raise exception 'Invalid entries'; end if;
      result:='[]'::jsonb;
      for row_data in select value from jsonb_array_elements(p_data->'entries') loop
        source_name:=row_data->>'source'; input_price:=(row_data->>'unitPaise')::bigint; price_key:=null;
        if row_data->>'approval' not in ('none','pending','recommended') then raise exception 'Invalid initial approval'; end if;
        if source_name='owner' and member_role<>'owner' then raise insufficient_privilege; end if;
        if source_name='price_list' then
          select * into active_price from public.garage_price_list where garage_id=p_garage and id=(row_data->>'priceId')::uuid and active for share;
          if not found or lower(active_price.name)<>lower(trim(row_data->>'name')) or active_price.category<>row_data->>'category'
            or input_price is distinct from active_price.unit_paise then raise exception 'Garage price changed or mismatched'; end if;
          price_key:=active_price.id;
        end if;
        insert into public.job_entries(garage_id,job_id,name,category,quantity,unit,unit_paise,price_source,price_id,price_by,price_at,approval,completed)
          values(p_garage,job_key,trim(row_data->>'name'),row_data->>'category',(row_data->>'quantity')::numeric,trim(row_data->>'unit'),input_price,
            source_name,price_key,case when input_price is not null then case when price_key is null then actor_id else active_price.updated_by end end,
            case when input_price is not null then now() end,row_data->>'approval',(row_data->>'completed')::boolean) returning * into item;
        result:=result||jsonb_build_array(to_jsonb(item));
      end loop;
    elsif p_action in ('edit_entry','approval','remove_entry') then
      select * into item from public.job_entries where garage_id=p_garage and job_id=job_key and id=(p_data->>'entryId')::uuid for update;
      if not found then raise exception 'Unknown entry'; end if;
      previous:=to_jsonb(item);
      if p_action='edit_entry' then
        if p_data ? 'unitPaise' and (p_data->>'unitPaise') is null then raise exception 'Invalid price'; end if;
        update public.job_entries set
          unit_paise=coalesce((p_data->>'unitPaise')::bigint,unit_paise),
          price_source=case when p_data ? 'unitPaise' then member_role else price_source end,
          price_by=case when p_data ? 'unitPaise' then actor_id else price_by end,
          price_at=case when p_data ? 'unitPaise' then now() else price_at end,
          price_id=case when p_data ? 'unitPaise' then null else price_id end,
          completed=coalesce((p_data->>'completed')::boolean,completed), quantity=coalesce((p_data->>'quantity')::numeric,quantity)
          where id=item.id returning * into item;
      elsif p_action='approval' then
        if item.approval not in ('pending','recommended') or (p_data->>'decision') not in ('approved','rejected')
           or length(trim(coalesce(p_data->>'note',''))) not between 1 and 500 then raise exception 'Record customer decision and source'; end if;
        update public.job_entries set approval=p_data->>'decision' where id=item.id returning * into item;
      else
        delete from public.job_entries where id=item.id;
      end if;
      result:=case when p_action='remove_entry' then jsonb_build_object('removed',item.id) else to_jsonb(item) end;
      if p_action='approval' then audit_value:=result||jsonb_build_object('consent_note',p_data->>'note'); end if;
    elsif p_action='invoice' then
      if exists(select 1 from public.job_entries where job_id=job_key and completed and approval in ('none','approved') and unit_paise is null)
        then raise exception 'Confirm all completed repair prices'; end if;
      select sum(round(quantity*unit_paise)), jsonb_agg(to_jsonb(e)||jsonb_build_object('line_paise',round(quantity*unit_paise)) order by created_at,id)
        into amount,lines from public.job_entries e where job_id=job_key and completed and approval in ('none','approved');
      if lines is null then raise exception 'No completed billable work'; end if;
      insert into public.invoices(garage_id,job_id,total_paise,snapshot,created_by)
        select p_garage,job_key,amount,jsonb_build_object('garage',g.name,'customer',c.name,'phone',c.phone,'registration',v.registration,'vehicle',v.model,'items',lines),actor_id
        from public.customers c,public.vehicles v,public.garages g where c.id=job.customer_id and v.id=job.vehicle_id and g.id=p_garage returning * into inv;
      update public.jobs set status='invoiced' where id=job_key;
      result:=to_jsonb(inv);
    elsif p_action='void_invoice' then
      if length(trim(coalesce(p_data->>'note',''))) not between 1 and 500 then raise exception 'Enter a cancellation reason'; end if;
      update public.invoices set voided_at=now(),void_reason=trim(p_data->>'note') where garage_id=p_garage and job_id=job_key and voided_at is null returning * into inv;
      if not found then raise exception 'No active invoice'; end if;
      update public.jobs set status='active' where id=job_key;
      result:=jsonb_build_object('voided',inv.id,'reason',inv.void_reason);
    else raise exception 'Unknown action'; end if;
    update public.jobs set version=version+1,updated_at=now() where id=job_key;
  end if;
  insert into public.audit_events(garage_id,job_id,actor,action,before_value,after_value)
    values(p_garage,job_key,actor_id,p_action,previous,coalesce(audit_value,result));
  insert into billbol_private.requests values(p_garage,actor_id,p_key,jsonb_build_array(p_action,p_data),result,now());
  return result;
end $$;
revoke all on function public.billbol_action(uuid,text,jsonb,uuid) from public,anon;
grant execute on function public.billbol_action(uuid,text,jsonb,uuid) to authenticated;
commit;
