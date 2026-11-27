/**
 * M18b 4B-1c: set_my_copy_identity and relink_my_copy are no longer callable by clients. Check
 * scripts that exercised them now call the explicit operations that replaced them, with the copy
 * and release as they are when the call is built (read here as a maintenance session):
 *
 * - an unidentified copy identified as a release of its own game: link_my_copy_to_release;
 * - any other move to a release: move_my_copy, confirming a change of game (as the copy page's
 *   explicit Move does);
 * - a claim correction or leaving a copy unidentified: set_my_copy_claim.
 *
 * Each returns SQL (run as the owner by the script) or RPC arguments.
 */

const literal = (json) => `'${String(json).replace(/'/g, "''")}'::jsonb`;

/** The copy's identity as the database records it (private.copy_identity), as JSON text. */
export function expectedCopy(psql, item) {
  return psql(`select coalesce((select private.copy_identity(c) from public.collection_items c where c.id = '${item}'), '{}'::jsonb)::text;`);
}

/** The release's current revision, or 0 when it doesn't exist. */
export function releaseRevision(psql, release) {
  return Number(psql(`select coalesce((select revision from public.releases where id = '${release}'), 0);`));
}

/** Whether moving `item` to `release` is identification (an unidentified copy, same game). */
function identifies(psql, item, release) {
  return psql(`select coalesce((select c.release_id is null and c.claimed_game_id = r.game_id from public.collection_items c, public.releases r
    where c.id = '${item}' and r.id = '${release}'), false)::text;`) === "true";
}

/** SQL in place of `select public.relink_my_copy(item, release)`. */
export function relinkSql(psql, item, release) {
  const expected = literal(expectedCopy(psql, item));
  const revision = releaseRevision(psql, release);
  return identifies(psql, item, release)
    ? `select public.link_my_copy_to_release('${item}', '${release}', ${revision}, ${expected});`
    : `select public.move_my_copy('${item}', '${release}', ${expected}, ${revision}, true);`;
}

/** The RPC name and arguments in place of rpc("relink_my_copy", { p_item, p_release }). */
export function relinkRpc(psql, item, release) {
  const expected = JSON.parse(expectedCopy(psql, item));
  const revision = releaseRevision(psql, release);
  return identifies(psql, item, release)
    ? ["link_my_copy_to_release", { p_item: item, p_release: release, p_expected_release_revision: revision, p_expected_copy: expected }]
    : ["move_my_copy", { p_item: item, p_release: release, p_expected_copy: expected, p_expected_release_revision: revision, p_confirm_other_game: true }];
}

/** SQL in place of `select public.set_my_copy_identity(item, claim)` for a claim target. */
export function claimSql(psql, item, claim) {
  return `select public.set_my_copy_claim('${item}', ${literal(JSON.stringify(claim))}, ${literal(expectedCopy(psql, item))});`;
}
