begin;
create table public.voice_transcripts (
 id uuid primary key default gen_random_uuid(), garage_id uuid not null, job_id uuid not null,
 actor uuid not null references auth.users, request_key uuid not null, origin text not null check(origin in ('voice','text')),
 transcript text not null check(length(transcript) between 1 and 4000), recording_ms integer not null check(recording_ms between 0 and 600000),
 corrected boolean not null, created_at timestamptz not null default now(),
 foreign key(garage_id,job_id) references public.jobs(garage_id,id),
 unique(garage_id,actor,request_key)
);
alter table public.voice_transcripts enable row level security;
revoke all on public.voice_transcripts from public,anon,authenticated;
grant select on public.voice_transcripts to authenticated;
create policy job_read on public.voice_transcripts for select to authenticated using(public.billbol_job_visible(garage_id,job_id));
create index transcripts_garage_date on public.voice_transcripts(garage_id,created_at);
create function billbol_private.capture_operation() returns trigger language plpgsql security definer set search_path='' as $$
declare p jsonb:=new.request->1; c jsonb:=p->'capture';
begin
 if c is not null and new.request->>0 in ('save_entries','edit_entry','remove_entry') then
 insert into public.voice_transcripts(garage_id,job_id,actor,request_key,origin,transcript,recording_ms,corrected)
 values(new.garage_id,(p->>'jobId')::uuid,new.actor,new.request_key,c->>'origin',c->>'transcript',(c->>'recordingMs')::integer,new.request->>0 <> 'save_entries');
 end if; return new;
end $$;
create trigger capture_confirmed_operation after insert on billbol_private.requests for each row execute function billbol_private.capture_operation();
commit;

