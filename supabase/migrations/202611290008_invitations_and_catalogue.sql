begin;

-- 1. Extend employee_invitations for smart email + 6-digit code onboarding (24h expiry)
alter table public.employee_invitations
  add column if not exists mechanic_name text check(mechanic_name is null or length(trim(mechanic_name)) between 1 and 80),
  add column if not exists role text not null default 'mechanic' check(role in ('mechanic')),
  add column if not exists code_hash bytea,
  add column if not exists code_attempts integer not null default 0 check(code_attempts >= 0),
  add column if not exists last_attempt_at timestamptz;

alter table public.employee_invitations
  alter column expires_at set default now() + interval '24 hours';

create index if not exists employee_invitations_active_email_idx
  on public.employee_invitations(lower(email), expires_at)
  where redeemed_at is null and revoked_at is null;

-- Helper: generate a 6-digit numeric code using built-in sha256 + gen_random_uuid (no extensions needed)
create or replace function billbol_private.random_six_digit_code() returns text
language sql volatile set search_path='' as $$
  select lpad((
    (
      (get_byte(sha256(convert_to(gen_random_uuid()::text || ':' || clock_timestamp()::text, 'UTF8')), 0)::bigint << 24) +
      (get_byte(sha256(convert_to(gen_random_uuid()::text || ':' || clock_timestamp()::text, 'UTF8')), 1)::bigint << 16) +
      (get_byte(sha256(convert_to(gen_random_uuid()::text || ':' || clock_timestamp()::text, 'UTF8')), 2)::bigint << 8) +
      get_byte(sha256(convert_to(gen_random_uuid()::text || ':' || clock_timestamp()::text, 'UTF8')), 3)::bigint
    ) % 1000000
  )::text, 6, '0')
$$;

-- 2. Extend spare_parts and garage_price_list for starter catalogue & inventory synchronization
alter table public.spare_parts
  add column if not exists active boolean not null default true,
  add column if not exists compatibility_note text not null default '' check(length(compatibility_note) <= 240);

alter table public.garage_price_list
  add column if not exists unit text not null default 'unit' check(length(trim(unit)) between 1 and 24),
  add column if not exists spare_part_id uuid,
  add column if not exists compatibility_note text not null default '' check(length(compatibility_note) <= 240);

alter table public.garage_price_list
  drop constraint if exists garage_price_list_spare_part_fk,
  add constraint garage_price_list_spare_part_fk
    foreign key(garage_id, spare_part_id) references public.spare_parts(garage_id, id);

create index if not exists garage_price_list_spare_part_idx
  on public.garage_price_list(garage_id, spare_part_id)
  where spare_part_id is not null;

-- 3. Update billbol_account with smart invitations, 6-digit code join, rate limiting, resend, and safe errors
create or replace function public.billbol_account(p_action text, p_data jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid := auth.uid();
  garage_key uuid;
  garage_name text;
  email_value text;
  verified boolean;
  name_value text;
  invite public.employee_invitations;
  old_invite public.employee_invitations;
  token text;
  code text;
  member_id uuid;
  members jsonb;
  invites jsonb;
  bucket_at timestamptz := date_trunc('minute', now());
  code_bucket timestamptz := to_timestamp(floor(extract(epoch from now()) / 900) * 900);
  used integer;
  code_used integer;
  owner_count integer;
  matched_invite public.employee_invitations;
  rec public.employee_invitations;
  has_active_invite boolean := false;
begin
  if actor_id is null then raise insufficient_privilege; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or octet_length(p_data::text) > 4000 then
    raise exception 'Invalid account request';
  end if;

  select lower(email), email_confirmed_at is not null into email_value, verified
  from auth.users where id = actor_id;
  if verified is distinct from true then
    raise exception 'Confirm your email address first';
  end if;

  insert into billbol_private.rate_limits as lim values(actor_id, 'account', bucket_at, 1)
  on conflict(actor, purpose) do update set
    bucket = excluded.bucket,
    calls = case when lim.bucket = excluded.bucket then least(lim.calls + 1, 41) else 1 end
  returning calls into used;
  if used > 40 then raise exception 'Account request limit reached'; end if;

  if p_action in ('create_garage', 'join', 'join_code', 'preview_invite') then
    if p_action = 'preview_invite' then
      token := trim(coalesce(p_data->>'token', ''));
      if length(token) <> 64 or token !~ '^[a-fA-F0-9]{64}$' then
        raise exception 'Invitation link is malformed. Ask your garage owner for a fresh link.';
      end if;
      token := lower(token);
      select * into invite from public.employee_invitations
      where token_hash = sha256(convert_to(token, 'UTF8'));
      if not found then
        raise exception 'Invitation not found or no longer valid.';
      end if;
      select g.name into garage_name from public.garages g where g.id = invite.garage_id;
      return jsonb_build_object(
        'garageName', case when lower(invite.email) = email_value then garage_name else null end,
        'mechanicName', case when lower(invite.email) = email_value then invite.mechanic_name else null end,
        'emailMatch', lower(invite.email) = email_value,
        'role', invite.role,
        'expiresAt', invite.expires_at,
        'status', case
          when invite.revoked_at is not null then 'revoked'
          when invite.redeemed_at is not null then 'redeemed'
          when invite.expires_at <= now() then 'expired'
          else 'pending'
        end
      );
    end if;

    name_value := nullif(trim(coalesce(p_data->>'displayName', '')), '');
    if name_value is not null then
      if length(name_value) > 80 then raise exception 'Name must be 80 characters or fewer'; end if;
      insert into public.profiles(user_id, display_name) values(actor_id, name_value)
      on conflict(user_id) do update set display_name = excluded.display_name;
    end if;

    if p_action = 'create_garage' then
      if name_value is null then raise exception 'Enter your name'; end if;
      perform pg_advisory_xact_lock(hashtextextended(actor_id::text, 0));
      select g.id into garage_key from public.garages g
      join public.garage_members m on g.id = m.garage_id
      where m.user_id = actor_id and m.role = 'owner' and lower(g.name) = lower(trim(p_data->>'name'));
      if garage_key is not null then return jsonb_build_object('garageId', garage_key); end if;
      insert into public.garages(name) values(trim(p_data->>'name')) returning id into garage_key;
      insert into public.garage_members values(garage_key, actor_id, 'owner');

    elsif p_action = 'join' then
      token := trim(coalesce(p_data->>'token', ''));
      if length(token) <> 64 or token !~ '^[a-fA-F0-9]{64}$' then
        raise exception 'Invitation link is malformed. Ask your garage owner for a fresh link.';
      end if;
      token := lower(token);
      select * into invite from public.employee_invitations
      where token_hash = sha256(convert_to(token, 'UTF8'))
      for update;
      if not found then
        raise exception 'Invitation not found or no longer valid.';
      end if;
      if invite.revoked_at is not null then
        raise exception 'This invitation was revoked. Ask your garage owner for a new invitation.';
      end if;
      if invite.redeemed_at is not null then
        raise exception 'This invitation has already been accepted.';
      end if;
      if invite.expires_at <= now() then
        raise exception 'This invitation has expired. Ask your garage owner to resend it.';
      end if;
      if lower(invite.email) <> email_value then
        raise exception 'Sign in with the invited email address to accept this invitation.';
      end if;

      garage_key := invite.garage_id;
      if name_value is null and invite.mechanic_name is not null then
        insert into public.profiles(user_id, display_name) values(actor_id, invite.mechanic_name)
        on conflict(user_id) do nothing;
      end if;
      insert into public.garage_members values(garage_key, actor_id, 'mechanic') on conflict do nothing;
      update public.employee_invitations set redeemed_at = now() where id = invite.id;

    else -- join_code
      insert into billbol_private.rate_limits as lim values(actor_id, 'invite-code', code_bucket, 1)
      on conflict(actor, purpose) do update set
        bucket = excluded.bucket,
        calls = case when lim.bucket = excluded.bucket then least(lim.calls + 1, 6) else 1 end
      returning calls into code_used;
      if code_used > 5 then
        raise exception 'Too many code verification attempts. Wait 15 minutes or use your email invitation link.';
      end if;

      code := trim(coalesce(p_data->>'code', ''));
      if code !~ '^[0-9]{6}$' then
        raise exception 'Enter a valid 6-digit numeric invitation code.';
      end if;

      perform pg_advisory_xact_lock(hashtextextended('invite-code:' || email_value, 0));

      for rec in
        select * from public.employee_invitations
        where lower(email) = email_value
          and redeemed_at is null
          and revoked_at is null
          and expires_at > now()
        order by created_at desc
        for update
      loop
        has_active_invite := true;
        if rec.code_hash is not null
          and rec.code_hash = sha256(convert_to(rec.garage_id::text || ':' || email_value || ':' || code, 'UTF8')) then
          matched_invite := rec;
          exit;
        end if;
      end loop;

      if not has_active_invite then
        raise exception 'No active invitation found for your email address. Ask your garage owner to invite you.';
      end if;

      if matched_invite.id is null then
        update public.employee_invitations
        set code_attempts = code_attempts + 1,
            last_attempt_at = now(),
            revoked_at = case when code_attempts + 1 >= 5 then now() else revoked_at end
        where lower(email) = email_value
          and redeemed_at is null
          and revoked_at is null
          and expires_at > now();
        if exists(
          select 1 from public.employee_invitations
          where lower(email) = email_value and revoked_at is not null and last_attempt_at >= now() - interval '2 seconds'
        ) then
          return jsonb_build_object(
            'ok', false,
            'error', 'Too many incorrect codes. This invitation has been locked; ask your garage owner to resend it.'
          );
        end if;
        return jsonb_build_object('ok', false, 'error', 'Incorrect 6-digit invitation code.');
      end if;

      invite := matched_invite;
      garage_key := invite.garage_id;
      if name_value is null and invite.mechanic_name is not null then
        insert into public.profiles(user_id, display_name) values(actor_id, invite.mechanic_name)
        on conflict(user_id) do nothing;
      end if;
      insert into public.garage_members values(garage_key, actor_id, 'mechanic') on conflict do nothing;
      update public.employee_invitations set redeemed_at = now() where id = invite.id;
    end if;

  else
    garage_key := (p_data->>'garageId')::uuid;
    perform 1 from public.garage_members where garage_id = garage_key and user_id = actor_id and role = 'owner' for share;
    if not found then raise insufficient_privilege; end if;
    select name into garage_name from public.garages where id = garage_key;

    if p_action = 'roster' then
      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', m.user_id,
            'name', coalesce(p.display_name, split_part(u.email, '@', 1)),
            'email', u.email,
            'role', m.role
          )
          order by m.role, coalesce(p.display_name, u.email)
        ),
        '[]'
      ) into members
      from public.garage_members m
      join auth.users u on u.id = m.user_id
      left join public.profiles p on p.user_id = m.user_id
      where m.garage_id = garage_key;

      select coalesce(
        jsonb_agg(
          jsonb_build_object(
            'id', i.id,
            'mechanic_name', coalesce(i.mechanic_name, split_part(i.email, '@', 1)),
            'email', i.email,
            'role', i.role,
            'created_at', i.created_at,
            'expires_at', i.expires_at,
            'status', case
              when i.revoked_at is not null then 'revoked'
              when i.expires_at <= now() then 'expired'
              else 'pending'
            end
          )
          order by i.created_at desc
        ),
        '[]'::jsonb
      ) into invites
      from public.employee_invitations i
      where i.garage_id = garage_key
        and i.redeemed_at is null
        and (i.revoked_at is null or i.created_at > now() - interval '7 days');

      return jsonb_build_object('members', members, 'invites', invites);

    elsif p_action = 'invite' then
      email_value := lower(trim(coalesce(p_data->>'email', '')));
      if email_value !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' then
        raise exception 'Enter a valid email address';
      end if;
      name_value := nullif(trim(coalesce(p_data->>'mechanicName', '')), '');
      if name_value is not null and length(name_value) > 80 then
        raise exception 'Mechanic name must be 80 characters or fewer';
      end if;

      if exists(
        select 1 from public.garage_members m join auth.users u on u.id = m.user_id
        where m.garage_id = garage_key and lower(u.email) = email_value
      ) then
        raise exception 'This email is already a member of your garage';
      end if;

      perform pg_advisory_xact_lock(hashtextextended(garage_key::text || email_value, 0));
      update public.employee_invitations
      set revoked_at = now()
      where garage_id = garage_key and lower(email) = email_value and redeemed_at is null and revoked_at is null;

      token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
      code := billbol_private.random_six_digit_code();
      insert into public.employee_invitations(
        garage_id, email, mechanic_name, role, token_hash, code_hash, created_by, expires_at
      )
      values(
        garage_key,
        email_value,
        name_value,
        'mechanic',
        sha256(convert_to(token, 'UTF8')),
        sha256(convert_to(garage_key::text || ':' || email_value || ':' || code, 'UTF8')),
        actor_id,
        now() + interval '24 hours'
      )
      returning * into invite;

    elsif p_action = 'resend_invite' then
      select * into old_invite from public.employee_invitations
      where garage_id = garage_key and id = (p_data->>'id')::uuid and redeemed_at is null
      for update;
      if not found then raise exception 'Invitation unavailable'; end if;

      email_value := lower(old_invite.email);
      name_value := coalesce(nullif(trim(coalesce(p_data->>'mechanicName', '')), ''), old_invite.mechanic_name);

      perform pg_advisory_xact_lock(hashtextextended(garage_key::text || email_value, 0));
      update public.employee_invitations
      set revoked_at = now()
      where garage_id = garage_key and lower(email) = email_value and redeemed_at is null and revoked_at is null;

      token := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
      code := billbol_private.random_six_digit_code();
      insert into public.employee_invitations(
        garage_id, email, mechanic_name, role, token_hash, code_hash, created_by, expires_at
      )
      values(
        garage_key,
        email_value,
        name_value,
        'mechanic',
        sha256(convert_to(token, 'UTF8')),
        sha256(convert_to(garage_key::text || ':' || email_value || ':' || code, 'UTF8')),
        actor_id,
        now() + interval '24 hours'
      )
      returning * into invite;

    elsif p_action = 'revoke_invite' then
      update public.employee_invitations
      set revoked_at = now()
      where garage_id = garage_key and id = (p_data->>'id')::uuid and redeemed_at is null and revoked_at is null;
      if not found then raise exception 'Invitation unavailable'; end if;

    elsif p_action = 'remove_mechanic' then
      member_id := (p_data->>'id')::uuid;
      select count(*) into owner_count from public.garage_members where garage_id = garage_key and role = 'owner';
      if exists(select 1 from public.garage_members where garage_id = garage_key and user_id = member_id and role = 'owner') and owner_count <= 1 then
        raise exception 'Cannot remove the last authorized garage owner';
      end if;
      delete from public.garage_members where garage_id = garage_key and user_id = member_id and role = 'mechanic';
      if not found then raise exception 'Mechanic unavailable'; end if;
      update public.jobs
      set assigned_to = null, mechanic = 'Unassigned', version = version + 1, updated_at = now()
      where garage_id = garage_key and assigned_to = member_id and status <> 'invoiced';

    else
      raise exception 'Unknown account action';
    end if;
  end if;

  insert into public.audit_events(garage_id, actor, action, after_value)
  values(
    garage_key,
    actor_id,
    p_action,
    jsonb_strip_nulls(jsonb_build_object('target', coalesce(p_data->>'id', invite.id::text)))
  );

  return jsonb_strip_nulls(jsonb_build_object(
    'garageId', garage_key,
    'garageName', garage_name,
    'inviteId', case when p_action in ('invite', 'resend_invite') then invite.id end,
    'mechanicName', case when p_action in ('invite', 'resend_invite') then invite.mechanic_name end,
    'email', case when p_action in ('invite', 'resend_invite') then invite.email end,
    'role', case when p_action in ('invite', 'resend_invite') then invite.role end,
    'token', case when p_action in ('invite', 'resend_invite') then token end,
    'code', case when p_action in ('invite', 'resend_invite') then code end,
    'expires', case when p_action in ('invite', 'resend_invite') then invite.expires_at end
  ));
end $$;

-- 4. Update billbol_finance_action to support archiving spare parts and syncing selling price with garage_price_list
create or replace function public.billbol_finance_action(p_garage uuid, p_action text, p_data jsonb, p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid := auth.uid(); previous billbol_private.requests%rowtype;
  job public.jobs%rowtype; inv public.invoices%rowtype; payment public.payments%rowtype; part public.spare_parts%rowtype;
  q numeric; prior_paid bigint; output jsonb; before_value jsonb; calls_this_minute integer;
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
    insert into public.garage_billing(garage_id, contact, tax_bps) values(p_garage, trim(p_data->>'contact'), (p_data->>'taxBps')::integer)
      on conflict(garage_id) do update set contact = excluded.contact, tax_bps = excluded.tax_bps;
    output := p_data;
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

-- 5. Transactional, idempotent, owner-only starter catalogue import RPC
create or replace function public.billbol_import_catalogue(p_garage uuid, p_items jsonb, p_key uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  actor_id uuid := auth.uid();
  previous billbol_private.requests%rowtype;
  row_data jsonb;
  item_name text;
  item_category text;
  item_unit text;
  v_selling_paise bigint;
  v_purchase_paise bigint;
  v_stock_qty numeric;
  v_reorder_lvl numeric;
  v_alias_list text[];
  v_compat_note text;
  approve_price boolean;
  overwrite_existing boolean;
  part_row public.spare_parts%rowtype;
  price_row public.garage_price_list%rowtype;
  created_parts integer := 0;
  created_prices integer := 0;
  updated_prices integer := 0;
  skipped integer := 0;
  output jsonb;
begin
  if not exists(select 1 from public.garage_members where garage_id = p_garage and user_id = actor_id and role = 'owner' for share) then
    raise insufficient_privilege;
  end if;
  if p_key is null or p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) not between 1 and 80
     or octet_length(p_items::text) > 65536 then
    raise exception 'Invalid catalogue import request';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_garage::text || actor_id::text || p_key::text, 0));
  select * into previous from billbol_private.requests where garage_id = p_garage and actor = actor_id and request_key = p_key;
  if found then
    if previous.request <> jsonb_build_array('catalogue_import', p_items) then
      raise exception 'Request key reused';
    end if;
    return previous.response;
  end if;

  for row_data in select value from jsonb_array_elements(p_items) loop
    item_name := trim(coalesce(row_data->>'name', ''));
    item_category := coalesce(row_data->>'category', '');
    item_unit := trim(coalesce(row_data->>'unit', 'unit'));
    v_selling_paise := (row_data->>'sellingPaise')::bigint;
    v_purchase_paise := coalesce((row_data->>'purchasePaise')::bigint, 0);
    v_stock_qty := coalesce((row_data->>'stockQty')::numeric, 0);
    v_reorder_lvl := coalesce((row_data->>'reorderLevel')::numeric, 0);
    v_compat_note := trim(coalesce(row_data->>'compatibilityNote', ''));
    approve_price := coalesce((row_data->>'approvePrice')::boolean, false);
    overwrite_existing := coalesce((row_data->>'overwriteExisting')::boolean, false);
    v_alias_list := array(select trim(x) from jsonb_array_elements_text(coalesce(row_data->'aliases', '[]'::jsonb)) x where length(trim(x)) > 0);

    if length(item_name) not between 1 and 80 or item_category not in ('Part', 'Labour', 'Service') then
      raise exception 'Invalid catalogue item';
    end if;
    if length(item_unit) not between 1 and 24 then
      raise exception 'Invalid unit for %', item_name;
    end if;
    if v_selling_paise < 0 or v_selling_paise > 100000000 or v_purchase_paise < 0 or v_purchase_paise > 100000000 then
      raise exception 'Invalid price for %', item_name;
    end if;
    if v_stock_qty < 0 or scale(v_stock_qty) > 3 or v_reorder_lvl < 0 or scale(v_reorder_lvl) > 3 then
      raise exception 'Invalid stock quantity for %', item_name;
    end if;
    if cardinality(v_alias_list) > 20 or exists(select 1 from unnest(v_alias_list) n where length(n) > 80) then
      raise exception 'Invalid aliases for %', item_name;
    end if;

    part_row := null;
    if item_category = 'Part' then
      select * into part_row from public.spare_parts
      where garage_id = p_garage and lower(trim(name)) = lower(item_name)
      for update;

      if not found then
        insert into public.spare_parts(garage_id, name, unit, quantity, reorder_level, purchase_paise, selling_paise, compatibility_note)
        values(p_garage, item_name, item_unit, 0, v_reorder_lvl, v_purchase_paise, v_selling_paise, v_compat_note)
        returning * into part_row;
        created_parts := created_parts + 1;

        if v_stock_qty > 0 then
          perform billbol_private.move_stock(p_garage, part_row.id, v_stock_qty, 'Opening stock (starter catalogue)', null, null);
        end if;
      elsif overwrite_existing then
        update public.spare_parts
        set selling_paise = v_selling_paise,
            compatibility_note = case when v_compat_note <> '' then v_compat_note else compatibility_note end,
            updated_at = now()
        where id = part_row.id returning * into part_row;
      end if;
    end if;

    if approve_price then
      select * into price_row from public.garage_price_list
      where garage_id = p_garage and lower(trim(name)) = lower(item_name)
      for update;

      if not found then
        insert into public.garage_price_list(
          garage_id, name, category, unit_paise, unit, aliases, spare_part_id, compatibility_note, active, updated_by
        )
        values(
          p_garage, item_name, item_category, v_selling_paise, item_unit, v_alias_list,
          case when item_category = 'Part' then part_row.id else null end,
          v_compat_note, true, actor_id
        );
        created_prices := created_prices + 1;
      elsif overwrite_existing then
        update public.garage_price_list
        set unit_paise = v_selling_paise,
            unit = item_unit,
            aliases = v_alias_list,
            spare_part_id = coalesce(spare_part_id, case when item_category = 'Part' then part_row.id else null end),
            compatibility_note = case when v_compat_note <> '' then v_compat_note else compatibility_note end,
            active = true,
            updated_by = actor_id,
            updated_at = now()
        where id = price_row.id;
        updated_prices := updated_prices + 1;
      else
        skipped := skipped + 1;
      end if;
    end if;
  end loop;

  output := jsonb_build_object(
    'createdParts', created_parts,
    'createdPrices', created_prices,
    'updatedPrices', updated_prices,
    'skipped', skipped
  );

  insert into public.audit_events(garage_id, actor, action, after_value)
  values(p_garage, actor_id, 'catalogue_import', output);

  insert into billbol_private.requests(garage_id, actor, request_key, request, response)
  values(p_garage, actor_id, p_key, jsonb_build_array('catalogue_import', p_items), output);

  return output;
end $$;

revoke all on function public.billbol_import_catalogue(uuid, jsonb, uuid) from public, anon;
grant execute on function public.billbol_import_catalogue(uuid, jsonb, uuid) to authenticated;

-- 6. Keep linked spare_parts.selling_paise in sync when garage_price_list.unit_paise changes
create or replace function billbol_private.sync_part_selling_price() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.spare_part_id is not null and new.unit_paise is distinct from old.unit_paise then
    update public.spare_parts
    set selling_paise = new.unit_paise, updated_at = now()
    where garage_id = new.garage_id
      and id = new.spare_part_id
      and selling_paise is distinct from new.unit_paise;
  end if;
  return new;
end $$;

drop trigger if exists sync_price_list_to_spare_part on public.garage_price_list;
create trigger sync_price_list_to_spare_part
  after update of unit_paise on public.garage_price_list
  for each row execute function billbol_private.sync_part_selling_price();

commit;
