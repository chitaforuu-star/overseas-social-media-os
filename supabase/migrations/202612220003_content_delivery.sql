begin;
alter table public.workspace_tasks drop constraint workspace_tasks_task_type_check,
  add constraint workspace_tasks_task_type_check check (task_type in
    ('manual','creator_follow_up','campaign_deadline','outreach_follow_up','outreach_reply','negotiation','confirmation','brief_review',
     'sample_content_follow_up','delivery_review','delivery_revision','delivery_reminder','delivery_publish_check'));
alter table public.workspace_tasks drop constraint workspace_tasks_source_module_check,
  add constraint workspace_tasks_source_module_check check (source_module in ('tasks','creator_crm','campaigns','outreach','briefs','samples','content'));

create table public.campaign_deliverables (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  campaign_id uuid not null,
  campaign_creator_id uuid not null,
  title text not null check(length(btrim(title)) between 1 and 240),
  platform text not null check(length(btrim(platform)) > 0),
  content_format text not null check(length(btrim(content_format)) > 0),
  draft_due date,
  video_url text not null default '' check(video_url = '' or video_url ~* '^https?://'),
  script_url text not null default '' check(script_url = '' or script_url ~* '^https?://'),
  internal_status text not null default 'pending' check(internal_status in ('pending','in_review','changes_requested','approved')),
  client_status text not null default 'pending' check(client_status in ('pending','in_review','changes_requested','approved')),
  review_notes text not null default '',
  revision_note text not null default '',
  planned_publish_on date,
  published_on date,
  published_url text not null default '' check(published_url = '' or published_url ~* '^https?://'),
  tracking_checked boolean not null default false,
  discount_checked boolean not null default false,
  created_at timestamptz not null default now(),
  check (published_on is null or published_url <> ''),
  foreign key(campaign_creator_id,campaign_id,user_id) references public.campaign_creators(id,campaign_id,user_id) on delete cascade,
  unique(id,user_id)
);
create index campaign_deliverables_owner_idx on public.campaign_deliverables(user_id,campaign_id,created_at,id);
create index campaign_deliverables_link_idx on public.campaign_deliverables(campaign_creator_id,campaign_id,user_id);

create table public.campaign_delivery_revisions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  deliverable_id uuid not null,
  internal_status text not null,
  client_status text not null,
  video_url text not null,
  script_url text not null,
  review_notes text not null,
  revision_note text not null,
  created_at timestamptz not null default now(),
  foreign key(deliverable_id,user_id) references public.campaign_deliverables(id,user_id) on delete cascade
);
create index delivery_revision_history_idx on public.campaign_delivery_revisions(deliverable_id,user_id,created_at,id);

alter table public.campaign_deliverables enable row level security;
alter table public.campaign_delivery_revisions enable row level security;
revoke all on public.campaign_deliverables,public.campaign_delivery_revisions from public,anon,authenticated;
grant select,insert,update,delete on public.campaign_deliverables to authenticated;
grant select on public.campaign_delivery_revisions to authenticated;
create policy owner_access on public.campaign_deliverables to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy owner_read on public.campaign_delivery_revisions for select to authenticated using(user_id=(select auth.uid()));

create function public.snapshot_delivery_revision() returns trigger language plpgsql security definer set search_path='' as $$
begin
  if tg_op='UPDATE' and row(old.internal_status,old.client_status,old.video_url,old.script_url,old.review_notes,old.revision_note)
    is not distinct from row(new.internal_status,new.client_status,new.video_url,new.script_url,new.review_notes,new.revision_note) then return new; end if;
  insert into public.campaign_delivery_revisions(user_id,deliverable_id,internal_status,client_status,video_url,script_url,review_notes,revision_note)
  values(new.user_id,new.id,new.internal_status,new.client_status,new.video_url,new.script_url,new.review_notes,new.revision_note);
  return new;
end $$;
revoke all on function public.snapshot_delivery_revision() from public,anon,authenticated;
create trigger delivery_revision_capture after insert or update on public.campaign_deliverables
for each row execute function public.snapshot_delivery_revision();

create function public.sync_content_tasks() returns trigger language plpgsql security invoker set search_path='' as $$
declare
  item record;
  creator text;
  task_key text;
begin
  select creator_id into strict creator from public.campaign_creators where id=new.campaign_creator_id and user_id=new.user_id;
  for item in select * from (values
    ('delivery_review','Review delivery draft',coalesce(new.draft_due,current_date),
      new.published_on is null and (new.internal_status='in_review' or new.client_status='in_review')),
    ('delivery_revision','Request or check delivery revisions',coalesce(new.draft_due,current_date),
      new.published_on is null and (new.internal_status='changes_requested' or new.client_status='changes_requested')),
    ('delivery_reminder','Follow up on missing draft',new.draft_due,
      new.published_on is null and new.draft_due is not null and new.video_url='' and new.script_url=''),
    ('delivery_publish_check','Check publication and tracking',coalesce(new.published_on,new.planned_publish_on),
      (new.published_on is null and new.planned_publish_on is not null)
      or (new.published_on is not null and (not new.tracking_checked or not new.discount_checked)))
  ) as conditions(kind,title,due,needed) loop
    task_key := 'delivery:' || new.id || ':' || item.kind;
    if item.needed then
      insert into public.workspace_tasks(user_id,campaign_id,creator_id,campaign_creator_id,title,description,due_date,task_type,
        source_kind,source_module,source_record_id,source_key)
      values(new.user_id,new.campaign_id,creator,new.campaign_creator_id,item.title,new.title,item.due,item.kind,'system','content',new.id::text,task_key)
      on conflict(user_id,source_key) do update set creator_id=excluded.creator_id,campaign_creator_id=excluded.campaign_creator_id,
        description=excluded.description,due_date=excluded.due_date,
        status=case when public.workspace_tasks.status='completed' and (
          public.workspace_tasks.due_date is distinct from excluded.due_date or
          (tg_op='UPDATE' and row(old.internal_status,old.client_status,old.published_on,old.tracking_checked,old.discount_checked)
            is distinct from row(new.internal_status,new.client_status,new.published_on,new.tracking_checked,new.discount_checked))
        ) then 'pending' else public.workspace_tasks.status end;
    else
      update public.workspace_tasks set status='completed' where user_id=new.user_id and source_key=task_key and status<>'completed';
    end if;
  end loop;
  return new;
end $$;
create trigger campaign_content_tasks after insert or update on public.campaign_deliverables
for each row execute function public.sync_content_tasks();
create trigger campaign_content_tasks_close after delete on public.campaign_deliverables
for each row execute function public.close_delivery_source_tasks('content');
commit;
