-- M18b Phase 4B-1d: staff reads for the editorial evidence interface. Read only; every write
-- stays with record_, accept_, reject_ and withdraw_release_evidence (20261225100100), which
-- check everything themselves.
--
-- 1. get_release_evidence(release): a release's physical evidence for a catalog editor: each
--    piece with its private reference, who supplied, recorded, accepted and decided it (by
--    handle), whether it attests the release's current revision, and what the caller may do with
--    it (accept, reject, withdraw), decided by the same rules the writes apply
--    (private.evidence_independence_problem). Also whether the release can be published on its
--    evidence now, and whether the caller could publish it (not on evidence only they accepted).
-- 2. list_releases_needing_evidence(after, limit): published releases without accepted evidence
--    for their current revision, oldest problem first: never had any, stale (accepted for an
--    earlier revision) or withdrawn. The worklist for re-attesting, recording new evidence or
--    excluding.
--
-- Catalog editors only (private.require_active_staff: an active account, a live session). No
-- client can read the evidence table directly. Nothing here grants any image display rights.
--
-- Rollback: supabase/rollbacks/20261227100000_m18b_evidence_reads.rollback.sql.

create function public.get_release_evidence(p_release uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_me uuid;
  v_release public.releases;
begin
  v_me := private.require_active_staff('catalog_editor');
  select * into v_release from public.releases r where r.id = p_release;
  if not found then
    return null;
  end if;
  return pg_catalog.jsonb_build_object(
    'release', pg_catalog.jsonb_build_object('id', v_release.id, 'status', v_release.status, 'revision', v_release.revision),
    'qualifies', private.release_evidence_current(v_release),
    'publishable_by_me', exists (select 1 from private.release_physical_evidence e
                                 where e.release_id = v_release.id and e.status = 'accepted' and e.attested_revision = v_release.revision
                                   and e.accepted_by is distinct from v_me),
    'items', coalesce((
      select pg_catalog.jsonb_agg(pg_catalog.jsonb_build_object(
          'id', e.id,
          'kind', e.kind,
          'note', e.note,
          'source_reference', e.source_reference,
          'supplied_by', (select p.handle from public.profiles p where p.id = e.supplied_by),
          'recorded_by', (select p.handle from public.profiles p where p.id = e.recorded_by),
          'recorded_by_me', e.recorded_by is not distinct from v_me,
          'recorded_at', e.recorded_at,
          'recorded_revision', e.recorded_revision,
          'status', e.status,
          'attested_revision', e.attested_revision,
          'current', e.status = 'accepted' and e.attested_revision = v_release.revision,
          'accepted_by', (select p.handle from public.profiles p where p.id = e.accepted_by),
          'accepted_at', e.accepted_at,
          'decided_by', (select p.handle from public.profiles p where p.id = e.decided_by),
          'decided_at', e.decided_at,
          'decision_reason', e.decision_reason,
          -- What the caller may do, as the writes decide it.
          'accept_problem', case
            when e.status not in ('pending', 'accepted') or v_release.status not in ('unverified', 'under_review', 'published') then 'evidence unavailable'
            when e.status = 'accepted' and e.attested_revision = v_release.revision then 'already current'
            else private.evidence_independence_problem(v_me, v_release, e) end,
          'can_reject', e.status = 'pending' and e.recorded_by is distinct from v_me,
          'can_withdraw', e.status in ('pending', 'accepted'))
        order by e.recorded_at desc, e.id desc)
      from private.release_physical_evidence e where e.release_id = v_release.id), '[]'::jsonb));
end;
$$;

-- p_after: the last release id of the previous page (the list is ordered by release id).
create function public.list_releases_needing_evidence(p_after uuid default null, p_limit integer default 50)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
  v_items jsonb;
begin
  perform private.require_active_staff('catalog_editor');
  select coalesce(pg_catalog.jsonb_agg(x.item order by x.id), '[]'::jsonb) into v_items
  from (
    select r.id, pg_catalog.jsonb_build_object(
        'id', r.id,
        'game', (select pg_catalog.jsonb_build_object('id', g.id, 'title', g.title) from public.games g where g.id = r.game_id),
        'platform', (select p.short_name from public.platforms p where p.id = r.platform_id),
        'region', r.region_code,
        'edition_name', r.edition_name,
        'variant_name', r.variant_name,
        'product_code', r.product_code,
        'revision', r.revision,
        'state', case
          when exists (select 1 from private.release_physical_evidence e where e.release_id = r.id and e.status = 'accepted') then 'stale'
          when exists (select 1 from private.release_physical_evidence e where e.release_id = r.id and e.status = 'withdrawn' and e.accepted_at is not null) then 'withdrawn'
          when exists (select 1 from private.release_physical_evidence e where e.release_id = r.id and e.status = 'pending') then 'pending'
          else 'none' end,
        'copies', (select pg_catalog.count(*) from public.collection_items c where c.release_id = r.id)) as item
    from public.releases r
    where r.status = 'published' and r.merged_into_id is null
      and not private.release_evidence_current(r)
      and (p_after is null or r.id > p_after)
    order by r.id
    limit v_limit
  ) x;
  return pg_catalog.jsonb_build_object('items', v_items,
    'next_after', case when pg_catalog.jsonb_array_length(v_items) = v_limit then (v_items -> (v_limit - 1) ->> 'id') end);
end;
$$;

revoke all on function public.get_release_evidence(uuid) from public, anon, authenticated, service_role;
revoke all on function public.list_releases_needing_evidence(uuid, integer) from public, anon, authenticated, service_role;
grant execute on function public.get_release_evidence(uuid) to authenticated;
grant execute on function public.list_releases_needing_evidence(uuid, integer) to authenticated;
