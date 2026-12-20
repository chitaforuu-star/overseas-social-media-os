begin;

create table public.campaign_brief_versions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  campaign_id uuid not null,
  brief_key uuid not null,
  version integer not null check (version > 0),
  title text not null check (length(btrim(title)) between 1 and 240),
  language text not null check (language in ('en','zh')),
  platform text not null,
  content_format text not null,
  body text not null check (length(btrim(body)) between 1 and 100000),
  review_status text not null default 'draft' check (review_status in ('draft','in_review','approved','changes_requested')),
  created_at timestamptz not null default now(),
  foreign key (campaign_id, user_id) references public.campaigns (id, user_id) on delete cascade,
  unique (user_id, campaign_id, brief_key, version)
);
create index campaign_brief_versions_recent_idx on public.campaign_brief_versions (user_id, campaign_id, created_at desc, id);

alter table public.campaign_brief_versions enable row level security;
revoke all on public.campaign_brief_versions from anon, public, authenticated;
grant select, insert on public.campaign_brief_versions to authenticated;
grant update (review_status) on public.campaign_brief_versions to authenticated;
create policy brief_read on public.campaign_brief_versions for select to authenticated using (user_id = (select auth.uid()));
create policy brief_save on public.campaign_brief_versions for insert to authenticated with check (user_id = (select auth.uid()));
create policy brief_review on public.campaign_brief_versions for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

commit;
