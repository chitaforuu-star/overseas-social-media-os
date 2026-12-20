begin;

alter table public.workspace_tasks drop constraint workspace_tasks_task_type_check,
  add constraint workspace_tasks_task_type_check check (task_type in
    ('manual','creator_follow_up','campaign_deadline','outreach_follow_up','outreach_reply','negotiation','confirmation','brief_review','sample_content_follow_up'));
alter table public.workspace_tasks drop constraint workspace_tasks_source_module_check,
  add constraint workspace_tasks_source_module_check check (source_module in ('tasks','creator_crm','campaigns','outreach','briefs','samples'));

create table public.campaign_samples (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  campaign_id uuid not null,
  campaign_creator_id uuid not null,
  model text not null check (length(btrim(model)) between 1 and 240),
  color text not null default '',
  quantity integer not null default 1 check (quantity > 0),
  recipient text not null default '',
  address text not null default '',
  phone text not null default '',
  carrier text not null default '',
  tracking_number text not null default '',
  sample_cost numeric(14,2) check (sample_cost >= 0 and sample_cost <> 'NaN'::numeric),
  shipping_cost numeric(14,2) check (shipping_cost >= 0 and shipping_cost <> 'NaN'::numeric),
  shipped_on date,
  delivered_on date,
  status text not null default 'pending' check (status in ('pending','shipped','in_transit','delivered','exception')),
  created_at timestamptz not null default now(),
  check (delivered_on is null or shipped_on is null or delivered_on >= shipped_on),
  check (status <> 'delivered' or delivered_on is not null),
  foreign key (campaign_creator_id,campaign_id,user_id) references public.campaign_creators(id,campaign_id,user_id) on delete cascade
);
create index campaign_samples_owner_idx on public.campaign_samples(user_id,campaign_id,created_at,id);
create index campaign_samples_link_idx on public.campaign_samples(campaign_creator_id,campaign_id,user_id);
alter table public.campaign_samples enable row level security;
revoke all on public.campaign_samples from public, anon, authenticated;
grant select,insert,update,delete on public.campaign_samples to authenticated;
create policy owner_access on public.campaign_samples to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.sync_sample_task() returns trigger language plpgsql security invoker set search_path = '' as $$
declare
  task_key text := 'sample:' || new.id;
  creator text;
begin
  if new.status <> 'delivered' then
    if tg_op = 'UPDATE' and old.status = 'delivered' then
      update public.workspace_tasks set status='completed' where user_id=new.user_id and source_key=task_key and status<>'completed';
    end if;
    return new;
  end if;
  select creator_id into strict creator from public.campaign_creators where id=new.campaign_creator_id and user_id=new.user_id;
  insert into public.workspace_tasks(user_id,campaign_id,creator_id,campaign_creator_id,title,description,due_date,task_type,
    source_kind,source_module,source_record_id,source_key)
  values(new.user_id,new.campaign_id,creator,new.campaign_creator_id,'Follow up on sample content',new.model,new.delivered_on+3,
    'sample_content_follow_up','system','samples',new.id::text,task_key)
  on conflict(user_id,source_key) do update set creator_id=excluded.creator_id,campaign_creator_id=excluded.campaign_creator_id,
    description=excluded.description,due_date=excluded.due_date,
    status=case when tg_op='UPDATE' and old.status<>'delivered' then 'pending' else public.workspace_tasks.status end;
  return new;
end $$;
create trigger campaign_sample_task after insert or update on public.campaign_samples for each row execute function public.sync_sample_task();

create function public.close_delivery_source_tasks() returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  update public.workspace_tasks set status='completed' where user_id=old.user_id
    and source_module=tg_argv[0] and source_record_id=old.id::text and status<>'completed';
  return old;
end $$;
create trigger campaign_sample_task_close after delete on public.campaign_samples for each row execute function public.close_delivery_source_tasks('samples');
commit;
