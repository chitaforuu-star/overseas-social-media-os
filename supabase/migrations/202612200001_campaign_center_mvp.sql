-- Campaign Center MVP schema. Review and apply manually in the intended Supabase project.
-- This migration is authored locally and is not executed by the application.

begin;

-- Required by the owner-scoped foreign key. Existing IDs are already unique.
create unique index campaign_center_creator_id_owner_uidx
  on public.creator_crm_creators (id, user_id);

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null,
  company_name text,
  contact_name text,
  contact_email text,
  notes text,
  status text not null default 'active'
    check (status in ('active', 'archived')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint clients_name_nonempty check (length(btrim(name)) > 0),
  constraint clients_id_user_unique unique (id, user_id)
);

create table public.campaigns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  client_id uuid not null,
  name text not null,
  objective text,
  status text not null default 'planned'
    check (status in ('planned', 'active', 'paused', 'completed')),
  budget_amount numeric(14, 2) check (budget_amount is null or budget_amount >= 0),
  budget_currency text not null default 'USD'
    check (budget_currency ~ '^[A-Z]{3}$'),
  target_markets text[] not null default '{}',
  product_summary text,
  product_materials text,
  delivery_requirements text,
  start_date date,
  end_date date,
  tracking_link text,
  discount_code text,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaigns_name_nonempty check (length(btrim(name)) > 0),
  constraint campaigns_id_user_unique unique (id, user_id),
  constraint campaigns_dates_valid check (end_date is null or start_date is null or end_date >= start_date),
  constraint campaigns_markets_no_nulls check (array_position(target_markets, null) is null),
  constraint campaigns_client_owner_fk foreign key (client_id, user_id)
    references public.clients (id, user_id) on delete no action
);

create table public.campaign_creators (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  campaign_id uuid not null,
  creator_id text not null,
  project_status text not null default 'identified'
    check (project_status in ('identified', 'contacted', 'negotiating', 'contracted', 'in_production', 'awaiting_content', 'delivered', 'approved', 'rejected', 'completed')),
  proposed_rate text,
  agreed_rate text,
  rate_currency text not null default 'USD'
    check (rate_currency ~ '^[A-Z]{3}$'),
  deliverables text,
  next_step text,
  follow_up_date date,
  notes text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint campaign_creators_campaign_owner_fk foreign key (campaign_id, user_id)
    references public.campaigns (id, user_id) on delete cascade,
  constraint campaign_creators_creator_owner_fk foreign key (creator_id, user_id)
    references public.creator_crm_creators (id, user_id) on delete cascade,
  constraint campaign_creators_unique_creator_per_campaign unique (campaign_id, creator_id)
);

create index clients_user_name_idx on public.clients (user_id, name, id);
create index campaigns_user_created_idx on public.campaigns (user_id, created_at desc, id);
create index campaigns_user_status_idx on public.campaigns (user_id, status);
create index campaigns_user_client_idx on public.campaigns (user_id, client_id);
create index campaigns_target_markets_gin_idx on public.campaigns using gin (target_markets);
create index campaign_creators_user_campaign_idx on public.campaign_creators (user_id, campaign_id, created_at, id);
create index campaign_creators_creator_owner_idx on public.campaign_creators (creator_id, user_id);

create function public.set_campaign_center_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger clients_updated_at
before update on public.clients
for each row execute function public.set_campaign_center_updated_at();

create trigger campaigns_updated_at
before update on public.campaigns
for each row execute function public.set_campaign_center_updated_at();

create trigger campaign_creators_updated_at
before update on public.campaign_creators
for each row execute function public.set_campaign_center_updated_at();

alter table public.clients enable row level security;
alter table public.campaigns enable row level security;
alter table public.campaign_creators enable row level security;

revoke all on table public.clients, public.campaigns, public.campaign_creators from anon, public;
grant select, insert, update, delete on table public.clients, public.campaigns, public.campaign_creators to authenticated;

create policy "Clients are readable by their owner"
  on public.clients for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Clients are insertable by their owner"
  on public.clients for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Clients are updatable by their owner"
  on public.clients for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Clients are deletable by their owner"
  on public.clients for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Campaigns are readable by their owner"
  on public.campaigns for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Campaigns are insertable by their owner"
  on public.campaigns for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Campaigns are updatable by their owner"
  on public.campaigns for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Campaigns are deletable by their owner"
  on public.campaigns for delete to authenticated
  using ((select auth.uid()) = user_id);

create policy "Campaign creators are readable by their owner"
  on public.campaign_creators for select to authenticated
  using ((select auth.uid()) = user_id);
create policy "Campaign creators are insertable by their owner"
  on public.campaign_creators for insert to authenticated
  with check ((select auth.uid()) = user_id);
create policy "Campaign creators are updatable by their owner"
  on public.campaign_creators for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);
create policy "Campaign creators are deletable by their owner"
  on public.campaign_creators for delete to authenticated
  using ((select auth.uid()) = user_id);

commit;
