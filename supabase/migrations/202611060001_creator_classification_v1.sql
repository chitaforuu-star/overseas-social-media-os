-- LOCAL REVIEW ONLY. Do not execute until explicitly approved.
-- No classification backfill; niche and existing ownership/RLS are unchanged.
-- Checked against 202610270001: no equivalent classification indexes exist.
-- Verify live index definitions before applying if the database has drifted.
-- Future rule backfills must exclude classification_source = 'manual'
-- in the database UPDATE predicate, and only fill unclassified empty fields.
begin;

alter table public.creator_crm_creators
  add column creator_type text not null default 'unknown',
  add column content_topics text[] not null default '{}'::text[],
  add column content_formats text[] not null default '{}'::text[],
  add column classification_source text not null default 'unclassified',
  add column classification_version text,
  add column classified_at timestamptz,
  add constraint creator_crm_creators_type_v1_check check (
    creator_type in (
      'tech', 'fashion', 'beauty', 'lifestyle', 'fitness_sports', 'outdoor',
      'gaming', 'home_interior', 'food', 'travel', 'education',
      'parenting_family', 'pets', 'automotive', 'photography_creator',
      'entertainment', 'other', 'unknown'
    )
  ),
  add constraint creator_crm_creators_classification_source_check check (
    classification_source in ('unclassified', 'rule', 'manual')
  ),
  add constraint creator_crm_creators_topics_v1_check check (
    (cardinality(content_topics) = 0 or array_ndims(content_topics) = 1)
    and array_position(content_topics, null) is null
    and content_topics <@ array[
      'consumer_electronics', 'audio', 'swimming', 'cycling', 'fitness',
      'travel', 'outfit_styling', 'home', 'photography', 'music',
      'yoga', 'surfing', 'skiing'
    ]::text[]
  ),
  add constraint creator_crm_creators_formats_v1_check check (
    (cardinality(content_formats) = 0 or array_ndims(content_formats) = 1)
    and array_position(content_formats, null) is null
    and content_formats <@ array['review', 'unboxing', 'product_sharing']::text[]
  );

create index creator_crm_creators_user_type_id_idx
  on public.creator_crm_creators (user_id, creator_type, id);
create index creator_crm_creators_content_topics_gin_idx
  on public.creator_crm_creators using gin (content_topics);
create index creator_crm_creators_content_formats_gin_idx
  on public.creator_crm_creators using gin (content_formats);

commit;
