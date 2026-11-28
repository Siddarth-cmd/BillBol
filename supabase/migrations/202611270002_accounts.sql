begin;
create table public.profiles(
 user_id uuid primary key references auth.users on delete cascade,
 display_name text not null check(length(trim(display_name)) between 1 and 80),
 created_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from public,anon,authenticated;
grant select on public.profiles to authenticated;
create policy own_profile on public.profiles for select to authenticated using(user_id=(select auth.uid()));

create table public.employee_invitations(
 id uuid primary key default gen_random_uuid(), garage_id uuid not null references public.garages,
 email text not null check(length(email)<=254), token_hash bytea unique not null,
 created_by uuid not null references auth.users, created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '48 hours',
 redeemed_at timestamptz, revoked_at timestamptz
);
alter table public.employee_invitations enable row level security;
revoke all on public.employee_invitations from public,anon,authenticated;
create index on public.employee_invitations(garage_id,email);

alter table public.jobs add column assigned_to uuid references auth.users;
create index on public.jobs(garage_id,assigned_to);
alter table public.jobs drop constraint jobs_status_check,
 add constraint jobs_status_check check(status in('active','review','invoiced'));
alter table public.vehicles drop constraint vehicles_category_check,
 add constraint vehicles_category_check check(category in('Motorcycle','Scooter','Electric two-wheeler'));

create function public.billbol_job_visible(p_garage uuid,p_job uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.garage_members m where m.garage_id=p_garage and m.user_id=auth.uid() and
   (m.role='owner' or exists(select 1 from public.jobs j where j.id=p_job and j.garage_id=p_garage and j.assigned_to=auth.uid())))
$$;
revoke all on function public.billbol_job_visible(uuid,uuid) from public,anon;
grant execute on function public.billbol_job_visible(uuid,uuid) to authenticated;
drop policy member_read on public.jobs;
create policy assigned_jobs on public.jobs for select to authenticated using(public.billbol_job_visible(garage_id,id));
do $$
declare t text;
begin
 foreach t in array array['job_entries','audit_events','invoices'] loop
 execute format('drop policy member_read on public.%I',t);
 execute format('create policy assigned_job_data on public.%I for select to authenticated using(public.billbol_job_visible(garage_id,job_id))',t);
 end loop;
end $$;
drop policy member_read on public.customers;
create policy assigned_customers on public.customers for select to authenticated using(
 public.billbol_job_visible(garage_id,null) or exists(select 1 from public.jobs j where j.customer_id=customers.id));
drop policy member_read on public.vehicles;
create policy assigned_vehicles on public.vehicles for select to authenticated using(
 public.billbol_job_visible(garage_id,null) or exists(select 1 from public.jobs j where j.vehicle_id=vehicles.id));

create function public.billbol_account(p_action text,p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); garage_key uuid; email_value text; verified boolean; name_value text;
 invite public.employee_invitations; token text; member_id uuid; members jsonb; invites jsonb;
 bucket_at timestamptz:=date_trunc('minute',now()); used integer;
begin
 if actor_id is null then raise insufficient_privilege; end if;
 if p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>4000 then raise exception 'Invalid account request';end if;
 select lower(email),email_confirmed_at is not null into email_value,verified from auth.users where id=actor_id;
 if verified is distinct from true then raise exception 'Confirm your email address first';end if;
 insert into billbol_private.rate_limits as lim values(actor_id,'account',bucket_at,1)
 on conflict(actor,purpose) do update set bucket=excluded.bucket,calls=case when lim.bucket=excluded.bucket then least(lim.calls+1,41) else 1 end returning calls into used;
 if used>40 then raise exception 'Account request limit reached';end if;
 if p_action in('create_garage','join') then
  name_value:=trim(p_data->>'displayName');
  insert into public.profiles(user_id,display_name) values(actor_id,name_value)
   on conflict(user_id) do update set display_name=excluded.display_name;
  if p_action='create_garage' then
   perform pg_advisory_xact_lock(hashtextextended(actor_id::text,0));
   -- Prevent double posts from opening duplicate garages for an owner.
   select g.id into garage_key from public.garages g join public.garage_members m on g.id=m.garage_id
    where m.user_id=actor_id and m.role='owner' and lower(g.name)=lower(trim(p_data->>'name'));
   if garage_key is not null then return jsonb_build_object('garageId',garage_key);end if;
   insert into public.garages(name) values(trim(p_data->>'name')) returning id into garage_key;
   insert into public.garage_members values(garage_key,actor_id,'owner');
  else
   token:=p_data->>'token';
   if length(token)<>64 then raise exception 'Invitation unavailable';end if;
   select * into invite from public.employee_invitations where token_hash=sha256(convert_to(token,'UTF8'))
     and lower(email)=email_value and expires_at>now() and revoked_at is null and redeemed_at is null for update;
   if not found then raise exception 'Invitation unavailable';end if;
   garage_key:=invite.garage_id;
   insert into public.garage_members values(garage_key,actor_id,'mechanic') on conflict do nothing;
   update public.employee_invitations set redeemed_at=now() where id=invite.id;
  end if;
 else
  garage_key:=(p_data->>'garageId')::uuid;
  perform 1 from public.garage_members where garage_id=garage_key and user_id=actor_id and role='owner' for share;
  if not found then raise insufficient_privilege;end if;
  if p_action='roster' then
   select coalesce(jsonb_agg(jsonb_build_object('id',m.user_id,'name',coalesce(p.display_name,split_part(u.email,'@',1)),'role',m.role) order by m.role,p.display_name),'[]') into members
   from public.garage_members m join auth.users u on u.id=m.user_id left join public.profiles p on p.user_id=m.user_id where m.garage_id=garage_key;
   select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'email',i.email,'expires_at',i.expires_at) order by i.created_at desc),'[]'::jsonb)
    into invites from public.employee_invitations i where i.garage_id=garage_key and i.redeemed_at is null and i.revoked_at is null and i.expires_at>now();
   return jsonb_build_object('members',members,'invites',invites);
  elsif p_action='invite' then
   email_value:=lower(trim(p_data->>'email'));
   if email_value !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Invalid email';end if;
   perform pg_advisory_xact_lock(hashtextextended(garage_key::text||email_value,0));
   update public.employee_invitations set revoked_at=now() where garage_id=garage_key and email=email_value and redeemed_at is null and revoked_at is null;
   token:=replace(gen_random_uuid()::text||gen_random_uuid()::text,'-','');
   insert into public.employee_invitations(garage_id,email,token_hash,created_by) values(garage_key,email_value,sha256(convert_to(token,'UTF8')),actor_id) returning * into invite;
  elsif p_action='revoke_invite' then
   update public.employee_invitations set revoked_at=now() where garage_id=garage_key and id=(p_data->>'id')::uuid and redeemed_at is null and revoked_at is null;
   if not found then raise exception 'Invitation unavailable';end if;
  elsif p_action='remove_mechanic' then
   member_id:=(p_data->>'id')::uuid;
   delete from public.garage_members where garage_id=garage_key and user_id=member_id and role='mechanic';
   if not found then raise exception 'Mechanic unavailable';end if;
   update public.jobs set assigned_to=null,mechanic='Unassigned',version=version+1,updated_at=now()
    where garage_id=garage_key and assigned_to=member_id and status<>'invoiced';
  else raise exception 'Unknown account action';end if;
 end if;
 insert into public.audit_events(garage_id,actor,action,after_value) values(garage_key,actor_id,p_action,jsonb_strip_nulls(jsonb_build_object('target',coalesce(p_data->>'id',invite.id::text))));
 return jsonb_strip_nulls(jsonb_build_object('garageId',garage_key,'token',case when p_action='invite' then token end,'expires',case when p_action='invite' then invite.expires_at end));
end $$;
revoke all on function public.billbol_account(text,jsonb) from public,anon;
grant execute on function public.billbol_account(text,jsonb) to authenticated;

alter function public.billbol_action(uuid,text,jsonb,uuid) set schema billbol_private;
alter function billbol_private.billbol_action(uuid,text,jsonb,uuid) rename to base_action;
revoke all on function billbol_private.base_action(uuid,text,jsonb,uuid) from public,anon,authenticated;
create function public.billbol_action(p_garage uuid,p_action text,p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare actor_id uuid:=auth.uid(); member_role text; assignee uuid; assignee_name text; j public.jobs; out_value jsonb;
 request_data jsonb:=p_data; existing billbol_private.requests; job_id_value uuid;
 bucket_at timestamptz:=date_trunc('minute',now()); writes integer;
begin
 select role into member_role from public.garage_members where garage_id=p_garage and user_id=actor_id for share;
 if member_role is null or p_action='approval' then raise insufficient_privilege;end if;
 if p_key is null or jsonb_typeof(p_data) is distinct from 'object' or octet_length(p_data::text)>16000 then raise exception 'Invalid request';end if;
 perform pg_advisory_xact_lock(hashtextextended(p_garage::text||actor_id::text||p_key::text,0));
 if p_action in('create_job','price','reassign','reopen','invoice','void_invoice') and member_role<>'owner' then raise insufficient_privilege;end if;
 if p_action not in('create_job','price') then
  select * into j from public.jobs where garage_id=p_garage and id=(p_data->>'jobId')::uuid for update;
  if not found or (member_role<>'owner' and j.assigned_to is distinct from actor_id) then raise insufficient_privilege;end if;
 end if;
 select * into existing from billbol_private.requests where garage_id=p_garage and actor=actor_id and request_key=p_key;
 if found then
  if existing.request is distinct from jsonb_build_array(p_action,p_data) then raise exception 'Request key reused';end if;
  return existing.response;
 end if;
 insert into billbol_private.rate_limits as lim values(actor_id,'job-write',bucket_at,1)
  on conflict(actor,purpose) do update set bucket=excluded.bucket,
   calls=case when lim.bucket=excluded.bucket then lim.calls+1 else 1 end returning calls into writes;
 if writes>180 then raise exception 'Garage write limit reached. Retry in a minute.';end if;
 if p_action in('create_job','reassign') then
  assignee:=(p_data->>'assignedTo')::uuid;
  select coalesce(p.display_name,split_part(u.email,'@',1)) into assignee_name from public.garage_members m join auth.users u on m.user_id=u.id
  left join public.profiles p on p.user_id=u.id where m.garage_id=p_garage and m.user_id=assignee for share of m;
  if not found then raise exception 'Select a current garage member';end if;
 end if;
 if p_action not in('create_job','price') and (p_data->>'version')::integer is distinct from j.version then raise exception 'Job changed. Refresh before saving.';end if;
 if p_action='invoice' and j.status<>'review' then raise exception 'Submit this job for owner review first';end if;
 if j.status='review' and p_action not in ('invoice','reopen') then raise exception 'Return the job to active repairs first';end if;
 if p_action in('submit_review','reopen','reassign') then
  if j.status='invoiced' or (p_action='reopen' and j.status<>'review') then raise exception 'Invalid job status';end if;
  if p_action='submit_review' and not exists(select 1 from public.job_entries e where e.job_id=j.id and e.completed) then raise exception 'Complete a repair before submitting';end if;
  update public.jobs set status=case p_action when 'submit_review' then 'review' when 'reopen' then 'active' else status end,
   assigned_to=coalesce(assignee,assigned_to),mechanic=coalesce(assignee_name,mechanic),version=version+1,updated_at=now() where id=j.id returning * into j;
  out_value:=jsonb_build_object('id',j.id,'version',j.version,'status',j.status);
  insert into public.audit_events(garage_id,job_id,actor,action,after_value) values(p_garage,j.id,actor_id,p_action,out_value||jsonb_build_object('assigned_to',j.assigned_to));
  insert into billbol_private.requests values(p_garage,actor_id,p_key,jsonb_build_array(p_action,p_data),out_value,now());
 else
  if p_action='create_job' then request_data:=p_data||jsonb_build_object('mechanic',assignee_name);end if;
  out_value:=billbol_private.base_action(p_garage,p_action,request_data,p_key);
  if p_action='create_job' then
   job_id_value:=(out_value->>'id')::uuid;
   update public.jobs set assigned_to=assignee where id=job_id_value;
   update billbol_private.requests set request=jsonb_build_array(p_action,p_data) where garage_id=p_garage and actor=actor_id and request_key=p_key;
  end if;
 end if;
 return out_value;
end $$;
revoke all on function public.billbol_action(uuid,text,jsonb,uuid) from public,anon;
grant execute on function public.billbol_action(uuid,text,jsonb,uuid) to authenticated;
commit;
