begin;

-- 1. Structured garage profile & invoice settings on public.garage_billing
alter table public.garage_billing
  add column if not exists business_category text not null default 'Two-wheeler workshop' check(length(trim(business_category)) between 1 and 80),
  add column if not exists address_line1 text not null default '' check(length(address_line1) <= 120),
  add column if not exists address_line2 text not null default '' check(length(address_line2) <= 120),
  add column if not exists city text not null default '' check(length(city) <= 80),
  add column if not exists state text not null default '' check(length(state) <= 80),
  add column if not exists pin_code text not null default '' check(pin_code = '' or pin_code ~ '^[1-9][0-9]{5}$'),
  add column if not exists country text not null default 'India' check(length(country) <= 80),
  add column if not exists phone text not null default '' check(phone = '' or phone ~ '^[6-9][0-9]{9}$'),
  add column if not exists email text not null default '' check(email = '' or (length(email) <= 254 and email ~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')),
  add column if not exists gstin text not null default '' check(gstin = '' or gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$'),
  add column if not exists invoice_prefix text not null default 'BB-' check(length(trim(invoice_prefix)) between 1 and 12),
  add column if not exists invoice_notes text not null default '' check(length(invoice_notes) <= 240);

-- 2. Update billbol_finance_action to persist structured garage profile & garage name (owner-only)
create or replace function public.billbol_finance_action(p_garage uuid, p_action text, p_data jsonb, p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid := auth.uid(); previous billbol_private.requests%rowtype;
  job public.jobs%rowtype; inv public.invoices%rowtype; payment public.payments%rowtype; part public.spare_parts%rowtype;
  q numeric; prior_paid bigint; output jsonb; before_value jsonb; calls_this_minute integer;
  v_garage_name text;
  v_cat text; v_addr1 text; v_addr2 text; v_city text; v_state text; v_pin text; v_country text;
  v_phone text; v_email text; v_gstin text; v_prefix text; v_notes text; v_contact text;
begin
  if not exists(select 1 from public.garage_members where garage_id = p_garage and user_id = actor_id and role = 'owner' for share)
    then raise insufficient_privilege; end if;
  if p_key is null or p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 4096 then
    raise exception 'Invalid finance request';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_garage::text || actor_id::text || p_key::text, 0));
  select * into previous from billbol_private.requests where garage_id = p_garage and actor = actor_id and request_key = p_key;
  if found then
    if previous.request <> jsonb_build_array('finance:' || p_action, p_data) then raise exception 'Request key reused'; end if;
    return previous.response;
  end if;
  insert into billbol_private.rate_limits as lim values(actor_id, 'finance', date_trunc('minute', now()), 1)
    on conflict(actor, purpose) do update set bucket = excluded.bucket,
      calls = case when lim.bucket = excluded.bucket then lim.calls + 1 else 1 end returning calls into calls_this_minute;
  if calls_this_minute > 90 then raise exception 'Too many finance changes. Try again in a minute.'; end if;

  if p_action = 'part' then
    if scale((p_data->>'reorder')::numeric) > 3 then raise exception 'Use up to three decimal places for quantities'; end if;
    if p_data ? 'id' then
      select * into strict part from public.spare_parts where garage_id = p_garage and id = (p_data->>'id')::uuid for update;
      before_value := to_jsonb(part);
      update public.spare_parts
      set purchase_paise = (p_data->>'purchase')::bigint,
          selling_paise = (p_data->>'selling')::bigint,
          reorder_level = (p_data->>'reorder')::numeric,
          compatibility_note = coalesce(trim(p_data->>'compatibilityNote'), compatibility_note),
          active = coalesce((p_data->>'active')::boolean, active),
          updated_at = now()
      where id = part.id returning * into part;
      update public.garage_price_list
      set unit_paise = part.selling_paise,
          updated_by = actor_id,
          updated_at = now()
      where garage_id = p_garage and (spare_part_id = part.id or (category = 'Part' and lower(trim(name)) = lower(trim(part.name))));
    else
      insert into public.spare_parts(garage_id, name, unit, reorder_level, purchase_paise, selling_paise, compatibility_note)
      values(
        p_garage,
        trim(p_data->>'name'),
        trim(p_data->>'unit'),
        (p_data->>'reorder')::numeric,
        (p_data->>'purchase')::bigint,
        (p_data->>'selling')::bigint,
        coalesce(trim(p_data->>'compatibilityNote'), '')
      )
      returning * into part;
    end if;
    output := to_jsonb(part);
  elsif p_action = 'archive_part' then
    select * into strict part from public.spare_parts where garage_id = p_garage and id = (p_data->>'id')::uuid for update;
    before_value := to_jsonb(part);
    update public.spare_parts set active = coalesce((p_data->>'active')::boolean, false), updated_at = now()
    where id = part.id returning * into part;
    update public.garage_price_list set active = part.active, updated_by = actor_id, updated_at = now()
    where garage_id = p_garage and spare_part_id = part.id;
    output := to_jsonb(part);
  elsif p_action = 'stock' then
    q := (p_data->>'delta')::numeric;
    if q is null or q = 0 or scale(q) > 3 or abs(q) > 1000000 then raise exception 'Invalid stock quantity'; end if;
    perform billbol_private.move_stock(p_garage, (p_data->>'id')::uuid, q, trim(p_data->>'reason'), null, null);
    output := jsonb_build_object('id', p_data->>'id', 'delta', q);
  elsif p_action = 'billing' then
    select to_jsonb(b) into before_value from public.garage_billing b where garage_id = p_garage;
    v_garage_name := nullif(trim(coalesce(p_data->>'garageName', '')), '');
    if v_garage_name is not null then
      if length(v_garage_name) > 100 then raise exception 'Garage name must be 100 characters or fewer'; end if;
      update public.garages set name = v_garage_name where id = p_garage;
    end if;

    v_cat := coalesce(nullif(trim(coalesce(p_data->>'businessCategory', '')), ''), 'Two-wheeler workshop');
    v_addr1 := trim(coalesce(p_data->>'addressLine1', ''));
    v_addr2 := trim(coalesce(p_data->>'addressLine2', ''));
    v_city := trim(coalesce(p_data->>'city', ''));
    v_state := trim(coalesce(p_data->>'state', ''));
    v_pin := trim(coalesce(p_data->>'pinCode', ''));
    v_country := coalesce(nullif(trim(coalesce(p_data->>'country', '')), ''), 'India');
    v_phone := regexp_replace(trim(coalesce(p_data->>'phone', '')), '^\+91[ -]?|[ -]', '', 'g');
    v_email := lower(trim(coalesce(p_data->>'email', '')));
    v_gstin := upper(trim(coalesce(p_data->>'gstin', '')));
    v_prefix := coalesce(nullif(trim(coalesce(p_data->>'invoicePrefix', '')), ''), 'BB-');
    v_notes := trim(coalesce(p_data->>'invoiceNotes', ''));

    if v_pin <> '' and v_pin !~ '^[1-9][0-9]{5}$' then raise exception 'Enter a valid 6-digit Indian PIN code'; end if;
    if v_phone <> '' and v_phone !~ '^[6-9][0-9]{9}$' then raise exception 'Enter a valid 10-digit Indian mobile number'; end if;
    if v_email <> '' and v_email !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then raise exception 'Enter a valid business email address'; end if;
    if v_gstin <> '' and v_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$' then raise exception 'Enter a valid 15-character GSTIN'; end if;

    v_contact := nullif(trim(coalesce(p_data->>'contact', '')), '');
    if v_contact is null then
      v_contact := left(array_to_string(array_remove(array[
        nullif(array_to_string(array_remove(array[nullif(v_addr1, ''), nullif(v_addr2, '')], null), ', '), ''),
        nullif(array_to_string(array_remove(array[nullif(v_city, ''), nullif(v_state, ''), nullif(v_pin, '')], null), ', '), ''),
        case when v_phone <> '' then 'Ph: ' || v_phone else null end,
        case when v_email <> '' then v_email else null end,
        case when v_gstin <> '' then 'GSTIN: ' || v_gstin else null end
      ], null), ' · '), 240);
    end if;

    insert into public.garage_billing(
      garage_id, contact, tax_bps, business_category, address_line1, address_line2,
      city, state, pin_code, country, phone, email, gstin, invoice_prefix, invoice_notes
    )
    values(
      p_garage, coalesce(v_contact, ''), (p_data->>'taxBps')::integer, v_cat, v_addr1, v_addr2,
      v_city, v_state, v_pin, v_country, v_phone, v_email, v_gstin, v_prefix, v_notes
    )
    on conflict(garage_id) do update set
      contact = excluded.contact,
      tax_bps = excluded.tax_bps,
      business_category = excluded.business_category,
      address_line1 = excluded.address_line1,
      address_line2 = excluded.address_line2,
      city = excluded.city,
      state = excluded.state,
      pin_code = excluded.pin_code,
      country = excluded.country,
      phone = excluded.phone,
      email = excluded.email,
      gstin = excluded.gstin,
      invoice_prefix = excluded.invoice_prefix,
      invoice_notes = excluded.invoice_notes;
    output := p_data || jsonb_build_object('contact', coalesce(v_contact, ''));
  elsif p_action = 'discount' then
    select * into strict job from public.jobs where garage_id = p_garage and id = (p_data->>'jobId')::uuid for update;
    if exists(select 1 from public.invoices where job_id = job.id and voided_at is null) then raise exception 'Issued invoice is locked'; end if;
    select to_jsonb(d) into before_value from public.job_discounts d where job_id = job.id;
    insert into public.job_discounts(garage_id, job_id, discount_paise) values(p_garage, job.id, (p_data->>'discount')::bigint)
      on conflict(job_id) do update set discount_paise = excluded.discount_paise;
    output := p_data;
  elsif p_action in ('payment', 'settle', 'reverse') then
    select * into strict inv from public.invoices where garage_id = p_garage and id = (p_data->>'invoiceId')::uuid for update;
    if inv.voided_at is not null then raise exception 'Invoice was voided'; end if;
    if p_action = 'payment' then
      select coalesce(sum(amount_paise), 0) into prior_paid from public.payments where invoice_id = inv.id and status <> 'reversed';
      if (p_data->>'amount')::bigint > inv.total_paise - prior_paid then raise exception 'Payment exceeds the unallocated balance'; end if;
      if (p_data->>'status') not in ('pending', 'completed') then raise exception 'Invalid payment status'; end if;
      insert into public.payments(garage_id, invoice_id, amount_paise, method, status, reference, created_by)
        values(p_garage, inv.id, (p_data->>'amount')::bigint, p_data->>'method', p_data->>'status', coalesce(trim(p_data->>'reference'), ''), actor_id)
        returning * into payment;
    else
      select * into strict payment from public.payments where garage_id = p_garage and invoice_id = inv.id and id = (p_data->>'id')::uuid for update;
      before_value := to_jsonb(payment);
      if p_action = 'settle' and payment.status <> 'pending' then raise exception 'Only pending payments can be marked received'; end if;
      if p_action = 'reverse' and (payment.status = 'reversed' or length(trim(coalesce(p_data->>'reason', ''))) not between 1 and 250)
        then raise exception 'Enter a reason for reversing this payment'; end if;
      update public.payments set status = case when p_action = 'settle' then 'completed' else 'reversed' end, updated_at = now()
        where id = payment.id returning * into payment;
    end if;
    output := to_jsonb(payment);
  else
    raise exception 'Unknown finance action';
  end if;

  insert into public.audit_events(garage_id, job_id, actor, action, before_value, after_value)
    values(p_garage, coalesce(job.id, inv.job_id), actor_id, 'finance:' || p_action, before_value, output || jsonb_build_object('reason', p_data->>'reason'));
  insert into billbol_private.requests(garage_id, actor, request_key, request, response) values
    (p_garage, actor_id, p_key, jsonb_build_array('finance:' || p_action, p_data), output);
  return output;
end $$;

-- 3. Owner-only, idempotent bulk stock setup RPC
create or replace function public.billbol_bulk_init_stock(p_garage uuid, p_items jsonb, p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid := auth.uid();
  previous billbol_private.requests%rowtype;
  row_data jsonb;
  v_part_id uuid;
  v_target_qty numeric;
  v_reason text;
  part public.spare_parts%rowtype;
  v_delta numeric;
  v_updated integer := 0;
  v_skipped integer := 0;
  output jsonb;
begin
  if not exists(select 1 from public.garage_members where garage_id = p_garage and user_id = actor_id and role = 'owner' for share) then
    raise insufficient_privilege;
  end if;
  if p_key is null or p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 100
     or octet_length(p_items::text) > 32768 then
    raise exception 'Invalid bulk stock request';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_garage::text || actor_id::text || p_key::text, 0));
  select * into previous from billbol_private.requests where garage_id = p_garage and actor = actor_id and request_key = p_key;
  if found then
    if previous.request <> jsonb_build_array('bulk_stock_init', p_items) then
      raise exception 'Request key reused';
    end if;
    return previous.response;
  end if;

  for row_data in select value from jsonb_array_elements(p_items) loop
    v_part_id := (row_data->>'id')::uuid;
    v_target_qty := (row_data->>'quantity')::numeric;
    v_reason := coalesce(nullif(trim(coalesce(row_data->>'reason', '')), ''), 'Opening stock (bulk setup)');

    if v_target_qty is null or v_target_qty < 0 or v_target_qty > 1000000 or scale(v_target_qty) > 3 then
      raise exception 'Invalid stock quantity';
    end if;

    select * into strict part from public.spare_parts where garage_id = p_garage and id = v_part_id for update;
    v_delta := v_target_qty - part.quantity;
    if v_delta <> 0 then
      perform billbol_private.move_stock(p_garage, part.id, v_delta, v_reason, null, null);
      v_updated := v_updated + 1;
    else
      v_skipped := v_skipped + 1;
    end if;
  end loop;

  output := jsonb_build_object('updated', v_updated, 'skipped', v_skipped);

  insert into public.audit_events(garage_id, actor, action, after_value)
  values(p_garage, actor_id, 'finance:bulk_stock_init', output);

  insert into billbol_private.requests(garage_id, actor, request_key, request, response)
  values(p_garage, actor_id, p_key, jsonb_build_array('bulk_stock_init', p_items), output);

  return output;
end $$;

revoke all on function public.billbol_bulk_init_stock(uuid, jsonb, uuid) from public, anon;
grant execute on function public.billbol_bulk_init_stock(uuid, jsonb, uuid) to authenticated;

commit;
