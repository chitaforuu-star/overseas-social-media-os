-- Run with psql against an isolated database with all workspace migrations applied.
\set ON_ERROR_STOP on
begin;
set local statement_timeout = '10s';

insert into auth.users (id) values
  ('20000000-0000-4000-8000-000000000001'),
  ('20000000-0000-4000-8000-000000000002');

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);

insert into public.creator_crm_creators (id, user_id, name, followers)
values ('creator-archive-test-linked', auth.uid(), 'Archive fixture linked', 500000),
       ('creator-archive-test-task', auth.uid(), 'Archive fixture task', 10),
       ('creator-archive-test-preset', auth.uid(), 'Archive fixture preset', 10);

insert into public.clients (id, user_id, name)
values ('20000000-0000-4000-8000-000000000003', auth.uid(), 'Archive fixture client');
insert into public.campaigns (id, user_id, client_id, name) values
  ('20000000-0000-4000-8000-000000000004', auth.uid(), '20000000-0000-4000-8000-000000000003', 'Archive fixture project'),
  ('20000000-0000-4000-8000-000000000005', auth.uid(), '20000000-0000-4000-8000-000000000003', 'Archive fixture second project');

insert into public.campaign_creators (id, user_id, campaign_id, creator_id)
values ('20000000-0000-4000-8000-000000000006', auth.uid(), '20000000-0000-4000-8000-000000000004', 'creator-archive-test-linked');
insert into public.campaign_creator_quotes (campaign_creator_id, kind, amount)
values ('20000000-0000-4000-8000-000000000006', 'agreed', 160);
insert into public.campaign_brief_versions (campaign_id, brief_key, version, title, language, platform, content_format, body)
values ('20000000-0000-4000-8000-000000000004', gen_random_uuid(), 1, 'Fixture brief', 'en', 'Instagram', 'review', 'Fixture');
select public.record_campaign_outreach(
  '20000000-0000-4000-8000-000000000004','20000000-0000-4000-8000-000000000006',
  null,'draft','Fixture outreach','Fixture body'
);
insert into public.campaign_samples (campaign_id, campaign_creator_id, model)
values ('20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000006', 'Fixture sample');
insert into public.campaign_deliverables (campaign_id, campaign_creator_id, title, platform, content_format)
values ('20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000006', 'Fixture review', 'Instagram', 'review');
insert into public.campaign_performance (campaign_id, campaign_creator_id, views)
values ('20000000-0000-4000-8000-000000000004', '20000000-0000-4000-8000-000000000006', 15000);
insert into public.workspace_tasks (creator_id, title, task_type)
values ('creator-archive-test-task', 'Fixture standalone task', 'manual');
select public.save_matching_preset('20000000-0000-4000-8000-000000000004', 'Fixture shortlist', '{}', '{}',
  array['creator-archive-test-preset']);

do $$
declare candidates jsonb;
begin
  begin
    delete from public.creator_crm_creators where id = 'creator-archive-test-linked';
    raise exception 'Authenticated hard delete must be forbidden';
  exception when insufficient_privilege then null;
  end;
  perform public.set_creator_archive(array['creator-archive-test-linked', 'creator-archive-test-linked'], true);
  if not exists(select 1 from public.creator_crm_creators where id='creator-archive-test-linked' and archived_at is not null) then
    raise exception 'Archived creator must remain owner-visible';
  end if;
  select public.rank_campaign_creators('20000000-0000-4000-8000-000000000004', '{}', '{}', '{}', '{}', 1) into candidates;
  if (candidates->>'totalCount')::integer <> 2 then raise exception 'Archived creator appeared in matching count'; end if;
  begin
    insert into public.campaign_creators (user_id,campaign_id,creator_id)
    values (auth.uid(),'20000000-0000-4000-8000-000000000005','creator-archive-test-linked');
    raise exception 'Cannot link an archived creator to a new project';
  exception when check_violation then null;
  end;
  update public.campaign_creators set notes='History remains editable'
    where id='20000000-0000-4000-8000-000000000006';
  if (select count(*) from public.campaign_creator_quotes) <> 1
    or (select count(*) from public.campaign_brief_versions) <> 1
    or (select count(*) from public.campaign_outreach_messages) <> 1
    or (select count(*) from public.campaign_samples) <> 1
    or (select count(*) from public.campaign_delivery_revisions) <> 1
    or (select count(*) from public.campaign_performance) <> 1 then
    raise exception 'Creator archiving changed project history';
  end if;
end $$;

select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000002', true);
insert into public.creator_crm_creators(id,user_id,name) values ('creator-archive-test-outsider',auth.uid(),'Fixture outsider');
do $$
begin
  begin
    perform public.set_creator_archive(array['creator-archive-test-linked','creator-archive-test-outsider'], false);
    raise exception 'Cross-user archive change must be rejected';
  exception when insufficient_privilege then null;
  end;
  if exists(select 1 from public.creator_crm_creators where id='creator-archive-test-linked') then
    raise exception 'Other owner can read archived creator';
  end if;
end $$;

reset role;
do $$
declare fixture text;
begin
  foreach fixture in array array['creator-archive-test-linked','creator-archive-test-task','creator-archive-test-preset'] loop
    begin
      delete from public.creator_crm_creators where id=fixture;
      raise exception 'Foreign key failed to protect history for %', fixture;
    exception when foreign_key_violation then null;
    end;
  end loop;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub', '20000000-0000-4000-8000-000000000001', true);
select public.set_creator_archive(array['creator-archive-test-linked'], false);
select public.set_creator_archive(array['creator-archive-test-linked'], false);
insert into public.campaign_creators (user_id,campaign_id,creator_id)
values (auth.uid(),'20000000-0000-4000-8000-000000000005','creator-archive-test-linked');
do $$
begin
  if (select (public.rank_campaign_creators('20000000-0000-4000-8000-000000000004','{}','{}','{}','{}',1)->>'totalCount')::integer) <> 3
    then raise exception 'Restored creator is missing from matching'; end if;
end $$;
rollback;
