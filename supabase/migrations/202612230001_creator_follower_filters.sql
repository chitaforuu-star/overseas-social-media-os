begin;

-- Extend the existing server-side matching RPC with the same follower range
-- used by Creator Database. No creator rows are changed by this migration.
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
      and (nullif(p_filters->>'minFollowers','') is null or c.followers >= (p_filters->>'minFollowers')::bigint)
      and (nullif(p_filters->>'maxFollowers','') is null or c.followers <= (p_filters->>'maxFollowers')::bigint)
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
