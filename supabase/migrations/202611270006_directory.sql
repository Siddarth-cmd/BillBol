begin;
create function public.billbol_directory_edit(p_garage uuid,p_id uuid,p_kind text,p_data jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare before_row jsonb; after_row jsonb;
begin
 if not exists(select 1 from public.garage_members where garage_id=p_garage and user_id=auth.uid() and role='owner' for share)
 then raise exception 'Owner permission required' using errcode='42501'; end if;
 if p_kind='customer' then
 select to_jsonb(c) into before_row from public.customers c where garage_id=p_garage and id=p_id for update;
 update public.customers c set name=trim(p_data->>'name'),phone=trim(p_data->>'phone') where garage_id=p_garage and id=p_id returning to_jsonb(c) into after_row;
 elsif p_kind='vehicle' then
 select to_jsonb(v) into before_row from public.vehicles v where garage_id=p_garage and id=p_id for update;
 update public.vehicles v set manufacturer=trim(p_data->>'manufacturer'),model=trim(p_data->>'model'),category=p_data->>'category',registration=upper(regexp_replace(p_data->>'registration','[ -]','','g'))
 where garage_id=p_garage and id=p_id returning to_jsonb(v) into after_row;
 end if;
 if after_row is null then raise exception 'Record unavailable'; end if;
 insert into public.audit_events(garage_id,actor,action,before_value,after_value) values(p_garage,auth.uid(),'edit_'||p_kind,before_row,after_row);
end $$;
revoke all on function public.billbol_directory_edit(uuid,uuid,text,jsonb) from public,anon;
grant execute on function public.billbol_directory_edit(uuid,uuid,text,jsonb) to authenticated;
commit;

