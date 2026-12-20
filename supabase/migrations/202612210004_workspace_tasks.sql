begin;

alter table public.campaigns add constraint campaigns_id_client_owner_unique unique (id, client_id, user_id);

create table public.workspace_tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  title text not null check (length(btrim(title)) between 1 and 240),
  description text not null default '',
  client_id uuid,
  campaign_id uuid,
  creator_id text,
  campaign_creator_id uuid,
  task_type text not null check (task_type in ('manual','creator_follow_up','campaign_deadline','outreach_follow_up','outreach_reply','negotiation','confirmation','brief_review')),
  priority text not null default 'normal' check (priority in ('normal','high','urgent')),
  status text not null default 'pending' check (status in ('pending','in_progress','completed')),
  due_date date,
  source_kind text not null default 'manual' check (source_kind in ('manual','system')),
  source_module text not null default 'tasks' check (source_module in ('tasks','creator_crm','campaigns','outreach','briefs')),
  source_record_id text,
  source_key text,
  assignee text,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  unique (user_id, source_key),
  check ((source_kind = 'manual' and source_key is null and source_module = 'tasks' and task_type = 'manual')
    or (source_kind = 'system' and source_key is not null and source_record_id is not null and task_type <> 'manual')),
  check (campaign_creator_id is null or campaign_id is not null),
  foreign key (client_id, user_id) references public.clients (id, user_id) on delete set null (client_id),
  foreign key (campaign_id, user_id) references public.campaigns (id, user_id) on delete cascade,
  foreign key (campaign_id, client_id, user_id) references public.campaigns (id, client_id, user_id) on update cascade,
  foreign key (creator_id, user_id) references public.creator_crm_creators (id, user_id) on delete set null (creator_id),
  foreign key (campaign_creator_id, campaign_id, user_id) references public.campaign_creators (id, campaign_id, user_id) on delete cascade
);
create index workspace_tasks_owner_due_idx on public.workspace_tasks (user_id, due_date, id);
create index workspace_tasks_owner_campaign_idx on public.workspace_tasks (user_id, campaign_id);
create index workspace_tasks_creator_owner_idx on public.workspace_tasks (creator_id, user_id);
create index workspace_tasks_client_owner_idx on public.workspace_tasks (client_id, user_id);
create index workspace_tasks_link_owner_idx on public.workspace_tasks (campaign_creator_id, campaign_id, user_id);

alter table public.workspace_tasks enable row level security;
revoke all on table public.workspace_tasks from public, anon, authenticated;
grant select, insert, update, delete on table public.workspace_tasks to authenticated;
create policy workspace_tasks_read on public.workspace_tasks for select to authenticated using (user_id = (select auth.uid()));
create policy workspace_tasks_create on public.workspace_tasks for insert to authenticated with check (user_id = (select auth.uid()));
create policy workspace_tasks_update on public.workspace_tasks for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy workspace_tasks_delete on public.workspace_tasks for delete to authenticated
  using (user_id = (select auth.uid()) and source_kind = 'manual');

create function public.set_workspace_task_completion() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.status = 'completed' then
    if tg_op = 'UPDATE' and old.status = 'completed' then
      new.completed_at := old.completed_at;
    else
      new.completed_at := now();
    end if;
  else
    new.completed_at := null;
  end if;
  return new;
end;
$$;
create trigger workspace_task_completion before insert or update on public.workspace_tasks
  for each row execute function public.set_workspace_task_completion();

create function public.create_campaign_creator_task() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  item_type text;
  item_title text;
begin
  if tg_op = 'UPDATE' and old.project_status = new.project_status then return new; end if;
  case new.project_status
    when 'contacted' then item_type := 'creator_follow_up'; item_title := 'Follow up with creator';
    when 'negotiating' then item_type := 'negotiation'; item_title := 'Review quote and negotiate';
    when 'contracted' then item_type := 'confirmation'; item_title := 'Confirm collaboration details';
    else return new;
  end case;
  insert into public.workspace_tasks (user_id, campaign_id, creator_id, campaign_creator_id, task_type, title, description,
    due_date, source_kind, source_module, source_record_id, source_key)
  values (new.user_id, new.campaign_id, new.creator_id, new.id, item_type, item_title, coalesce(new.next_step, ''),
    coalesce(new.follow_up_date, current_date + 3), 'system', 'campaigns', new.campaign_id::text, 'creator:' || new.id || ':' || item_type)
  on conflict (user_id, source_key) do nothing;
  return new;
end;
$$;
create trigger campaign_creator_workflow_task after insert or update of project_status on public.campaign_creators
  for each row execute function public.create_campaign_creator_task();

create function public.create_outreach_task() returns trigger
language plpgsql security invoker set search_path = '' as $$
declare
  link public.campaign_creators%rowtype;
  item_type text;
  item_title text;
begin
  if new.event_type = 'draft' then return new; end if;
  select creator.* into strict link from public.campaign_outreach_threads as thread
    join public.campaign_creators as creator on creator.id = thread.campaign_creator_id and creator.user_id = thread.user_id
    where thread.id = new.thread_id and thread.user_id = new.user_id;
  if new.event_type = 'sent' then item_type := 'outreach_follow_up'; item_title := 'Follow up on outreach';
  else
    item_type := 'outreach_reply'; item_title := 'Review creator reply';
    update public.workspace_tasks set status = 'completed' where user_id = new.user_id
      and source_key = 'outreach:' || new.thread_id || ':outreach_follow_up' and status <> 'completed';
  end if;
  insert into public.workspace_tasks (user_id, campaign_id, creator_id, campaign_creator_id, task_type, title, description,
    due_date, source_kind, source_module, source_record_id, source_key)
  values (new.user_id, link.campaign_id, link.creator_id, link.id, item_type, item_title, new.subject,
    current_date + case when new.event_type = 'sent' then 3 else 0 end, 'system', 'outreach', new.thread_id::text,
    'outreach:' || new.thread_id || ':' || item_type)
  on conflict (user_id, source_key) do nothing;
  return new;
end;
$$;
create trigger outreach_workflow_task after insert on public.campaign_outreach_messages
  for each row execute function public.create_outreach_task();

create function public.create_brief_review_task() returns trigger
language plpgsql security invoker set search_path = '' as $$
begin
  if new.review_status = old.review_status then return new; end if;
  if new.review_status = 'in_review' then
    insert into public.workspace_tasks (user_id, campaign_id, task_type, title, description, due_date,
      source_kind, source_module, source_record_id, source_key)
    values (new.user_id, new.campaign_id, 'brief_review', 'Review campaign brief', new.title, current_date + 1,
      'system', 'briefs', new.id::text, 'brief:' || new.id)
    on conflict (user_id, source_key) do update set status = 'pending'
      where public.workspace_tasks.status = 'completed';
  elsif new.review_status in ('approved','changes_requested') then
    update public.workspace_tasks set status = 'completed' where user_id = new.user_id
      and source_key = 'brief:' || new.id and status <> 'completed';
  end if;
  return new;
end;
$$;
create trigger brief_workflow_task after update of review_status on public.campaign_brief_versions
  for each row execute function public.create_brief_review_task();

commit;
