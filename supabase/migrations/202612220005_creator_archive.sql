begin;

alter table public.creator_crm_creators add column archived_at timestamptz;
create index creator_crm_creators_owner_archive_name_idx
  on public.creator_crm_creators (user_id, (archived_at is null), name, id);

-- Application accounts manage lifecycle by archive/restore. Even privileged deletion
-- cannot cascade into an existing project link, task or shortlist.
revoke delete on public.creator_crm_creators from public, anon, authenticated;

alter table public.campaign_creators
  drop constraint campaign_creators_creator_owner_fk,
  add constraint campaign_creators_creator_owner_fk
    foreign key (creator_id, user_id) references public.creator_crm_creators (id, user_id) on delete restrict;

alter table public.workspace_tasks
  drop constraint workspace_tasks_creator_id_user_id_fkey,
  add constraint workspace_tasks_creator_id_user_id_fkey
    foreign key (creator_id, user_id) references public.creator_crm_creators (id, user_id) on delete restrict;

alter table public.campaign_match_candidates
  drop constraint campaign_match_candidates_creator_id_user_id_fkey,
  add constraint campaign_match_candidates_creator_id_user_id_fkey
    foreign key (creator_id, user_id) references public.creator_crm_creators (id, user_id) on delete restrict;

create function public.set_creator_archive(p_ids text[], p_archive boolean)
returns void language plpgsql security invoker set search_path = '' as $$
declare
  owner_id uuid := auth.uid();
  expected integer;
  matched integer;
begin
  if owner_id is null then raise exception 'Authentication required.' using errcode = '42501'; end if;
  if p_archive is null or coalesce(cardinality(p_ids), 0) not between 1 and 1000
     or array_position(p_ids, null) is not null then
    raise exception 'Select between 1 and 1,000 creators.' using errcode = '22023';
  end if;

  select count(distinct id) into expected from unnest(p_ids) as input(id);
  -- Lock the same rows as the campaign-link guard before reading their archive state.
  -- A stable order keeps intersecting bulk operations from deadlocking.
  perform 1 from public.creator_crm_creators
    where user_id = owner_id and id = any(p_ids) order by id for no key update;
  get diagnostics matched = row_count;
  if matched <> expected then raise exception 'One or more creators are unavailable.' using errcode = '42501'; end if;

  update public.creator_crm_creators
    set archived_at = case when p_archive then now() else null end
    where user_id = owner_id and id = any(p_ids) and (archived_at is null) = p_archive;
end $$;
revoke all on function public.set_creator_archive(text[],boolean) from public, anon;
grant execute on function public.set_creator_archive(text[],boolean) to authenticated;

create function public.require_active_campaign_creator()
returns trigger language plpgsql security invoker set search_path = '' as $$
begin
  if tg_op = 'UPDATE' and (old.creator_id, old.user_id, old.campaign_id)
    is not distinct from (new.creator_id, new.user_id, new.campaign_id) then
    return new;
  end if;
  -- Serialize link creation with archival while allowing concurrent links.
  perform 1 from public.creator_crm_creators
    where id = new.creator_id and user_id = new.user_id and archived_at is null for share;
  if not found then
    raise exception 'Restore the creator before adding them to a campaign.' using errcode = '23514';
  end if;
  return new;
end $$;
revoke all on function public.require_active_campaign_creator() from public, anon, authenticated;
create trigger require_active_campaign_creator
before insert or update of creator_id, user_id, campaign_id on public.campaign_creators
for each row execute function public.require_active_campaign_creator();

create or replace function public.rank_campaign_creators(p_campaign uuid, p_filters jsonb, p_rules jsonb, p_market_patterns text[],
  p_country_patterns text[], p_page integer)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with filtered as (
    select c.id, c.name, c.platform, c.country, c.creator_type, c.followers
    from public.creator_crm_creators c
    where c.user_id = (select auth.uid()) and c.archived_at is null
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

notify pgrst, 'reload schema';
commit;
