/**
 * M18b Phase 4B-1 concurrency checks for linking a copy to its release
 * (link_my_copy_to_release), against the local scratch or test stack. Real database sessions
 * race a link against another link of the same copy, the same request retried, an exclusion
 * (in either order), a catalog edit, a merge, the release leaving the catalog, the withdrawal
 * of its physical evidence (in either order), the owner's own identity correction and the
 * copy's removal. pgTAP (65_m18b_copy_release_linking.test.sql) covers the
 * rules in one session; this covers what one session can't: that the locks serialize them,
 * that every condition is checked again after waiting, with no deadlock and no lost,
 * duplicated or overwritten copy.
 *
 *   MGD_STACK=scratch node scripts/db-copy-linking-checks.mjs
 *
 * Synthetic records only (fictional "zcl…" titles and accounts), removed at the end. Refuses
 * every stack but scratch and test.
 */
import { spawn, execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";

import { claimSql } from "./lib/identity-calls.mjs";
import { dbContainer, guardDevStack, stackName } from "./lib/stack.mjs";

if (stackName !== "scratch" && stackName !== "test") {
  console.error(`Refusing: the copy-linking checks run only on the scratch or test stack, not "${stackName}".`);
  process.exit(1);
}
guardDevStack("db-copy-linking-checks");

const tag = `zcl${randomBytes(3).toString("hex")}`;
const args = ["exec", "-i", dbContainer, "psql", "-U", "postgres", "-d", "postgres", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-At"];
const psql = (sql) => execFileSync("docker", args, { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
/** Runs SQL in its own session; resolves with its exit code, output and how long it took. */
const session = (sql) =>
  new Promise((resolve) => {
    const started = Date.now();
    const child = spawn("docker", args, { stdio: ["pipe", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (c) => (out += c));
    child.stderr.on("data", (c) => (out += c));
    child.on("close", (code) => resolve({ code, out, ms: Date.now() - started }));
    child.stdin.end(sql);
  });
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

let passed = 0;
let failed = 0;
function check(name, ok, detail = "") {
  if (ok) passed += 1;
  else failed += 1;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${ok || !detail ? "" : ` (${detail})`}`);
}

/** Two sessions run `first` and `second`; the first holds its transaction for a moment. */
async function race(first, second) {
  const a = session(`begin;\n${first}\nselect pg_sleep(2);\ncommit;`);
  await pause(600);
  const b = session(`begin;\n${second}\ncommit;`);
  return Promise.all([a, b]);
}

// People: a collector, and a catalog editor who excludes. Live aal2 sessions; the editor has
// the verified TOTP factor staff functions need.
const person = (suffix) =>
  psql(`insert into auth.users (id, aud, role, email, email_confirmed_at, instance_id)
  values (gen_random_uuid(), 'authenticated', 'authenticated', '${tag}${suffix}@example.test', now(), '00000000-0000-0000-0000-000000000000') returning id;`);
const collector = person("c");
const editor = person("e");
psql(`update public.profiles set handle = '${tag}_' || substr(md5(id::text), 1, 4), handle_changed_at = now() where id in ('${collector}', '${editor}');
insert into public.staff_roles (user_id, role) values ('${editor}', 'catalog_editor');
insert into auth.sessions (id, user_id, aal, factor_id, created_at, updated_at)
  select u, u, 'aal2', u, now(), now() from unnest(array['${collector}', '${editor}']::uuid[]) u;
insert into auth.mfa_factors (id, user_id, friendly_name, factor_type, status, created_at, updated_at)
  values ('${editor}', '${editor}', 'race checks', 'totp', 'verified', now(), now());
insert into auth.mfa_amr_claims (id, session_id, authentication_method, created_at, updated_at)
  values (gen_random_uuid(), '${editor}', 'totp', now(), now());`);
const as = (who) =>
  `select set_config('request.jwt.claims', '${JSON.stringify({ sub: who, role: "authenticated", aal: "aal2", session_id: who })}', true);\nset local role authenticated;`;

// A published game on SNES with a North American and a PAL release, verified by the editor.
// A published game needs its pairing and a release, checked at commit: one statement.
const snes = psql(`select id from public.platforms where slug = 'snes';`);
const games = [];
function gameWithReleases(name) {
  const [game, us, eu] = psql(`with g as (
    insert into public.games (slug, title, sort_title, kind, status, verified_at)
    values ('${tag}-${name}', '${tag} ${name}', '${tag} ${name}', 'game', 'published', now()) returning id
  ), gp as (
    insert into public.game_platforms (game_id, platform_id, status) select g.id, '${snes}', 'published' from g returning game_id
  ), r as (
    insert into public.releases (game_id, platform_id, media_format_code, region_code, edition_name, edition_kind, media_count, packaging_code, product_code, status, verified_at, verified_by)
    select gp.game_id, '${snes}', x.format, x.region, 'Standard', 'standard', 1, 'cardboard-box', '${tag}-${name}-' || x.region, 'published', now(), '${editor}'
    from gp, (values ('snes-game-pak-na', 'ntsc-uc'), ('snes-cartridge-jp-pal', 'pal')) x(format, region) returning id, game_id, region_code
  )
  select (select game_id from r limit 1) || ' ' || (select id from r where region_code = 'ntsc-uc') || ' ' || (select id from r where region_code = 'pal');`).split(" ");
  games.push(game);
  psql(`insert into private.release_physical_evidence (release_id, recorded_revision, kind, note, recorded_by, status, attested_revision, accepted_by, accepted_at, decided_by, decided_at)
    select r.id, r.revision, 'item_photos', 'Synthetic race-check evidence, scratch only, never real', '${editor}', 'accepted', r.revision, '${editor}', now(), '${editor}', now()
    from public.releases r where r.id in ('${us}', '${eu}');`);
  return { game, us, eu };
}
const v7 = () => psql(`select private.uuid_v7();`);
/** A new unidentified copy of the game on SNES, nothing recorded about its region or edition. */
function claim(game) {
  const item = v7();
  psql(`begin;\n${as(collector)}\nselect public.add_unidentified_copy('${item}', '${game}', '${snes}');\ncommit;`);
  return item;
}
const seen = (item) => psql(`select private.copy_identity(c) from public.collection_items c where c.id = '${item}';`);
const rev = (release) => psql(`select revision from public.releases where id = '${release}';`);
/** The link as the collector, with what they reviewed (taken now, before the race). */
const link = (item, release, expected = seen(item), revision = rev(release)) =>
  `${as(collector)}\nselect public.link_my_copy_to_release('${item}', '${release}', ${revision}, '${expected}'::jsonb);`;
const state = (item) => psql(`select coalesce(release_id::text, 'claim') || ' ' || record_status from public.collection_items where id = '${item}';`) || "gone";
const events = (item) => psql(`select count(*) from private.collection_item_identity_events where item_id = '${item}';`);
const token = (release) => psql(`select private.exclusion_plan('${release}') ->> 'token';`);
const exclude = (release, tok) => `${as(editor)}\nselect public.exclude_release('${release}', '${tok}', 'no_game_data', 'Holds no game', 'Out of scope', true, true);`;
const firstLine = (r) => r.out.trim().split("\n").find((l) => l.includes("ERROR")) ?? r.out.trim().split("\n")[0];
const noDeadlock = (...results) => results.every((r) => !r.out.includes("deadlock"));
const releases = [];

try {
  console.log("\nTwo links of one copy, to different releases, at once");
  {
    const { game, us, eu } = gameWithReleases("one");
    releases.push(us, eu);
    const item = claim(game);
    const [a, b] = await race(link(item, us), link(item, eu));
    check("the first link is made", a.code === 0 && a.out.includes('"changed": true'), a.out.trim());
    check("the second waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and is then refused: the copy is already identified", b.code !== 0 && b.out.includes("copy identified"), firstLine(b));
    check("the copy is on the first release, once", state(item) === `${us} active`, state(item));
    check("one history entry", events(item) === "1", events(item));
    check("no deadlock", noDeadlock(a, b));
  }

  console.log("\nThe same link, retried at the same time");
  {
    const { game, us, eu } = gameWithReleases("two");
    releases.push(us, eu);
    const item = claim(game);
    const expected = seen(item);
    const [a, b] = await race(link(item, us, expected), link(item, us, expected));
    check("the first links the copy", a.code === 0 && a.out.includes('"changed": true'), a.out.trim());
    check("the retry waits, then returns unchanged", b.code === 0 && b.ms >= 1000 && b.out.includes('"changed": false'), b.out.trim());
    check("one copy, one history entry", psql(`select count(*) from public.collection_items where id = '${item}';`) === "1" && events(item) === "1", events(item));
  }

  console.log("\nA link while its release is being excluded");
  {
    const { game, us, eu } = gameWithReleases("three");
    releases.push(us, eu);
    const item = claim(game);
    const [a, b] = await race(exclude(us, token(us)), link(item, us));
    check("the exclusion goes ahead", a.code === 0, firstLine(a));
    check("the link waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and is then refused: the release is no longer published", b.code !== 0 && b.out.includes("release unavailable"), firstLine(b));
    check("the copy stays unidentified, with no history", state(item) === "claim active" && events(item) === "0", state(item));
    check("no deadlock", noDeadlock(a, b));
  }

  console.log("\nAn exclusion while a link to its release is being made");
  {
    const { game, us, eu } = gameWithReleases("four");
    releases.push(us, eu);
    const item = claim(game);
    const tok = token(us);
    const [a, b] = await race(link(item, us), exclude(us, tok));
    check("the link is made", a.code === 0 && a.out.includes('"changed": true'), a.out.trim());
    check("the exclusion waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and goes ahead", b.code === 0, firstLine(b));
    check("the copy linked first is preserved by it, not missed", state(item) === `${us} invalid_preserved`, state(item));
    check("no deadlock", noDeadlock(a, b));
  }

  console.log("\nA link while its release is being edited");
  {
    const { game, us, eu } = gameWithReleases("five");
    releases.push(us, eu);
    const item = claim(game);
    const reviewed = link(item, us);
    const [a, b] = await race(`update public.releases set product_code = '${tag}-five-fixed' where id = '${us}';`, reviewed);
    check("the edit goes ahead", a.code === 0, firstLine(a));
    check("the link waits for it", b.ms >= 1000, `${b.ms} ms`);
    // 4B-1b: the edit is a new revision, which its accepted evidence doesn't attest, so the release is
    // refused as unavailable before its revision is compared (pgTAP 65 covers "release changed").
    check("and is then refused: the edited release isn't what was reviewed, nor attested by its evidence", b.code !== 0 && b.out.includes("release unavailable"), firstLine(b));
    check("the copy stays unidentified", state(item) === "claim active", state(item));
  }

  console.log("\nA link while its release is being merged");
  {
    const { game, us, eu } = gameWithReleases("six");
    releases.push(us, eu);
    const item = claim(game);
    const [a, b] = await race(`update public.releases set status = 'merged', merged_into_id = '${eu}', merged_publicly = true where id = '${us}';`, link(item, us));
    check("the merge goes ahead", a.code === 0, firstLine(a));
    check("the link waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and is then refused", b.code !== 0 && b.out.includes("release unavailable"), firstLine(b));
    check("the copy stays unidentified", state(item) === "claim active", state(item));
  }

  // A pairing can't be withdrawn while it has a published release (the publication check
  // refuses it at commit), so the pairing goes out of the catalog with its releases and game,
  // in one transaction, as a plain update would take them.
  console.log("\nA link while its release, pairing and game are taken out of the catalog");
  {
    const { game, us, eu } = gameWithReleases("seven");
    releases.push(us, eu);
    const item = claim(game);
    const [a, b] = await race(
      `update public.releases set status = 'excluded' where game_id = '${game}';
update public.game_platforms set status = 'excluded' where game_id = '${game}';
update public.games set status = 'excluded' where id = '${game}';`,
      link(item, us),
    );
    check("the update goes ahead", a.code === 0, firstLine(a));
    check("the link waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and is then refused", b.code !== 0 && b.out.includes("release unavailable"), firstLine(b));
    check("the copy stays unidentified", state(item) === "claim active", state(item));
  }

  console.log("\nA link while the release's physical evidence is being withdrawn");
  {
    const { game, us, eu } = gameWithReleases("evidence-a");
    releases.push(us, eu);
    const item = claim(game);
    const evidence = psql(`select id from private.release_physical_evidence where release_id = '${us}';`);
    const reviewed = link(item, us);
    const [a, b] = await race(`${as(editor)}\nselect public.withdraw_release_evidence('${evidence}', 'Race check: evidence found unreliable');`, reviewed);
    check("the withdrawal goes ahead", a.code === 0, firstLine(a));
    check("the link waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and is then refused: the release no longer has accepted evidence", b.code !== 0 && b.out.includes("release unavailable"), firstLine(b));
    check("the copy stays unidentified", state(item) === "claim active", state(item));
    check("no deadlock", noDeadlock(a, b));
  }

  console.log("\nA withdrawal of the evidence while a link to the release is being made");
  {
    const { game, us, eu } = gameWithReleases("evidence-b");
    releases.push(us, eu);
    const item = claim(game);
    const evidence = psql(`select id from private.release_physical_evidence where release_id = '${us}';`);
    const [a, b] = await race(link(item, us), `${as(editor)}\nselect public.withdraw_release_evidence('${evidence}', 'Race check: evidence found unreliable');`);
    check("the link is made", a.code === 0 && a.out.includes('"changed": true'), a.out.trim());
    check("the withdrawal waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and goes ahead", b.code === 0, firstLine(b));
    check("the copy linked first stays linked: withdrawal never rewrites a copy", state(item) === `${us} active`, state(item));
    check("the evidence is withdrawn", psql(`select status from private.release_physical_evidence where id = '${evidence}';`) === "withdrawn");
    check("no deadlock", noDeadlock(a, b));
  }

  console.log("\nA link while the owner corrects the copy in another tab");
  {
    const { game, us, eu } = gameWithReleases("eight");
    releases.push(us, eu);
    const item = claim(game);
    const reviewed = link(item, us);
    const [a, b] = await race(
      // 4B-1c: the correction is set_my_copy_claim, with the copy as it is.
      `${as(collector)}\n${claimSql(psql, item, { game_id: game, platform_id: snes, region_code: "pal" })}`,
      reviewed,
    );
    check("the correction is made", a.code === 0, firstLine(a));
    check("the link waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and is then refused: the copy isn't what was reviewed", b.code !== 0 && b.out.includes("copy changed"), firstLine(b));
    check("the correction stands", psql(`select claimed_region_code from public.collection_items where id = '${item}';`) === "pal");
  }

  console.log("\nA link while the copy is being removed");
  {
    const { game, us, eu } = gameWithReleases("nine");
    releases.push(us, eu);
    const item = claim(game);
    const reviewed = link(item, us);
    const [a, b] = await race(`${as(collector)}\nselect public.remove_collection_item('${item}');`, reviewed);
    check("the removal goes ahead", a.code === 0, firstLine(a));
    check("the link waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and is then refused: the copy is gone", b.code !== 0 && b.out.includes("item unavailable"), firstLine(b));
    check("no copy came back", state(item) === "gone", state(item));
  }

  console.log("\nAn edit of the release while a link to it is being made");
  {
    const { game, us, eu } = gameWithReleases("ten");
    releases.push(us, eu);
    const item = claim(game);
    const [a, b] = await race(link(item, us), `update public.releases set product_code = '${tag}-ten-fixed' where id = '${us}';`);
    check("the link is made", a.code === 0 && a.out.includes('"changed": true'), a.out.trim());
    check("the edit waits for it", b.ms >= 1000, `${b.ms} ms`);
    check("and goes ahead", b.code === 0, firstLine(b));
    check("the copy stays linked", state(item) === `${us} active`, state(item));
    check("no deadlock", noDeadlock(a, b));
  }
} catch (error) {
  failed += 1;
  console.error(`FAIL copy-linking checks stopped early: ${error.message}`);
} finally {
  // People first: their copies, history and roles go with them. Then the synthetic catalog
  // and its exclusions and audit rows, which nothing else references.
  const list = (xs) => `array[${xs.map((x) => `'${x}'`).join(", ") || "null"}]::uuid[]`;
  psql(`begin;
delete from auth.users where id in ('${collector}', '${editor}');
set local session_replication_role = replica;
delete from private.catalog_exclusion_copies where exclusion_id in (select id from private.catalog_exclusions where release_id = any (${list(releases)}));
delete from private.catalog_exclusions where release_id = any (${list(releases)});
delete from private.release_physical_evidence where release_id in (select id from public.releases where game_id = any (${list(games)}));
delete from private.catalog_record_origins where game_id = any (${list(games)}) or release_id in (select id from public.releases where game_id = any (${list(games)}));
delete from private.catalog_verifications where game_id = any (${list(games)}) or release_id in (select id from public.releases where game_id = any (${list(games)}));
delete from public.releases where game_id = any (${list(games)});
delete from public.game_platforms where game_id = any (${list(games)});
delete from private.game_title_keys where game_id = any (${list(games)});
delete from public.games where id = any (${list(games)});
delete from private.audit_events where actor_id in ('${collector}', '${editor}') or target_profile_id in ('${collector}', '${editor}');
delete from private.handle_holds where handle like '${tag}\\_%';
commit;`);
  const left = psql(`select (select count(*) from public.games where slug like '${tag}-%') + (select count(*) from auth.users where email like '${tag}%')
    + (select count(*) from public.collection_items c where c.owner_id = '${collector}')
    + (select count(*) from private.collection_item_identity_events e where e.owner_id = '${collector}')
    + (select count(*) from private.catalog_record_origins o where not exists (select 1 from public.games g where g.id = o.game_id) and not exists (select 1 from public.releases r where r.id = o.release_id))
    + (select count(*) from private.catalog_verifications v where not exists (select 1 from public.games g where g.id = v.game_id) and not exists (select 1 from public.releases r where r.id = v.release_id))
    + (select count(*) from private.handle_holds where handle like '${tag}\\_%')
    + (select count(*) from private.release_physical_evidence e where not exists (select 1 from public.releases r where r.id = e.release_id))
    + (select count(*) from private.game_title_keys k where k.game_id = any (${list(games)}));`);
  check("synthetic records removed", left === "0", left);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
