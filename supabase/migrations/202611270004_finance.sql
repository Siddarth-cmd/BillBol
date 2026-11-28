begin;

create table public.spare_parts (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null references public.garages,
  name text not null check(length(trim(name)) between 1 and 80),
  unit text not null check(length(trim(unit)) between 1 and 24),
  quantity numeric(15,3) not null default 0 check(quantity >= 0),
  reorder_level numeric(15,3) not null default 0 check(reorder_level between 0 and 1000000),
  purchase_paise bigint not null check(purchase_paise between 0 and 100000000),
  selling_paise bigint not null check(selling_paise between 0 and 100000000),
  updated_at timestamptz not null default now(), unique(garage_id,id)
);
create unique index billbol_stock_name on public.spare_parts(garage_id,lower(trim(name)));

alter table public.job_entries add column spare_part_id uuid,
  add foreign key(garage_id,spare_part_id) references public.spare_parts(garage_id,id);
create table public.inventory_transactions (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null, part_id uuid not null,
  job_id uuid, entry_id uuid, delta numeric(15,3) not null check(delta<>0),
  balance numeric(15,3) not null check(balance>=0),
  reason text not null check(length(trim(reason)) between 1 and 250),
  actor uuid not null, created_at timestamptz not null default now(),
  foreign key(garage_id,part_id) references public.spare_parts(garage_id,id),
  foreign key(garage_id,job_id) references public.jobs(garage_id,id)
);
create index on public.inventory_transactions(garage_id,created_at desc);
create index on public.inventory_transactions(garage_id,job_id);
create table public.garage_billing (
  garage_id uuid primary key references public.garages,
  contact text not null default '' check(length(contact)<=240),
  tax_bps integer not null default 0 check(tax_bps between 0 and 10000)
);
create table public.job_discounts (
  garage_id uuid not null, job_id uuid primary key, discount_paise bigint not null check(discount_paise between 0 and 10000000000),
  foreign key(garage_id,job_id) references public.jobs(garage_id,id)
);
alter table public.invoices add unique(garage_id,id);
create table public.invoice_items (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null, invoice_id uuid not null,
  entry_id uuid not null, name text not null, category text not null, unit text not null,
  quantity numeric not null check(quantity>0), unit_paise bigint not null check(unit_paise>=0),
  line_paise bigint not null check(line_paise>=0), unique(invoice_id,entry_id),
  foreign key(garage_id,invoice_id) references public.invoices(garage_id,id)
);
create table public.payments (
  id uuid primary key default gen_random_uuid(), garage_id uuid not null, invoice_id uuid not null,
  amount_paise bigint not null check(amount_paise between 1 and 9999999999999),
  method text not null check(method in ('Cash','UPI','Card','Bank transfer','Other')),
  status text not null check(status in ('pending','completed','reversed')),
  reference text not null default '' check(length(reference)<=120),
  created_by uuid not null, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  foreign key(garage_id,invoice_id) references public.invoices(garage_id,id)
);
create index on public.payments(garage_id,invoice_id);

do $$
declare t text;
begin
  foreach t in array array['spare_parts','inventory_transactions','garage_billing','job_discounts','payments','invoice_items'] loop
    execute format('alter table public.%I enable row level security',t);
    execute format('revoke all on public.%I from anon,authenticated,public',t);
    execute format('grant select on public.%I to authenticated',t);
    execute format('create policy owner_read on public.%I for select to authenticated using (garage_id in (select garage_id from public.garage_members where user_id=auth.uid() and role=''owner''))',t);
  end loop;
end $$;

create function billbol_private.move_stock(g uuid,p uuid,q numeric,why text,j uuid,e uuid)
returns void language plpgsql security definer set search_path='' as $$
declare bal numeric;
begin
  if q=0 then return; end if;
  update public.spare_parts set quantity=quantity+q,updated_at=now()
    where garage_id=g and id=p and quantity+q>=0 returning quantity into bal;
  if not found then raise exception 'Insufficient stock or unknown part'; end if;
  insert into public.inventory_transactions(garage_id,part_id,job_id,entry_id,delta,balance,reason,actor)
    values(g,p,j,e,q,bal,why,auth.uid());
end $$;

-- A confirmed entry is the consumption boundary. Repricing cannot deduct stock twice.
create function billbol_private.consume_fitted_parts() returns trigger
language plpgsql security definer set search_path='' as $$
declare old_qty numeric:=0; new_qty numeric:=0; part public.spare_parts%rowtype;
begin
  if tg_op<>'INSERT' and old.spare_part_id is not null and old.completed then old_qty:=old.quantity; end if;
  if tg_op='DELETE' then
    if old_qty<>0 then perform billbol_private.move_stock(old.garage_id,old.spare_part_id,old_qty,'Confirmed repair removed',old.job_id,old.id); end if;
    return old;
  end if;
  if new.category='Part' then
    if new.spare_part_id is null and (tg_op='INSERT' or not old.completed) then
      select * into part from public.spare_parts where garage_id=new.garage_id and lower(trim(name))=lower(trim(new.name));
      new.spare_part_id:=part.id;
    elsif new.spare_part_id is not null then
      select * into part from public.spare_parts where garage_id=new.garage_id and id=new.spare_part_id;
    end if;
    if part.id is not null and lower(trim(part.unit))<>lower(trim(new.unit)) then
      raise exception 'Unit mismatch for %. Use the stock unit %.',part.name,part.unit;
    end if;
  end if;
  if new.spare_part_id is not null and new.completed then new_qty:=new.quantity; end if;
  if old_qty<>new_qty then
    perform billbol_private.move_stock(new.garage_id,new.spare_part_id,old_qty-new_qty,'Confirmed repair quantity',new.job_id,new.id);
  end if;
  return new;
end $$;
create trigger consume_confirmed_part before insert or update or delete on public.job_entries
for each row execute function billbol_private.consume_fitted_parts();

create function billbol_private.price_invoice() returns trigger language plpgsql security definer set search_path='' as $$
declare subtotal bigint:=new.total_paise; discount bigint; rate integer; tax bigint; contact_line text;
begin
  select discount_paise into discount from public.job_discounts where garage_id=new.garage_id and job_id=new.job_id;
  select tax_bps,contact into rate,contact_line from public.garage_billing where garage_id=new.garage_id;
  discount:=coalesce(discount,0); rate:=coalesce(rate,0);
  if discount>subtotal then raise exception 'Discount exceeds the confirmed subtotal'; end if;
  tax:=round((subtotal-discount)::numeric*rate/10000);
  new.total_paise:=subtotal-discount+tax;
  new.snapshot:=new.snapshot||jsonb_build_object('subtotal_paise',subtotal,'discount_paise',discount,
    'tax_bps',rate,'tax_paise',tax,'total_paise',new.total_paise,'garage_contact',coalesce(contact_line,''));
  return new;
end $$;
create trigger calculate_final_amount before insert on public.invoices for each row execute function billbol_private.price_invoice();

create function billbol_private.snapshot_invoice_items() returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.invoice_items(garage_id,invoice_id,entry_id,name,category,unit,quantity,unit_paise,line_paise)
    select new.garage_id,new.id,x.id,x.name,x.category,x.unit,x.quantity,x.unit_paise,x.line_paise
    from jsonb_to_recordset(new.snapshot->'items') x(id uuid,name text,category text,unit text,quantity numeric,unit_paise bigint,line_paise bigint);
  return new;
end $$;
create trigger snapshot_receipt after insert on public.invoices for each row execute function billbol_private.snapshot_invoice_items();
insert into public.invoice_items(garage_id,invoice_id,entry_id,name,category,unit,quantity,unit_paise,line_paise)
select i.garage_id,i.id,x.id,x.name,x.category,x.unit,x.quantity,x.unit_paise,x.line_paise
from public.invoices i cross join lateral jsonb_to_recordset(i.snapshot->'items') x(id uuid,name text,category text,unit text,quantity numeric,unit_paise bigint,line_paise bigint);

create function billbol_private.prevent_paid_void() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.voided_at is not null and old.voided_at is null and exists(select 1 from public.payments where invoice_id=new.id and status<>'reversed') then
    raise exception 'Reverse recorded payments before voiding this invoice'; end if;
  return new;
end $$;
create trigger check_payments before update of voided_at on public.invoices for each row execute function billbol_private.prevent_paid_void();

create function public.billbol_finance_action(p_garage uuid,p_action text,p_data jsonb,p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid:=auth.uid(); previous billbol_private.requests%rowtype;
  job public.jobs%rowtype; inv public.invoices%rowtype; payment public.payments%rowtype; part public.spare_parts%rowtype;
  q numeric; prior_paid bigint; output jsonb; before_value jsonb; calls_this_minute integer;
begin
  if not exists(select 1 from public.garage_members where garage_id=p_garage and user_id=actor_id and role='owner' for share)
    then raise insufficient_privilege; end if;
  if p_key is null or p_data is null or jsonb_typeof(p_data)<>'object' or octet_length(p_data::text)>4096 then raise exception 'Invalid finance request'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_garage::text||actor_id::text||p_key::text,0));
  select * into previous from billbol_private.requests where garage_id=p_garage and actor=actor_id and request_key=p_key;
  if found then
    if previous.request<>jsonb_build_array('finance:'||p_action,p_data) then raise exception 'Request key reused'; end if;
    return previous.response;
  end if;
  insert into billbol_private.rate_limits as lim values(actor_id,'finance',date_trunc('minute',now()),1)
    on conflict(actor,purpose) do update set bucket=excluded.bucket,
      calls=case when lim.bucket=excluded.bucket then lim.calls+1 else 1 end returning calls into calls_this_minute;
  if calls_this_minute>90 then raise exception 'Too many finance changes. Try again in a minute.'; end if;
  if p_action='part' then
    if scale((p_data->>'reorder')::numeric)>3 then raise exception 'Use up to three decimal places for quantities'; end if;
    if p_data ? 'id' then
      select * into strict part from public.spare_parts where garage_id=p_garage and id=(p_data->>'id')::uuid for update;
      before_value:=to_jsonb(part);
      update public.spare_parts set purchase_paise=(p_data->>'purchase')::bigint,selling_paise=(p_data->>'selling')::bigint,
        reorder_level=(p_data->>'reorder')::numeric,updated_at=now() where id=part.id returning * into part;
    else
      insert into public.spare_parts(garage_id,name,unit,reorder_level,purchase_paise,selling_paise) values
        (p_garage,trim(p_data->>'name'),trim(p_data->>'unit'),(p_data->>'reorder')::numeric,(p_data->>'purchase')::bigint,(p_data->>'selling')::bigint)
        returning * into part;
    end if;
    output:=to_jsonb(part);
  elsif p_action='stock' then
    q:=(p_data->>'delta')::numeric;
    if q is null or q=0 or scale(q)>3 or abs(q)>1000000 then raise exception 'Invalid stock quantity'; end if;
    perform billbol_private.move_stock(p_garage,(p_data->>'id')::uuid,q,trim(p_data->>'reason'),null,null);
    output:=jsonb_build_object('id',p_data->>'id','delta',q);
  elsif p_action='billing' then
    select to_jsonb(b) into before_value from public.garage_billing b where garage_id=p_garage;
    insert into public.garage_billing(garage_id,contact,tax_bps) values(p_garage,trim(p_data->>'contact'),(p_data->>'taxBps')::integer)
      on conflict(garage_id) do update set contact=excluded.contact,tax_bps=excluded.tax_bps;
    output:=p_data;
  elsif p_action='discount' then
    select * into strict job from public.jobs where garage_id=p_garage and id=(p_data->>'jobId')::uuid for update;
    if exists(select 1 from public.invoices where job_id=job.id and voided_at is null) then raise exception 'Issued invoice is locked'; end if;
    select to_jsonb(d) into before_value from public.job_discounts d where job_id=job.id;
    insert into public.job_discounts(garage_id,job_id,discount_paise) values(p_garage,job.id,(p_data->>'discount')::bigint)
      on conflict(job_id) do update set discount_paise=excluded.discount_paise;
    output:=p_data;
  elsif p_action in ('payment','settle','reverse') then
    select * into strict inv from public.invoices where garage_id=p_garage and id=(p_data->>'invoiceId')::uuid for update;
    if inv.voided_at is not null then raise exception 'Invoice was voided'; end if;
    if p_action='payment' then
      select coalesce(sum(amount_paise),0) into prior_paid from public.payments where invoice_id=inv.id and status<>'reversed';
      if (p_data->>'amount')::bigint>inv.total_paise-prior_paid then raise exception 'Payment exceeds the unallocated balance'; end if;
      if (p_data->>'status') not in ('pending','completed') then raise exception 'Invalid payment status'; end if;
      insert into public.payments(garage_id,invoice_id,amount_paise,method,status,reference,created_by)
        values(p_garage,inv.id,(p_data->>'amount')::bigint,p_data->>'method',p_data->>'status',coalesce(trim(p_data->>'reference'),''),actor_id)
        returning * into payment;
    else
      select * into strict payment from public.payments where garage_id=p_garage and invoice_id=inv.id and id=(p_data->>'id')::uuid for update;
      before_value:=to_jsonb(payment);
      if p_action='settle' and payment.status<>'pending' then raise exception 'Only pending payments can be marked received'; end if;
      if p_action='reverse' and (payment.status='reversed' or length(trim(coalesce(p_data->>'reason',''))) not between 1 and 250)
        then raise exception 'Enter a reason for reversing this payment'; end if;
      update public.payments set status=case when p_action='settle' then 'completed' else 'reversed' end,updated_at=now()
        where id=payment.id returning * into payment;
    end if;
    output:=to_jsonb(payment);
  else raise exception 'Unknown finance action'; end if;
  insert into public.audit_events(garage_id,job_id,actor,action,before_value,after_value)
    values(p_garage,coalesce(job.id,inv.job_id),actor_id,'finance:'||p_action,before_value,output||jsonb_build_object('reason',p_data->>'reason'));
  insert into billbol_private.requests(garage_id,actor,request_key,request,response) values
    (p_garage,actor_id,p_key,jsonb_build_array('finance:'||p_action,p_data),output);
  return output;
end $$;
revoke all on function public.billbol_finance_action(uuid,text,jsonb,uuid) from public,anon;
grant execute on function public.billbol_finance_action(uuid,text,jsonb,uuid) to authenticated;
revoke all on all functions in schema billbol_private from public,anon,authenticated;
commit;
