-- Additive, owner-scoped campaign config. Apply to a test project first.
begin;
create table public.campaign_qualification_configs (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  campaign_id uuid not null,
  config jsonb not null check (jsonb_typeof(config) = 'object' and coalesce(config ->> 'schemaVersion','') = '1' and octet_length(config::text) <= 100000),
  updated_at timestamptz not null default now(),
  primary key (user_id, campaign_id),
  foreign key (campaign_id,user_id) references public.campaigns(id,user_id) on delete cascade
);
alter table public.campaign_qualification_configs enable row level security;
create policy owner_access on public.campaign_qualification_configs for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
revoke all on public.campaign_qualification_configs from public, anon;
grant select, insert, update, delete on public.campaign_qualification_configs to authenticated;
commit;
