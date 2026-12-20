begin;

create table public.campaign_match_presets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid(),
  campaign_id uuid not null,
  name text not null check (length(btrim(name)) between 1 and 120),
  filters jsonb not null check (jsonb_typeof(filters) = 'object'),
  weights jsonb not null check (jsonb_typeof(weights) = 'object'),
  updated_at timestamptz not null default now(),
  foreign key (campaign_id, user_id) references public.campaigns (id, user_id) on delete cascade,
  unique (id, user_id), unique (campaign_id, name)
);
create table public.campaign_match_candidates (
  preset_id uuid not null,
  user_id uuid not null default auth.uid(),
  creator_id text not null,
  primary key (preset_id, creator_id),
  foreign key (preset_id, user_id) references public.campaign_match_presets (id, user_id) on delete cascade,
  foreign key (creator_id, user_id) references public.creator_crm_creators (id, user_id) on delete cascade
);
create index campaign_match_candidates_creator_idx on public.campaign_match_candidates (creator_id, user_id);
create table public.campaign_brief_materials (
  campaign_id uuid not null,
  user_id uuid not null default auth.uid(),
  language text not null check (language in ('en','zh')),
  material text not null check (length(material) <= 50000),
  primary key (campaign_id, language),
  foreign key (campaign_id, user_id) references public.campaigns (id, user_id) on delete cascade
);

do $$
declare tbl text;
begin
  foreach tbl in array array['campaign_match_presets','campaign_match_candidates','campaign_brief_materials'] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from public, anon, authenticated', tbl);
    execute format('grant select,insert,update,delete on public.%I to authenticated', tbl);
    execute format('create policy owner_access on public.%I to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))', tbl);
  end loop;
end $$;

create function public.save_matching_preset(p_campaign uuid, p_name text, p_filters jsonb, p_weights jsonb, p_creators text[])
returns uuid language plpgsql security invoker set search_path = '' as $$
declare preset uuid;
begin
  insert into public.campaign_match_presets (campaign_id,name,filters,weights)
  values (p_campaign,btrim(p_name),p_filters,p_weights)
  on conflict (campaign_id,name) do update set filters = excluded.filters, weights = excluded.weights, updated_at = now()
  returning id into preset;
  delete from public.campaign_match_candidates where preset_id = preset;
  insert into public.campaign_match_candidates (preset_id,creator_id)
    select preset, id from (select distinct unnest(p_creators) as id) candidates;
  return preset;
end $$;
revoke all on function public.save_matching_preset(uuid,text,jsonb,jsonb,text[]) from public, anon;
grant execute on function public.save_matching_preset(uuid,text,jsonb,jsonb,text[]) to authenticated;

create function public.rank_campaign_creators(p_campaign uuid, p_filters jsonb, p_rules jsonb, p_market_patterns text[],
  p_country_patterns text[], p_page integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with filtered as (
    select c.id, c.name, c.platform, c.country, c.creator_type, c.followers
    from public.creator_crm_creators c
    where c.user_id = (select auth.uid())
      and exists (select 1 from public.campaigns where id = p_campaign and user_id = (select auth.uid()))
      and (coalesce(p_filters->>'search','') = '' or strpos(lower(concat_ws(' ',c.name,c.gender,c.handle,c.platform,c.country,c.language,c.niche,c.email,c.contact_method,c.contact_details,c.whatsapp,c.progress,c.rate,c.target_product,c.collaboration_type,c.note,c.profile_url)),lower(p_filters->>'search')) > 0)
      and (coalesce(p_filters->>'platform','') = '' or lower(c.platform) = lower(p_filters->>'platform'))
      and (coalesce(cardinality(p_country_patterns),0) = 0 or c.country ~* any(p_country_patterns))
      and (coalesce(p_filters->>'creatorType','') = '' or c.creator_type = p_filters->>'creatorType')
      and (coalesce(p_filters->>'status','') = '' or c.status = p_filters->>'status')
      and (coalesce(p_filters->>'topic','') = '' or c.content_topics @> array[p_filters->>'topic'])
      and (coalesce(p_filters->>'format','') = '' or c.content_formats @> array[p_filters->>'format'])
  ), ranked as materialized (
    select f.*, result.points, result.maximum, result.reasons, result.missing from filtered f
    cross join lateral (
      select coalesce(sum(weight) filter (where known and matches),0) points, coalesce(sum(weight),0) maximum,
        coalesce(array_agg(key) filter (where known and matches),'{}') reasons,
        coalesce(array_agg(key) filter (where not known),'{}') missing
      from (values
        ('platform', coalesce(p_rules->>'platform','') <> '', nullif(btrim(f.platform),'') is not null, lower(f.platform) = lower(p_rules->>'platform'), 'platformWeight'),
        ('market', cardinality(p_market_patterns) > 0, nullif(btrim(f.country),'') is not null, f.country ~* any(p_market_patterns), 'marketWeight'),
        ('type', coalesce(p_rules->>'type','') <> '', coalesce(f.creator_type,'unknown') <> 'unknown', f.creator_type = p_rules->>'type', 'typeWeight'),
        ('followers', coalesce((p_rules->>'minimum')::numeric,0) > 0, f.followers is not null, f.followers >= (p_rules->>'minimum')::numeric, 'followerWeight')
      ) as checks(key,enabled,known,matches,weight_key)
      cross join lateral (select least(100, greatest(0,coalesce((p_rules->>weight_key)::numeric,0))) as weight) weights
      where enabled and weight > 0
    ) result
  ), page as (
    select * from ranked order by points desc, name asc nulls last, id
    limit 50 offset ((greatest(1,p_page)::bigint - 1) * 50)
  )
  select jsonb_build_object('totalCount',(select count(*) from ranked),
    'rows',coalesce((select jsonb_agg(to_jsonb(page) order by points desc,name asc nulls last,id) from page),'[]'::jsonb));
$$;
revoke all on function public.rank_campaign_creators(uuid,jsonb,jsonb,text[],text[],integer) from public, anon;
grant execute on function public.rank_campaign_creators(uuid,jsonb,jsonb,text[],text[],integer) to authenticated;

create function public.initialize_workspace_history(p_expected_preview text default null)
returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  result jsonb;
begin
  if owner_id is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  with source_rows as (
    select c.campaign_id, c.creator_id, c.id as link_id, t.kind, t.title, coalesce(c.next_step,'') detail,
      coalesce(c.follow_up_date,c.created_at::date+3) due, 'campaigns' module, c.campaign_id::text record_id,
      'creator:' || c.id || ':' || t.kind as source_key
    from public.campaign_creators c
    join (values ('contacted','creator_follow_up','Follow up with creator'),('negotiating','negotiation','Review quote and negotiate'),
      ('contracted','confirmation','Confirm collaboration details')) t(status,kind,title) on t.status = c.project_status
    where c.user_id = owner_id
    union all
    select b.campaign_id,null,null,'brief_review','Review campaign brief',b.title,b.created_at::date+1,'briefs',b.id::text,'brief:' || b.id
    from public.campaign_brief_versions b where b.user_id = owner_id and b.review_status = 'in_review'
    union all
    select thread.campaign_id,c.creator_id,c.id,'outreach_follow_up','Follow up on outreach',thread.subject,
      max(m.created_at)::date+3,'outreach',thread.id::text,'outreach:' || thread.id || ':outreach_follow_up'
    from public.campaign_outreach_threads thread
    join public.campaign_creators c on c.id=thread.campaign_creator_id and c.user_id=owner_id
    join public.campaign_outreach_messages m on m.thread_id=thread.id and m.user_id=owner_id and m.event_type='sent'
    where thread.user_id=owner_id and not exists (
      select 1 from public.campaign_outreach_messages reply
      where reply.thread_id=thread.id and reply.user_id=owner_id and reply.event_type='reply'
    ) group by thread.campaign_id,c.creator_id,c.id,thread.subject,thread.id
    union all
    select thread.campaign_id,c.creator_id,c.id,'outreach_reply','Review creator reply',thread.subject,
      max(m.created_at)::date,'outreach',thread.id::text,'outreach:' || thread.id || ':outreach_reply'
    from public.campaign_outreach_threads thread
    join public.campaign_creators c on c.id=thread.campaign_creator_id and c.user_id=owner_id
    join public.campaign_outreach_messages m on m.thread_id=thread.id and m.user_id=owner_id and m.event_type='reply'
    where thread.user_id=owner_id group by thread.campaign_id,c.creator_id,c.id,thread.subject,thread.id
  ), candidates as materialized (
    select * from source_rows s where not exists (
      select 1 from public.workspace_tasks task where task.user_id=owner_id and task.source_key=s.source_key
    )
  ), stats as (
    select count(*) as total,
      encode(sha256(convert_to(coalesce(jsonb_agg(to_jsonb(candidates) order by source_key)::text,'[]'),'UTF8')),'hex') as fingerprint
    from candidates
  ),
  inserted as (
    insert into public.workspace_tasks (user_id,campaign_id,creator_id,campaign_creator_id,task_type,title,description,due_date,source_kind,source_module,source_record_id,source_key)
    select owner_id,c.campaign_id,c.creator_id,c.link_id,c.kind,c.title,c.detail,c.due,'system',c.module,c.record_id,c.source_key
    from candidates c cross join stats where stats.fingerprint=p_expected_preview
    on conflict (user_id,source_key) do nothing returning id
  )
  select jsonb_build_object('count',stats.total,'created',(select count(*) from inserted),
    'fingerprint',stats.fingerprint,'changed',p_expected_preview is not null and stats.fingerprint<>p_expected_preview,
    'items',coalesce((select jsonb_agg(to_jsonb(preview)) from (
      select kind,title,detail,due from candidates order by due,source_key limit 50
    ) preview),'[]'::jsonb)) into result from stats;
  return result;
end $$;
revoke all on function public.initialize_workspace_history(text) from public, anon;
grant execute on function public.initialize_workspace_history(text) to authenticated;

commit;
