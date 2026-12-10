-- Review and apply manually in the intended Supabase project.
-- This migration is authored locally and has not been executed.

create table public.creator_crm_creators (
  id text primary key default ('creator-' || gen_random_uuid()::text),
  user_id uuid not null references auth.users (id),

  name text not null,
  gender text,
  handle text,
  platform text,
  profile_url text,
  instagram text,
  tiktok text,
  youtube text,
  facebook text,
  country text,
  language text,
  niche text,
  keyword text,

  followers bigint,
  average_views bigint,
  engagement_rate numeric(8, 5),

  email text,
  contact_method text,
  contact_details text,
  whatsapp text,

  status text not null default 'new'
    check (status in ('new', 'to_audit', 'approved', 'contacted', 'replied', 'sample_sent', 'content_scheduled', 'posted', 'reviewed')),
  contacted boolean,
  contact_date date,
  progress text,

  rate text,
  target_product text,
  collaboration_type text,

  next_step text,
  last_contacted_at timestamptz,
  follow_up_date date,

  note text,
  source text,
  source_row_number integer check (source_row_number is null or source_row_number > 0),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint creator_crm_creators_followers_nonnegative check (followers is null or followers >= 0),
  constraint creator_crm_creators_average_views_nonnegative check (average_views is null or average_views >= 0),
  constraint creator_crm_creators_engagement_rate_nonnegative check (engagement_rate is null or engagement_rate >= 0)
);

create index creator_crm_creators_user_created_idx
  on public.creator_crm_creators (user_id, created_at desc);
create index creator_crm_creators_user_status_idx
  on public.creator_crm_creators (user_id, status);
create index creator_crm_creators_user_platform_handle_idx
  on public.creator_crm_creators (user_id, lower(platform), lower(ltrim(handle, '@')))
  where handle is not null;
create index creator_crm_creators_user_profile_url_idx
  on public.creator_crm_creators (user_id, lower(profile_url))
  where profile_url is not null;
create index creator_crm_creators_user_email_idx
  on public.creator_crm_creators (user_id, lower(email))
  where email is not null;
create index creator_crm_creators_user_source_row_idx
  on public.creator_crm_creators (user_id, source, source_row_number)
  where source_row_number is not null;

create function public.set_creator_crm_creators_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger creator_crm_creators_updated_at
before update on public.creator_crm_creators
for each row execute function public.set_creator_crm_creators_updated_at();

alter table public.creator_crm_creators enable row level security;
revoke all on table public.creator_crm_creators from anon, public;
grant select, insert, update, delete on table public.creator_crm_creators to authenticated;

create policy "Creators are readable by their owner"
  on public.creator_crm_creators for select
  to authenticated
  using ((select auth.uid()) = user_id);

create policy "Creators are insertable by their owner"
  on public.creator_crm_creators for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "Creators are updatable by their owner"
  on public.creator_crm_creators for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "Creators are deletable by their owner"
  on public.creator_crm_creators for delete
  to authenticated
  using ((select auth.uid()) = user_id);
