begin;
create table public.campaign_performance (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  campaign_id uuid not null,
  campaign_creator_id uuid not null,
  measured_on date,
  views bigint check (views between 0 and 9007199254740991),
  likes bigint check (likes between 0 and 9007199254740991),
  comments bigint check (comments between 0 and 9007199254740991),
  shares bigint check (shares between 0 and 9007199254740991),
  clicks bigint check (clicks between 0 and 9007199254740991),
  orders bigint check (orders between 0 and 9007199254740991),
  sales numeric(14,2) check (sales >= 0 and sales <> 'NaN'::numeric),
  confirmed_creator_fee numeric(14,2) check (confirmed_creator_fee >= 0 and confirmed_creator_fee <> 'NaN'::numeric),
  confirmed_sample_fee numeric(14,2) check (confirmed_sample_fee >= 0 and confirmed_sample_fee <> 'NaN'::numeric),
  confirmed_shipping_fee numeric(14,2) check (confirmed_shipping_fee >= 0 and confirmed_shipping_fee <> 'NaN'::numeric),
  actual_creator_fee numeric(14,2) check (actual_creator_fee >= 0 and actual_creator_fee <> 'NaN'::numeric),
  notes text not null default '',
  created_at timestamptz not null default now(),
  unique (campaign_creator_id),
  foreign key(campaign_creator_id,campaign_id,user_id) references public.campaign_creators(id,campaign_id,user_id) on delete cascade
);
create index campaign_performance_owner_idx on public.campaign_performance(user_id,campaign_id,created_at,id);
alter table public.campaign_performance enable row level security;
revoke all on public.campaign_performance from public,anon,authenticated;
grant select,insert,update,delete on public.campaign_performance to authenticated;
create policy owner_access on public.campaign_performance to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));

-- Amounts in Samples and Performance share Campaign budget currency.
-- Serialize money edits with currency changes, so existing values cannot silently be reinterpreted.
create function public.lock_campaign_money_currency() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  perform 1 from public.campaigns where id=new.campaign_id and user_id=new.user_id for share;
  return new;
end $$;
create trigger campaign_sample_currency before insert or update on public.campaign_samples for each row execute function public.lock_campaign_money_currency();
create trigger campaign_performance_currency before insert or update on public.campaign_performance for each row execute function public.lock_campaign_money_currency();
create function public.prevent_campaign_currency_change() returns trigger language plpgsql security invoker set search_path='' as $$
begin
  if new.budget_currency is distinct from old.budget_currency and (
    exists(select 1 from public.campaign_samples where campaign_id=old.id and user_id=old.user_id and (sample_cost is not null or shipping_cost is not null))
    or exists(select 1 from public.campaign_performance where campaign_id=old.id and user_id=old.user_id
      and (sales is not null or confirmed_creator_fee is not null or confirmed_sample_fee is not null or confirmed_shipping_fee is not null or actual_creator_fee is not null))
  ) then raise exception 'Campaign currency cannot change after financial amounts have been recorded.' using errcode='23514'; end if;
  return new;
end $$;
create trigger campaign_currency_guard before update of budget_currency on public.campaigns for each row execute function public.prevent_campaign_currency_change();
commit;
