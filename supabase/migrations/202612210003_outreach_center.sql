begin;

create table public.campaign_outreach_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  campaign_id uuid not null,
  campaign_creator_id uuid not null,
  subject text not null check (length(btrim(subject)) between 1 and 240),
  created_at timestamptz not null default now(),
  foreign key (campaign_creator_id, campaign_id, user_id)
    references public.campaign_creators (id, campaign_id, user_id) on delete cascade,
  unique (id, user_id)
);
create index outreach_threads_campaign_idx on public.campaign_outreach_threads (user_id, campaign_id, created_at desc, id);

create table public.campaign_outreach_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  thread_id uuid not null,
  event_type text not null check (event_type in ('draft','sent','reply')),
  subject text not null check (length(btrim(subject)) between 1 and 240),
  body text not null check (length(btrim(body)) between 1 and 40000),
  created_at timestamptz not null default now(),
  foreign key (thread_id, user_id) references public.campaign_outreach_threads (id, user_id) on delete cascade
);
create index outreach_messages_thread_idx on public.campaign_outreach_messages (thread_id, user_id, created_at desc, id);

alter table public.campaign_outreach_threads enable row level security;
alter table public.campaign_outreach_messages enable row level security;
revoke all on public.campaign_outreach_threads, public.campaign_outreach_messages from anon, public, authenticated;
grant select, insert on public.campaign_outreach_threads, public.campaign_outreach_messages to authenticated;
create policy outreach_threads_read on public.campaign_outreach_threads for select to authenticated using (user_id = (select auth.uid()));
create policy outreach_threads_create on public.campaign_outreach_threads for insert to authenticated with check (user_id = (select auth.uid()));
create policy outreach_messages_read on public.campaign_outreach_messages for select to authenticated using (user_id = (select auth.uid()));
create policy outreach_messages_record on public.campaign_outreach_messages for insert to authenticated with check (user_id = (select auth.uid()));

create function public.record_campaign_outreach(
  p_campaign_id uuid, p_campaign_creator_id uuid, p_thread_id uuid,
  p_event_type text, p_subject text, p_body text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  thread_id uuid := p_thread_id;
begin
  if owner_id is null then
    raise exception 'Authentication required' using errcode = '42501';
  end if;
  if thread_id is null then
    insert into public.campaign_outreach_threads (user_id, campaign_id, campaign_creator_id, subject)
      values (owner_id, p_campaign_id, p_campaign_creator_id, p_subject)
      returning id into thread_id;
  elsif not exists (select 1 from public.campaign_outreach_threads as thread
    where thread.id = p_thread_id and thread.user_id = owner_id and thread.campaign_id = p_campaign_id
      and thread.campaign_creator_id = p_campaign_creator_id) then
    raise exception 'Outreach thread unavailable' using errcode = '42501';
  end if;
  insert into public.campaign_outreach_messages (user_id, thread_id, event_type, subject, body)
    values (owner_id, thread_id, p_event_type, p_subject, p_body);
  return thread_id;
end;
$$;
revoke all on function public.record_campaign_outreach(uuid, uuid, uuid, text, text, text) from public, anon;
grant execute on function public.record_campaign_outreach(uuid, uuid, uuid, text, text, text) to authenticated;

commit;
