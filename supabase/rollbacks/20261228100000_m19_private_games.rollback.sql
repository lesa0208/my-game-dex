-- ROLLBACK for 20261228100000_m19_private_games.sql (M19 Phase 1 Private games).
--
-- Kept outside supabase/migrations so that the CLI never applies it. To roll back, run
-- it as a forward migration in one transaction (copy it into supabase/migrations with
-- a later timestamp, or run it with psql -1 as the migration role), then remove private
-- games from the app. A refusal changes nothing.
--
-- Private games and their copies are collectors' own data and nothing else holds them, so
-- this refuses while any private game exists. To discard them (and their copies) knowingly,
-- have their owners export them first and set, in the same transaction:
--
--   set local mgd.discard_private_games = 'yes';
--
-- It removes the five client functions, the helpers, the cleanup trigger, the copies'
-- private_game_id column (with its foreign key, checks and index) and the table, and
-- restores what the migration replaced: copy_identity, the two identity-check trigger
-- functions and their triggers, the history trigger function, the copies' update policy and
-- identity check, and get_my_collection, get_my_collection_item and get_my_collection_summary
-- as they were. Copy histories keep any rows written meanwhile. Re-applying the migration
-- afterwards is a new forward migration.

do $$
declare
  v_games bigint;
  v_copies bigint;
begin
  if to_regclass('public.private_games') is null then
    raise exception 'private games rollback: public.private_games doesn''t exist; nothing to roll back';
  end if;
  -- Held until the transaction ends, so nothing can be added between this count and the
  -- drop below.
  lock table public.private_games, public.collection_items in access exclusive mode;
  select count(*) into v_games from public.private_games;
  select count(*) into v_copies from public.collection_items where private_game_id is not null;
  if v_games > 0 and coalesce(current_setting('mgd.discard_private_games', true), '') <> 'yes' then
    raise exception 'private games rollback refused: % private games with % copies exist. Export them, then set mgd.discard_private_games = ''yes'' to discard them.', v_games, v_copies;
  end if;
  if v_games > 0 then
    raise notice 'private games rollback: discarding % private games and % copies', v_games, v_copies;
  end if;
end;
$$;

revoke all on function public.add_private_game(uuid, text, uuid, jsonb, jsonb), public.add_private_game_copy(uuid, uuid, jsonb, jsonb),
  public.update_private_game(uuid, text, uuid, integer), public.set_my_private_copy_claim(uuid, jsonb), public.remove_private_game(uuid)
  from public, anon, authenticated, service_role;
drop function public.add_private_game(uuid, text, uuid, jsonb, jsonb);
drop function public.add_private_game_copy(uuid, uuid, jsonb, jsonb);
drop function public.update_private_game(uuid, text, uuid, integer);
drop function public.set_my_private_copy_claim(uuid, jsonb);
drop function public.remove_private_game(uuid);
drop function private.parse_private_copy_claim(jsonb);
drop function private.private_game_title(text);

-- The copies of private games go first (their rows can't satisfy the restored identity check).
delete from public.collection_items where private_game_id is not null;
drop trigger remove_empty_private_game on public.collection_items;
drop function private.remove_empty_private_game();

drop trigger check_copy_release_move on public.collection_items;
drop trigger record_copy_identity_change on public.collection_items;

alter table public.collection_items
  drop constraint collection_items_identity,
  drop constraint collection_items_private_game_private,
  drop constraint collection_items_private_game_fkey;
drop index public.collection_items_private_game_idx;
alter table public.collection_items drop column private_game_id;
alter table public.collection_items
  add constraint collection_items_identity check (
    (release_id is not null and claimed_game_id is null and claimed_platform_id is null and claimed_region_code is null
     and claimed_edition_kind is null and claimed_edition_name is null)
    or (release_id is null and claimed_game_id is not null and claimed_platform_id is not null));

drop policy collection_items_update_own on public.collection_items;
create policy collection_items_update_own on public.collection_items
  for update to authenticated
  using (owner_id = (select auth.uid()) and (select private.is_active_user()))
  with check (
    owner_id = (select auth.uid())
    and ((release_id is not null and private.can_use_release(release_id))
         or (release_id is null and private.can_claim(claimed_game_id, claimed_platform_id))));

drop table public.private_games;

create or replace function private.copy_identity(p_item public.collection_items)
returns jsonb
language sql
immutable
set search_path = ''
as $$
  select case when p_item.release_id is not null
    then pg_catalog.jsonb_build_object('release_id', p_item.release_id)
    else pg_catalog.jsonb_build_object('game_id', p_item.claimed_game_id, 'platform_id', p_item.claimed_platform_id,
      'region_code', p_item.claimed_region_code, 'edition_kind', p_item.claimed_edition_kind, 'edition_name', p_item.claimed_edition_name)
  end
$$;

create or replace function private.check_new_copy_release()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform 1 from public.profiles p where p.id = new.owner_id for key share;
  if new.release_id is not null then
    -- 4B-1c (A): from a client session, only a release that can take an exact copy now.
    if private.client_session() then
      perform private.lock_assignable_release(new.release_id);
    else
      perform private.lock_usable_release(new.release_id, new.owner_id);
    end if;
  else
    perform private.lock_claimable_game(new.claimed_game_id, new.claimed_platform_id);
  end if;
  return new;
end;
$$;

create or replace function private.check_moved_copy_release()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.release_id is not null then
    -- 4B-1c (A): an owner's link or move, or a catalog merge, from a client session.
    if private.client_session() then
      perform private.lock_assignable_release(new.release_id);
    else
      perform private.lock_usable_release(new.release_id, new.owner_id);
    end if;
  else
    perform private.lock_claimable_game(new.claimed_game_id, new.claimed_platform_id);
  end if;
  return new;
end;
$$;

create or replace function private.record_copy_identity_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.collection_item_identity_events (item_id, owner_id, source, previous, current)
  values (new.id, new.owner_id,
    case
      when pg_catalog.current_setting('mgd.copy_identity_change', true) = new.id::text then 'owner'
      when coalesce(pg_catalog.current_setting('role', true), 'none') in ('authenticated', 'anon') then 'catalog'
      else 'maintenance'
    end,
    private.copy_identity(old), private.copy_identity(new));
  return null;
end;
$$;

create trigger check_copy_release_move
  before update of release_id, claimed_game_id, claimed_platform_id, claimed_region_code, claimed_edition_kind, claimed_edition_name
  on public.collection_items
  for each row when (
    (new.release_id, new.claimed_game_id, new.claimed_platform_id, new.claimed_region_code, new.claimed_edition_kind, new.claimed_edition_name)
    is distinct from
    (old.release_id, old.claimed_game_id, old.claimed_platform_id, old.claimed_region_code, old.claimed_edition_kind, old.claimed_edition_name))
  execute function private.check_moved_copy_release();

create trigger record_copy_identity_change
  after update of release_id, claimed_game_id, claimed_platform_id, claimed_region_code, claimed_edition_kind, claimed_edition_name
  on public.collection_items
  for each row when (
    (new.release_id, new.claimed_game_id, new.claimed_platform_id, new.claimed_region_code, new.claimed_edition_kind, new.claimed_edition_name)
    is distinct from
    (old.release_id, old.claimed_game_id, old.claimed_platform_id, old.claimed_region_code, old.claimed_edition_kind, old.claimed_edition_name))
  execute function private.record_copy_identity_change();

-- The three reads as they were before M19 (20261202100000 and 20261203100000).

CREATE OR REPLACE FUNCTION public.get_my_collection(p_query text DEFAULT NULL::text, p_platform text DEFAULT NULL::text, p_completeness text DEFAULT NULL::text, p_status text DEFAULT NULL::text, p_sort text DEFAULT 'added'::text, p_limit integer DEFAULT 50, p_cursor text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
declare
  v_me uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_sort text := coalesce(p_sort, 'added');
  v_query text;
  v_hash text;
  v_cursor jsonb;
  c_k1 text;
  c_k2 text;
  c_id uuid;
  v_keys text;
  v_order text;
  v_after text;
  v_ids uuid[];
  v_last_k1 text;
  v_last_k2 text;
  v_more boolean;
  v_items jsonb;
  v_next text;
begin
  if v_me is null then
    raise exception 'not permitted' using errcode = '42501';
  end if;
  if v_sort <> all (array['added', 'title', 'platform', 'acquired'])
     or p_completeness <> all (array['loose', 'incomplete', 'complete', 'sealed', 'not_recorded'])
     or p_status <> all (array['owned', 'pending', 'not_approved', 'invalid', 'unidentified']) then
    raise exception 'invalid filter' using errcode = '22023';
  end if;
  if pg_catalog.char_length(p_query) > 100 then
    raise exception 'query too long' using errcode = '22023';
  end if;
  v_query := nullif(pg_catalog.regexp_replace(normalize(pg_catalog.lower(pg_catalog.btrim(coalesce(p_query, ''))), NFKD), '[̀-ͯ]', '', 'g'), '');
  v_hash := pg_catalog.md5(pg_catalog.jsonb_build_array(v_query, p_platform, p_completeness, p_status, v_sort)::text);
  if p_cursor is not null then
    begin
      v_cursor := pg_catalog.convert_from(pg_catalog.decode(pg_catalog.translate(p_cursor, '-_', '+/') ||
        pg_catalog.repeat('=', (4 - pg_catalog.length(p_cursor) % 4) % 4), 'base64'), 'UTF8')::jsonb;
      if pg_catalog.jsonb_typeof(v_cursor) <> 'array' or pg_catalog.jsonb_array_length(v_cursor) <> 4 or v_cursor ->> 0 is distinct from v_hash then
        raise exception using errcode = '22023';
      end if;
      c_k1 := v_cursor ->> 1;
      c_k2 := v_cursor ->> 2;
      c_id := (v_cursor ->> 3)::uuid;
      if c_id is null or c_k1 is null or (v_sort = 'platform' and c_k2 is null) then
        raise exception using errcode = '22023';
      end if;
      -- The keys must have the sort's types.
      case v_sort
        when 'added' then perform c_k1::timestamptz;
        when 'acquired' then perform c_k1::date;
        else null;
      end case;
    exception when others then
      raise exception 'invalid cursor' using errcode = '22023';
    end;
  end if;
  -- The sort's keys ($k1, $k2), order and position after the cursor.
  case v_sort
    when 'added' then
      v_keys := 'c.created_at::text, null::text';
      v_order := 'c.created_at desc, c.id desc';
      v_after := '(c.created_at, c.id) < ($6::timestamptz, $8)';
    when 'title' then
      v_keys := 'pg_catalog.lower(coalesce(g.sort_title, g.title, '''')), null::text';
      v_order := 'pg_catalog.lower(coalesce(g.sort_title, g.title, '''')), c.id';
      v_after := '(pg_catalog.lower(coalesce(g.sort_title, g.title, '''')), c.id) > ($6, $8)';
    when 'platform' then
      v_keys := 'pg_catalog.lower(coalesce(pl.name, '''')), pg_catalog.lower(coalesce(g.sort_title, g.title, ''''))';
      v_order := 'pg_catalog.lower(coalesce(pl.name, '''')), pg_catalog.lower(coalesce(g.sort_title, g.title, '''')), c.id';
      v_after := '(pg_catalog.lower(coalesce(pl.name, '''')), pg_catalog.lower(coalesce(g.sort_title, g.title, '''')), c.id) > ($6, $7, $8)';
    else
      v_keys := 'coalesce(pv.acquired_on, date ''0001-01-01'')::text, null::text';
      v_order := 'coalesce(pv.acquired_on, date ''0001-01-01'') desc, c.id desc';
      v_after := '(coalesce(pv.acquired_on, date ''0001-01-01''), c.id) < ($6::date, $8)';
  end case;
  -- $1 owner, $2 platform, $3 completeness, $4 status, $5 folded query, $6 to $8 the
  -- cursor, $9 the page size. Unused joins are removed by the planner.
  execute pg_catalog.format($q$
    select array_agg(x.id order by x.n) filter (where x.n <= $9),
           max(x.k1) filter (where x.n = $9), max(x.k2) filter (where x.n = $9),
           coalesce(bool_or(x.n > $9), false)
    from (
      select p.id, p.k1, p.k2, p.n
      from (
        select c.id, %1$s, row_number() over (order by %2$s)
        from public.collection_items c
        left join public.releases r on r.id = c.release_id
        left join public.games g on g.id = coalesce(r.game_id, c.claimed_game_id)
        left join public.platforms pl on pl.id = coalesce(r.platform_id, c.claimed_platform_id)
        left join public.collection_item_private pv on pv.item_id = c.id
        where c.owner_id = $1
          and ($2 is null or pl.slug = $2)
          and ($3 is null or ($3 = 'not_recorded' and c.completeness is null) or c.completeness::text = $3)
          and ($4 is null or $4 = case
                when c.record_status = 'invalid_preserved' then 'invalid'
                when c.release_id is null then 'unidentified'
                when r.status = 'published' then 'owned'
                when r.status = 'rejected' then 'not_approved'
                when r.status is null then 'invalid'
                else 'pending'
              end)
          and ($5 is null
               or pg_catalog.strpos(pg_catalog.regexp_replace(normalize(pg_catalog.lower(coalesce(g.title, '')), NFKD), '[̀-ͯ]', '', 'g'), $5) > 0
               or pg_catalog.strpos(pg_catalog.regexp_replace(normalize(pg_catalog.lower(coalesce(r.local_title, '')), NFKD), '[̀-ͯ]', '', 'g'), $5) > 0)
          and ($8 is null or %3$s)
        order by %2$s
        limit $9 + 1
      ) p(id, k1, k2, n)
    ) x
  $q$, v_keys, v_order, v_after)
  into v_ids, v_last_k1, v_last_k2, v_more
  using v_me, p_platform, p_completeness, p_status, v_query, c_k1, c_k2, c_id, v_limit;
  select coalesce(pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
      'id', c.id,
      'status', case
        when c.record_status = 'invalid_preserved' then 'invalid'
        when c.release_id is null then 'unidentified'
        when r.status = 'published' then 'owned'
        when r.status = 'rejected' then 'not_approved'
        when r.status is null then 'invalid'
        else 'pending'
      end,
      'added_at', c.created_at,
      'updated_at', c.updated_at,
      'completeness', c.completeness,
      'conditions', pg_catalog.jsonb_build_object('overall', c.overall_condition, 'box', c.box_condition, 'media', c.media_condition, 'manual', c.manual_condition),
      'copies_of_release', case when c.release_id is null then 0 else (select count(*) from public.collection_items x where x.owner_id = v_me and x.release_id = c.release_id) end,
      'game', case when g.id is null then null else pg_catalog.jsonb_build_object('id', g.id, 'slug', g.slug, 'title', g.title) end,
      'release', case when r.id is null then null else pg_catalog.jsonb_build_object(
        'id', r.id,
        'platform', pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name),
        'region', pg_catalog.jsonb_build_object('code', r.region_code, 'label', rc.label),
        'edition_name', r.edition_name, 'variant_name', r.variant_name, 'local_title', r.local_title,
        'format', pg_catalog.jsonb_build_object('code', r.media_format_code, 'name', mf.name),
        'media_count', r.media_count) end,
      'acquired_on', pv.acquired_on,
      'price', case when pv.purchase_price is null then null else pg_catalog.jsonb_build_object('amount', pv.purchase_price::text, 'currency', pv.currency) end,
      'storage_location', pv.storage_location,
      'identity', case when c.release_id is null then 'claim' else 'release' end,
      'claim', case when c.release_id is null then pg_catalog.jsonb_build_object(
        'platform', pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name),
        'region', case when c.claimed_region_code is null then null else pg_catalog.jsonb_build_object('code', c.claimed_region_code, 'label', rc.label) end,
        'edition_kind', c.claimed_edition_kind, 'edition_name', c.claimed_edition_name,
        -- Whether the catalog lists this platform for the game: a claim on one it
        -- doesn't is the owner's own, not a verified pairing.
        'catalog_pairing', exists (select 1 from public.game_platforms gp
          where gp.game_id = c.claimed_game_id and gp.platform_id = c.claimed_platform_id and gp.status = 'published')) end,
      'has_notes', pv.notes is not null
    ) order by pg_catalog.array_position(v_ids, c.id)), '[]'::jsonb)
  into v_items
  from public.collection_items c
  left join public.releases r on r.id = c.release_id
  left join public.games g on g.id = coalesce(r.game_id, c.claimed_game_id)
  left join public.platforms pl on pl.id = coalesce(r.platform_id, c.claimed_platform_id)
  left join public.region_codes rc on rc.code = coalesce(r.region_code, c.claimed_region_code)
  left join public.media_formats mf on mf.code = r.media_format_code
  left join public.collection_item_private pv on pv.item_id = c.id
  where c.owner_id = v_me and c.id = any (coalesce(v_ids, '{}'));
  if v_more then
    v_next := pg_catalog.rtrim(pg_catalog.translate(pg_catalog.encode(pg_catalog.convert_to(
      pg_catalog.jsonb_build_array(v_hash, v_last_k1, v_last_k2, v_ids[v_limit])::text, 'UTF8'), 'base64'), E'+/\n', '-_'), '=');
  end if;
  return pg_catalog.jsonb_build_object('items', v_items, 'next_cursor', v_next);
end;
$function$;

CREATE OR REPLACE FUNCTION public.get_my_collection_item(p_item uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select pg_catalog.jsonb_build_object(
    'id', c.id,
    'status', case
      when c.record_status = 'invalid_preserved' then 'invalid'
      when c.release_id is null then 'unidentified'
      when r.status = 'published' then 'owned'
      when r.status = 'rejected' then 'not_approved'
      when r.status is null then 'invalid'
      else 'pending'
    end,
    'added_at', c.created_at,
    'updated_at', c.updated_at,
    'completeness', c.completeness,
    'conditions', pg_catalog.jsonb_build_object('overall', c.overall_condition, 'box', c.box_condition, 'media', c.media_condition, 'manual', c.manual_condition),
    'copies_of_release', case when c.release_id is null then 0 else (select count(*) from public.collection_items x where x.owner_id = c.owner_id and x.release_id = c.release_id) end,
    'game', case when g.id is null then null else pg_catalog.jsonb_build_object('id', g.id, 'slug', g.slug, 'title', g.title) end,
    'release', case when r.id is null then null else pg_catalog.jsonb_build_object(
      'id', r.id,
      'platform', pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name),
      'region', pg_catalog.jsonb_build_object('code', r.region_code, 'label', rc.label),
      'edition_name', r.edition_name, 'variant_name', r.variant_name, 'local_title', r.local_title,
      'format', pg_catalog.jsonb_build_object('code', r.media_format_code, 'name', mf.name),
      'media_count', r.media_count, 'packaging', r.packaging, 'packaging_code', r.packaging_code,
      'identifiers', pg_catalog.jsonb_build_object('product_code', r.product_code, 'barcode', r.barcode)) end,
    'acquired_on', pv.acquired_on,
    'price', case when pv.purchase_price is null then null else pg_catalog.jsonb_build_object('amount', pv.purchase_price::text, 'currency', pv.currency) end,
    'storage_location', pv.storage_location,
    'notes', pv.notes,
    'identity', case when c.release_id is null then 'claim' else 'release' end,
    'claim', case when c.release_id is null then pg_catalog.jsonb_build_object(
      'platform', pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name),
      'region', case when c.claimed_region_code is null then null else pg_catalog.jsonb_build_object('code', c.claimed_region_code, 'label', rc.label) end,
      'edition_kind', c.claimed_edition_kind, 'edition_name', c.claimed_edition_name,
      -- Whether the catalog lists this platform for the game: a claim on one it
      -- doesn't is the owner's own, not a verified pairing.
      'catalog_pairing', exists (select 1 from public.game_platforms gp
        where gp.game_id = c.claimed_game_id and gp.platform_id = c.claimed_platform_id and gp.status = 'published')) end,
    'components', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
        'kind', x.kind, 'label', x.label, 'quantity', x.quantity, 'listed', x.listed, 'recorded', x.recorded, 'condition', x.condition
      ) order by x.listed desc, x.kind, x.label)
      from (
        select coalesce(l.kind, m.kind) as kind, coalesce(l.label, m.label) as label, l.quantity,
               l.kind is not null as listed, m.kind is not null as recorded, m.condition
        from (select k.kind, k.label, k.quantity from public.release_components k where k.release_id = c.release_id) l
        full join (select k.kind, k.label, k.condition from public.collection_item_components k where k.item_id = c.id) m
          on m.kind = l.kind and m.label = l.label
      ) x
    ), '[]'::jsonb)
  )
  from public.collection_items c
  left join public.releases r on r.id = c.release_id
  left join public.games g on g.id = coalesce(r.game_id, c.claimed_game_id)
  left join public.platforms pl on pl.id = coalesce(r.platform_id, c.claimed_platform_id)
  left join public.region_codes rc on rc.code = coalesce(r.region_code, c.claimed_region_code)
  left join public.media_formats mf on mf.code = r.media_format_code
  left join public.collection_item_private pv on pv.item_id = c.id
  where c.id = p_item and c.owner_id = (select auth.uid())
$function$;

CREATE OR REPLACE FUNCTION public.get_my_collection_summary()
 RETURNS jsonb
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with mine as (
    select
      case
        when c.record_status = 'invalid_preserved' then 'invalid'
        when c.release_id is null then 'unidentified'
        when r.status = 'published' then 'owned'
        when r.status = 'rejected' then 'not_approved'
        when r.status is null then 'invalid'
        else 'pending'
      end as status,
      coalesce(r.platform_id, c.claimed_platform_id) as platform_id
    from public.collection_items c
    left join public.releases r on r.id = c.release_id
    where c.owner_id = (select auth.uid())
  )
  select pg_catalog.jsonb_build_object(
    'total', (select count(*) from mine),
    'owned', (select count(*) from mine where status = 'owned'),
    'pending', (select count(*) from mine where status = 'pending'),
    'not_approved', (select count(*) from mine where status = 'not_approved'),
    'invalid', (select count(*) from mine where status = 'invalid'),
    -- M12a: unidentified copies on their own. 'owned' stays confirmed releases only.
    'unidentified', (select count(*) from mine where status = 'unidentified'),
    'limit', 100000,
    'platforms', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object('slug', pl.slug, 'name', pl.name, 'short_name', pl.short_name, 'count', x.n)
             order by pl.name)
      from (select m.platform_id, count(*) as n from mine m where m.platform_id is not null group by m.platform_id) x
      join public.platforms pl on pl.id = x.platform_id
    ), '[]'::jsonb)
  )
$function$;
