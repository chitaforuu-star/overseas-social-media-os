begin;

alter table public.campaign_creators
  add constraint campaign_creators_id_owner_unique unique (id, user_id),
  add constraint campaign_creators_id_campaign_owner_unique unique (id, campaign_id, user_id),
  add column agency_name text,
  add column contact_name text,
  add column contact_email text;

create table public.campaign_creator_quotes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  campaign_creator_id uuid not null,
  kind text not null check (kind in ('asking','offer','counter','agreed','note')),
  amount numeric(14,2) check (amount >= 0 and amount <> 'NaN'::numeric),
  currency text not null default 'USD' check (currency ~ '^[A-Z]{3}$'),
  note text not null default '',
  created_at timestamptz not null default now(),
  check (amount is not null or length(btrim(note)) > 0),
  foreign key (campaign_creator_id, user_id) references public.campaign_creators (id, user_id) on delete cascade
);
create index campaign_creator_quotes_history_idx on public.campaign_creator_quotes (campaign_creator_id, user_id, created_at desc, id);

alter table public.campaign_creator_quotes enable row level security;
revoke all on public.campaign_creator_quotes from anon, public, authenticated;
grant select, insert on public.campaign_creator_quotes to authenticated;
create policy quote_read on public.campaign_creator_quotes for select to authenticated
  using (user_id = (select auth.uid()));
create policy quote_append on public.campaign_creator_quotes for insert to authenticated
  with check (user_id = (select auth.uid()));

commit;
