begin;
alter table public.jobs add column intake_ms integer check(intake_ms between 0 and 86400000);
create function billbol_private.record_intake() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.request->>0='create_job' and new.request->1 ? 'intakeMs' then
 update public.jobs set intake_ms=(new.request->1->>'intakeMs')::integer where garage_id=new.garage_id and id=(new.response->>'id')::uuid;
 end if;
 return new;
end $$;
create trigger intake_time after insert on billbol_private.requests for each row execute function billbol_private.record_intake();
do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime')
 and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='jobs') then
 alter publication supabase_realtime add table public.jobs;
 end if;
end$$;
commit;
