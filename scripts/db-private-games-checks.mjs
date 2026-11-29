/**
 * M19 Phase 1 private games, against the running local stack: through the real API as the
 * owner, another collector and signed out; and with real concurrent database sessions for
 * what one session can't show (a retried add against itself, two adds of one title, a copy
 * added while the last one is removed, two last copies removed at once, a copy added while the
 * game moves platform). Uses the local catalog fixture (scripts/catalog-fixture.mjs) for the
 * catalog copies that must stay untouched and the catalog search that must never list a
 * private game. pgTAP (69_m19_private_games.test.sql) covers the rules in one session.
 *
 *   MGD_STACK=scratch node scripts/db-private-games-checks.mjs
 *
 * Synthetic accounts and records only, removed at the end. Prints check names and statuses,
 * never keys or tokens.
 */
import { execFileSync, spawn } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";

import { installFixture, removeFixture } from "./catalog-fixture.mjs";
import { footprint } from "./lib/footprint.mjs";
import { elevate } from "./lib/mfa-session.mjs";
import { stackConfigPath, stackStatus } from "./lib/stack.mjs";

const projectId = /project_id\s*=\s*"([^"]+)"/.exec(readFileSync(stackConfigPath, "utf8"))[1];
const psqlArgs = ["exec", "-i", `supabase_db_${projectId}`, "psql", "-U", "postgres", "-d", "postgres", "-X", "-q", "-v", "ON_ERROR_STOP=1", "-At"];
const psql = (sql) => execFileSync("docker", psqlArgs, { input: sql, encoding: "utf8", stdio: ["pipe", "pipe", "pipe"] }).trim();
/** Runs SQL in its own session; resolves with its exit code, output and how long it took. */
const session = (sql) =>
  new Promise((resolve) => {
    const started = Date.now();
    const child = spawn("docker", psqlArgs, { stdio: ["pipe", "pipe", "pipe"] });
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
  console.log(`${ok ? "ok  " : "FAIL"} ${name}${!ok && detail !== "" ? ` (${detail})` : ""}`);
}
const section = (title) => console.log(`\n${title}`);

const status = stackStatus();
const api = status.API_URL;
const anonKey = status.ANON_KEY ?? status.PUBLISHABLE_KEY;
const serviceKey = status.SERVICE_ROLE_KEY ?? status.SECRET_KEY;
if (!api || !anonKey || !serviceKey) {
  console.error("Couldn't read the local stack's status. Is it running?");
  process.exit(1);
}
const anon = { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" };
const service = { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json" };
const asUser = (token) => ({ apikey: anonKey, Authorization: `Bearer ${token}`, "Content-Type": "application/json" });

async function request(method, path, headers, body) {
  const response = await fetch(`${api}${path}`, { method, headers: { ...headers, Prefer: "return=representation" }, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await response.text();
  let parsed = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = text;
  }
  return { status: response.status, body: parsed, text };
}
const rpc = (headers, fn, args = {}) => request("POST", `/rest/v1/rpc/${fn}`, headers, args);
const table = (headers, path) => request("GET", `/rest/v1/${path}`, headers);
const error = (r, message) => r.status >= 400 && r.body?.message === message;

/** A UUIDv7 for now, as a client makes one. */
function uuidv7() {
  const bytes = randomBytes(16);
  const ms = BigInt(Date.now());
  for (let i = 0; i < 6; i += 1) bytes[i] = Number((ms >> BigInt(8 * (5 - i))) & 0xffn);
  bytes[6] = (bytes[6] & 0x0f) | 0x70;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = bytes.toString("hex");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const createdUsers = new Set();
async function createUser() {
  const email = `prg-${randomUUID()}@example.test`;
  const password = `pw-${randomUUID()}`;
  let response = await fetch(`${api}/auth/v1/admin/users`, { method: "POST", headers: service, body: JSON.stringify({ email, password, email_confirm: true }) });
  const user = await response.json();
  if (!response.ok) throw new Error(`could not create a test user: status ${response.status}`);
  createdUsers.add(user.id);
  response = await fetch(`${api}/auth/v1/token?grant_type=password`, { method: "POST", headers: anon, body: JSON.stringify({ email, password }) });
  const signedIn = await elevate(api, anonKey, await response.json());
  const claimed = await rpc(asUser(signedIn.access_token), "claim_handle", { p_handle: `pg_${randomBytes(6).toString("hex")}` });
  if (claimed.status !== 200) throw new Error(`could not claim a handle: status ${claimed.status}`);
  return { id: user.id, headers: asUser(signedIn.access_token), session: signedIn };
}

/** SQL that runs the rest of a transaction as this user's live session. */
const as = (user) => {
  const sessionId = JSON.parse(Buffer.from(user.session.access_token.split(".")[1], "base64url").toString()).session_id;
  return `select set_config('request.jwt.claims', '${JSON.stringify({ sub: user.id, role: "authenticated", aal: "aal2", session_id: sessionId })}', true);\nset local role authenticated;`;
};
/** Two sessions run `first` and `second`; the first holds its transaction for a moment. */
async function race(first, second) {
  const a = session(`begin;\n${first}\nselect pg_sleep(2);\ncommit;`);
  await pause(600);
  const b = session(`begin;\n${second}\ncommit;`);
  return Promise.all([a, b]);
}
const firstLine = (r) => r.out.trim().split("\n")[0];
const noDeadlock = (...results) => results.every((r) => !r.out.includes("deadlock"));
const count = (sql) => Number(psql(`select count(*) from ${sql};`));

const LEFTOVER_TABLES = ["public.collection_items", "public.collection_item_private", "public.private_games", "public.games", "private.audit_events"];
const startingFootprint = footprint(psql, LEFTOVER_TABLES);

try {
  installFixture();
  const snes = psql("select id from public.platforms where slug = 'snes';");
  const n64 = psql("select id from public.platforms where slug = 'nintendo-64';");
  const release = psql("select id from public.releases where product_code = 'SNS-ZSFE-USA';");
  const game = psql("select game_id from public.releases where product_code = 'SNS-ZSFE-USA';");
  const owner = await createUser();
  const other = await createUser();

  section("The owner's catalog copies, before");
  const releaseCopy = uuidv7();
  const claimCopy = uuidv7();
  check("a copy of a catalog release is added", (await rpc(owner.headers, "add_collection_item", { p_item_id: releaseCopy, p_release: release, p_details: { completeness: "complete" } })).body?.created === true);
  check("and an unidentified one", (await rpc(owner.headers, "add_unidentified_copy", { p_item_id: claimCopy, p_game: game, p_platform: snes, p_region: "pal" })).body?.created === true);
  const catalogRows = () => psql(`select string_agg((to_jsonb(c) - 'updated_at')::text, '|' order by id) from public.collection_items c where id in ('${releaseCopy}', '${claimCopy}');`);
  const catalogBefore = catalogRows();

  section("Adding through the API");
  const requestsBefore = count("public.catalog_change_requests");
  const first = uuidv7();
  const added = await rpc(owner.headers, "add_private_game", {
    p_item_id: first,
    p_title: "Joe & Mac 2",
    p_platform: snes,
    p_claim: { region_code: "pal" },
    p_details: { completeness: "loose", notes: "From a car boot sale" },
  });
  check("the owner adds a private game with its first copy", added.status === 200 && added.body?.created === true, added.text);
  const privateGame = added.body?.private_game_id;
  check("the private game is theirs and on the platform", psql(`select owner_id || ' ' || platform_id from public.private_games where id = '${privateGame}';`) === `${owner.id} ${snes}`);
  check("a retried request adds nothing", (await rpc(owner.headers, "add_private_game", { p_item_id: first, p_title: "Joe & Mac 2", p_platform: snes, p_claim: { region_code: "pal" } })).body?.created === false);
  const dup = await rpc(owner.headers, "add_private_game", { p_item_id: uuidv7(), p_title: "joe & mac 2", p_platform: snes });
  check("the same title again returns the existing game", dup.body?.existing === true && dup.body?.private_game_id === privateGame && dup.body?.item_id === null, dup.text);
  const second = uuidv7();
  check("another copy of it is added", (await rpc(owner.headers, "add_private_game_copy", { p_item_id: second, p_private_game: privateGame, p_claim: { region_code: "ntsc-uc" } })).body?.created === true);
  check("the owner has two copies of it", count(`public.collection_items where private_game_id = '${privateGame}'`) === 2);
  check("nothing was added to the catalog", count("public.games where title ilike '%joe%mac%'") === 0 && count("public.catalog_change_requests") === requestsBefore);
  check("nor any notification or review task for it", count(`public.notifications where recipient_id = '${owner.id}'`) === 0);

  section("Direct writes are refused");
  const insert = await request("POST", "/rest/v1/private_games", owner.headers, { owner_id: owner.id, title: "Direct", platform_id: snes });
  check("a client can't insert a private game", insert.status === 401 || insert.status === 403, `${insert.status}`);
  const patch = await request("PATCH", `/rest/v1/private_games?id=eq.${privateGame}`, owner.headers, { title: "Renamed directly" });
  check("nor change one", (patch.status === 401 || patch.status === 403) && psql(`select title from public.private_games where id = '${privateGame}';`) === "Joe & Mac 2", `${patch.status}`);
  const del = await request("DELETE", `/rest/v1/private_games?id=eq.${privateGame}`, owner.headers);
  check("nor delete one", (del.status === 401 || del.status === 403) && count(`public.private_games where id = '${privateGame}'`) === 1, `${del.status}`);
  const steal = await request("PATCH", `/rest/v1/collection_items?id=eq.${claimCopy}`, owner.headers, { private_game_id: privateGame });
  check("nor move a copy into a private game", steal.status === 401 || steal.status === 403, `${steal.status}`);
  const directCopy = await request("POST", "/rest/v1/collection_items", owner.headers, { id: uuidv7(), owner_id: owner.id, private_game_id: privateGame, claimed_platform_id: snes });
  check("nor insert a copy of one", directCopy.status === 401 || directCopy.status === 403, `${directCopy.status}`);

  section("Only the owner reads them");
  const mine = await table(owner.headers, `private_games?id=eq.${privateGame}&select=id,title`);
  check("the owner reads their private game", mine.status === 200 && mine.body?.[0]?.title === "Joe & Mac 2");
  check("another collector reads nothing of it", (await table(other.headers, `private_games?id=eq.${privateGame}`)).body?.length === 0);
  check("nor its copies", (await table(other.headers, `collection_items?private_game_id=eq.${privateGame}`)).body?.length === 0);
  check("nor the copy through the copy read", (await rpc(other.headers, "get_my_collection_item", { p_item: first })).body === null);
  check("nor in their collection", !(await rpc(other.headers, "get_my_collection", { p_query: "joe" })).text.includes("Joe & Mac"));
  check("nor can add a copy to it", error(await rpc(other.headers, "add_private_game_copy", { p_item_id: uuidv7(), p_private_game: privateGame }), "private game unavailable"));
  check("nor rename it", error(await rpc(other.headers, "update_private_game", { p_private_game: privateGame, p_title: "Mine now", p_platform: snes, p_confirm_copies: null }), "private game unavailable"));
  check("nor move it, even confirming its copies", error(await rpc(other.headers, "update_private_game", { p_private_game: privateGame, p_title: "Joe & Mac 2", p_platform: n64, p_confirm_copies: 2 }), "private game unavailable"));
  check("nor remove it", error(await rpc(other.headers, "remove_private_game", { p_private_game: privateGame }), "private game unavailable"));
  const anonRead = await table(anon, "private_games?select=id");
  check("signed out, the table can't be read", anonRead.status === 401 || anonRead.status === 403, `${anonRead.status}`);
  check("nor the functions called", (await rpc(anon, "add_private_game", { p_item_id: uuidv7(), p_title: "x", p_platform: snes })).status >= 400);
  const serviceRead = await table(service, "private_games?select=id");
  check("not even the secret key reads them", serviceRead.status === 401 || serviceRead.status === 403, `${serviceRead.status}`);
  const search = await rpc(anon, "search_catalog", { p_query: "Joe & Mac", p_limit: 20 });
  check("catalog search never lists a private game", search.status === 200 && !search.text.toLowerCase().includes("joe"), `${search.status}`);
  const ownerSearch = await rpc(owner.headers, "search_catalog", { p_query: "Joe & Mac", p_limit: 20 });
  check("not even for its owner", ownerSearch.status === 200 && !ownerSearch.text.toLowerCase().includes("joe"));

  section("The Wikidata item an owner chose (M19 Phase 2)");
  const wikidataOf = () => psql(`select coalesce(wikidata_id, 'none') from public.private_games where id = '${privateGame}';`);
  check("a private game starts with no Wikidata item", wikidataOf() === "none");
  check("another collector can't set one", error(await rpc(other.headers, "link_private_game_wikidata", { p_private_game: privateGame, p_wikidata_id: "Q4677160" }), "private game unavailable") && wikidataOf() === "none");
  check("nor can anyone signed out", (await rpc(anon, "link_private_game_wikidata", { p_private_game: privateGame, p_wikidata_id: "Q4677160" })).status >= 400 && wikidataOf() === "none");
  for (const bad of ["4677160", "Q0123", "P31", "Q4677160 ", "q4677160", ""]) {
    check(`an id that isn't a Wikidata item is refused: "${bad}"`, error(await rpc(owner.headers, "link_private_game_wikidata", { p_private_game: privateGame, p_wikidata_id: bad }), "invalid wikidata id"));
  }
  const linked = await rpc(owner.headers, "link_private_game_wikidata", { p_private_game: privateGame, p_wikidata_id: "Q4677160" });
  check("the owner records the item they chose", linked.body?.changed === true && wikidataOf() === "Q4677160", linked.text);
  check("recording it again changes nothing", (await rpc(owner.headers, "link_private_game_wikidata", { p_private_game: privateGame, p_wikidata_id: "Q4677160" })).body?.changed === false);
  check("it never replaces another item", error(await rpc(owner.headers, "link_private_game_wikidata", { p_private_game: privateGame, p_wikidata_id: "Q1368099" }), "already linked") && wikidataOf() === "Q4677160");
  const directLink = await request("PATCH", `/rest/v1/private_games?id=eq.${privateGame}`, owner.headers, { wikidata_id: "Q1" });
  check("a client can't write it directly", (directLink.status === 401 || directLink.status === 403) && wikidataOf() === "Q4677160", `${directLink.status}`);
  check("the owner reads it", (await table(owner.headers, `private_games?id=eq.${privateGame}&select=wikidata_id`)).body?.[0]?.wikidata_id === "Q4677160");
  check("nobody else does", (await table(other.headers, `private_games?id=eq.${privateGame}&select=wikidata_id`)).body?.length === 0);
  check("it creates nothing in the catalog: no game, release, request or task", count("public.games where title ilike '%joe%mac%'") === 0 && count("public.catalog_change_requests") === requestsBefore && count(`public.notifications where recipient_id = '${owner.id}'`) === 0);
  check("the database refuses an invalid id even without the function", (await session(`update public.private_games set wikidata_id = 'Q-1' where id = '${privateGame}';`)).code !== 0 && wikidataOf() === "Q4677160");

  section("Linking a private game to a catalog game (M19 Phase 3)");
  // The fixture's published Starfall Odyssey carries a Wikidata item, as an imported game does.
  const STARFALL_Q = "Q990001001";
  psql(`insert into private.external_references (provider_code, external_id, game_id) values ('wikidata', '${STARFALL_Q}', '${game}');`);
  const draftGame = psql("select id from public.games where status <> 'published' and merged_into_id is null order by id limit 1;");
  const linkAdd = uuidv7();
  const toLink = (await rpc(owner.headers, "add_private_game", {
    p_item_id: linkAdd, p_title: "Starfall Odyssey Private", p_platform: snes, p_claim: { region_code: "pal", edition_name: "Player's Choice" },
    p_details: { completeness: "complete", overall_condition: "very_good", box_condition: "good", manual_condition: "good", notes: "Signed manual", purchase_price: "25.00", currency: "EUR", acquired_on: "2021-05-02", storage_location: "Shelf B" },
  })).body?.private_game_id;
  const linkAdd2 = uuidv7();
  await rpc(owner.headers, "add_private_game_copy", { p_item_id: linkAdd2, p_private_game: toLink, p_claim: { region_code: "ntsc-uc" }, p_details: { completeness: "loose", notes: "Second copy" } });
  await rpc(owner.headers, "link_private_game_wikidata", { p_private_game: toLink, p_wikidata_id: STARFALL_Q });
  const linkIds = `'${linkAdd}', '${linkAdd2}'`;
  // Everything recorded on the copies except the identity columns the link changes.
  const copyRows = () => psql(`select string_agg((to_jsonb(c) - 'updated_at' - 'claimed_game_id' - 'private_game_id')::text, '|' order by id) from public.collection_items c where id in (${linkIds});`);
  const privateRows = () => psql(`select string_agg((to_jsonb(p) - 'updated_at')::text, '|' order by item_id) from public.collection_item_private p where item_id in (${linkIds});`);
  const ownerCopies = () => count(`public.collection_items where owner_id = '${owner.id}'`);
  const copiesBefore = copyRows();
  const privateBefore = privateRows();
  const ownerCopiesBefore = ownerCopies();
  check("the private game has two copies with their details", count(`public.collection_items where private_game_id = '${toLink}'`) === 2 && privateBefore.includes("Signed manual"));

  const match = await rpc(owner.headers, "catalog_games_for_wikidata", { p_ids: [STARFALL_Q, "Q1", "not-an-id"], p_platform: snes });
  check("its Wikidata item finds the published catalog game, on its platform", match.status === 200 && match.body?.length === 1 && match.body[0].game_id === game && match.body[0].on_platform === true, match.text);
  check("on another platform it says it isn't published there", (await rpc(owner.headers, "catalog_games_for_wikidata", { p_ids: [STARFALL_Q], p_platform: n64 })).body?.[0]?.on_platform === false);
  check("signed out, nobody can ask", (await rpc(anon, "catalog_games_for_wikidata", { p_ids: [STARFALL_Q] })).status >= 400);
  check("it never names an unpublished game", (await (async () => {
    psql(`insert into private.external_references (provider_code, external_id, game_id) values ('wikidata', 'Q990001002', '${draftGame}');`);
    const r = await rpc(owner.headers, "catalog_games_for_wikidata", { p_ids: ["Q990001002"], p_platform: snes });
    psql("delete from private.external_references where external_id = 'Q990001002';");
    return r.body?.length === 0;
  })()));

  check("another collector can't link it", error(await rpc(other.headers, "link_private_game_to_catalog", { p_private_game: toLink, p_game: game, p_confirm_copies: 2 }), "private game unavailable"));
  check("nor anyone signed out", (await rpc(anon, "link_private_game_to_catalog", { p_private_game: toLink, p_game: game, p_confirm_copies: 2 })).status >= 400);
  check("it needs the exact number of copies the owner was shown", error(await rpc(owner.headers, "link_private_game_to_catalog", { p_private_game: toLink, p_game: game, p_confirm_copies: 1 }), "confirm copies") && error(await rpc(owner.headers, "link_private_game_to_catalog", { p_private_game: toLink, p_game: game, p_confirm_copies: null }), "confirm copies"));
  if (draftGame) check("never to a game that isn't published", error(await rpc(owner.headers, "link_private_game_to_catalog", { p_private_game: toLink, p_game: draftGame, p_confirm_copies: 2 }), "game unavailable"));
  check("a client can't link a copy directly", (await request("PATCH", `/rest/v1/collection_items?id=eq.${linkAdd}`, owner.headers, { claimed_game_id: game, private_game_id: null })).status >= 400);
  check("after every refusal, nothing changed", copyRows() === copiesBefore && privateRows() === privateBefore && count(`public.collection_items where private_game_id = '${toLink}'`) === 2);

  const historyBefore = count(`private.collection_item_identity_events where item_id in (${linkIds})`);
  const link = await rpc(owner.headers, "link_private_game_to_catalog", { p_private_game: toLink, p_game: game, p_confirm_copies: 2 });
  check("the owner links it, confirming both copies", link.status === 200 && link.body?.item_ids?.length === 2 && link.body?.game_id === game, link.text);
  check("both copies are now copies of the catalog game, with no release chosen", psql(`select string_agg(coalesce(claimed_game_id::text, 'none') || ':' || coalesce(release_id::text, 'none') || ':' || coalesce(private_game_id::text, 'none'), ',') from public.collection_items where id in (${linkIds});`) === `${game}:none:none,${game}:none:none`);
  check("every other detail on the copies is exactly as it was (region, edition, condition, completeness, pieces, visibility)", copyRows() === copiesBefore);
  check("and their private details (notes, purchase, storage)", privateRows() === privateBefore);
  check("the owner has the same number of copies: none added, none removed", ownerCopies() === ownerCopiesBefore);
  check("the emptied private game is removed", count(`public.private_games where id = '${toLink}'`) === 0);
  check("each copy's history records the owner's change", count(`private.collection_item_identity_events where item_id in (${linkIds}) and source = 'owner'`) === historyBefore + 2);
  check("the copies stay private", psql(`select string_agg(distinct visibility::text, ',') from public.collection_items where id in (${linkIds});`) === "private");
  check("nothing was published or requested", count("public.catalog_change_requests") === requestsBefore && count(`public.notifications where recipient_id = '${owner.id}'`) === 0);
  const again = await rpc(owner.headers, "link_private_game_to_catalog", { p_private_game: toLink, p_game: game, p_confirm_copies: 2 });
  check("confirming again changes nothing and adds nothing", error(again, "private game unavailable") && ownerCopies() === ownerCopiesBefore && copyRows() === copiesBefore);
  check("the owner reads them as copies of the catalog game", (await rpc(owner.headers, "get_my_collection_item", { p_item: linkAdd })).body?.identity === "claim");
  check("another collector still reads nothing of them", (await rpc(other.headers, "get_my_collection_item", { p_item: linkAdd })).body === null);
  psql(`delete from private.external_references where external_id = '${STARFALL_Q}';`);
  // The rest of the checks expect only the owner's earlier copies.
  await rpc(owner.headers, "remove_collection_item", { p_item: linkAdd });
  await rpc(owner.headers, "remove_collection_item", { p_item: linkAdd2 });

  section("The monthly check for catalog matches (M19 Phase 4)");
  {
    const meadow = psql("select id from public.games where title = 'Quiet Meadow' and status = 'published' and merged_into_id is null limit 1;");
    const addOwn = async (title, wikidata = null) => {
      const made = (await rpc(owner.headers, "add_private_game", { p_item_id: uuidv7(), p_title: title, p_platform: snes, p_details: { notes: `Note for ${title}` } })).body?.private_game_id;
      if (wikidata) await rpc(owner.headers, "link_private_game_wikidata", { p_private_game: made, p_wikidata_id: wikidata });
      return made;
    };
    const exactP = await addOwn("Zz Exact Later", "Q990001003");
    const titleP = await addOwn("Quiet Meadow");
    const noneP = await addOwn("Zz Nothing Matches");
    const draftP = await addOwn("Zz Draft Only", "Q990001004");
    psql(`insert into private.external_references (provider_code, external_id, game_id) values ('wikidata', 'Q990001004', '${draftGame}');`);
    const mine = [exactP, titleP, noneP, draftP];
    const state = (id) => psql(`select coalesce(catalog_match_kind, 'none') || ':' || coalesce(catalog_match_game_id::text, 'none') || ':' || (catalog_checked_at is not null) from public.private_games where id = '${id}';`);
    const states = () => mine.map(state).join(",");
    const ownerData = () => psql(`select count(*) || '|' || coalesce(string_agg((to_jsonb(c) - 'updated_at')::text, '|' order by id), '') from public.collection_items c where owner_id = '${owner.id}';`) + psql(`select coalesce(string_agg((to_jsonb(p) - 'updated_at')::text, '|' order by item_id), '') from public.collection_item_private p where owner_id = '${owner.id}';`);
    const gamesOwned = () => count(`public.private_games where owner_id = '${owner.id}'`);
    const dataBefore = ownerData();
    const gamesBefore = gamesOwned();
    const check1 = await rpc(owner.headers, "check_my_private_game_matches", { p_limit: 25 });
    check("the first check looks at each private game", check1.status === 200 && check1.body?.checked >= 4, check1.text);
    check("a title the catalog has on its platform is an uncertain, title-only suggestion", state(titleP) === `title:${meadow}:true`);
    check("a Wikidata item no published game carries yet suggests nothing", state(exactP) === "none:none:true");
    check("nor does an item only an unpublished game carries", state(draftP) === "none:none:true");
    check("an unmatched private game stays without a suggestion", state(noneP) === "none:none:true");
    const afterFirst = states();
    const check2 = await rpc(owner.headers, "check_my_private_game_matches", { p_limit: 25 });
    check("checking again within the month does nothing", check2.body?.checked === 0 && check2.body?.changed === 0 && states() === afterFirst, check2.text);

    // The catalog later gains the game: an import gives Starfall Odyssey the item.
    psql(`insert into private.external_references (provider_code, external_id, game_id) values ('wikidata', 'Q990001003', '${game}');`);
    check("a newly published match isn't looked for before the private game is due", (await rpc(owner.headers, "check_my_private_game_matches", { p_limit: 25 })).body?.checked === 0 && state(exactP) === "none:none:true");
    psql(`update public.private_games set catalog_checked_at = now() - interval '31 days' where owner_id = '${owner.id}';`);
    const monthly = await rpc(owner.headers, "check_my_private_game_matches", { p_limit: 25 });
    check("a month later the check finds it, as an exact Wikidata match", monthly.body?.checked >= 4 && state(exactP) === `wikidata:${game}:true`, `${monthly.text} ${state(exactP)}`);
    check("the other private games keep what they had", state(titleP) === `title:${meadow}:true` && state(noneP) === "none:none:true" && state(draftP) === "none:none:true");
    check("only the new match counts as a change", monthly.body?.changed === 1, monthly.text);
    for (let i = 0; i < 2; i += 1) await rpc(owner.headers, "check_my_private_game_matches", { p_limit: 25 });
    check("repeated checks add nothing: one suggestion per private game, no new rows", gamesOwned() === gamesBefore && states() === mine.map(state).join(","));
    check("no copy or private detail was changed by any check", ownerData() === dataBefore);

    check("another collector's check never touches them", (await rpc(other.headers, "check_my_private_game_matches", { p_limit: 25 })).status === 200 && state(exactP) === `wikidata:${game}:true`);
    check("nor can they read the suggestions", (await table(other.headers, `private_games?id=in.(${mine.join(",")})&select=catalog_match_kind,catalog_match_game_id`)).body?.length === 0);
    check("signed out, nobody can run it", (await rpc(anon, "check_my_private_game_matches", { p_limit: 25 })).status >= 400);
    const forged = await request("PATCH", `/rest/v1/private_games?id=eq.${noneP}`, owner.headers, { catalog_match_kind: "wikidata", catalog_match_game_id: game });
    check("a client can't write a suggestion", forged.status >= 400 && state(noneP) === "none:none:true", `${forged.status}`);
    const snapshot = states();
    check("a failed check changes nothing", error(await rpc(owner.headers, "check_my_private_game_matches", { p_limit: 0 }), "invalid limit") && states() === snapshot);
    check("the owner reads their own suggestions", (await table(owner.headers, `private_games?id=eq.${exactP}&select=catalog_match_kind`)).body?.[0]?.catalog_match_kind === "wikidata");

    await rpc(owner.headers, "update_private_game", { p_private_game: titleP, p_title: "Quiet Meadow Two", p_platform: snes, p_confirm_copies: null });
    check("a changed title forgets the old suggestion and is checked again", state(titleP) === "none:none:false");
    await rpc(owner.headers, "check_my_private_game_matches", { p_limit: 25 });
    check("and the new title has no match", state(titleP) === "none:none:true");

    const confirmed = await rpc(owner.headers, "link_private_game_to_catalog", { p_private_game: exactP, p_game: game, p_confirm_copies: 1 });
    check("the owner still confirms the link themselves (Phase 3)", confirmed.status === 200 && count(`public.private_games where id = '${exactP}'`) === 0, confirmed.text);
    psql("delete from private.external_references where external_id in ('Q990001003', 'Q990001004');");
    // The rest of the checks expect only the owner's earlier games and copies.
    for (const id of [titleP, noneP, draftP]) await rpc(owner.headers, "remove_private_game", { p_private_game: id });
    const linkedCopy = psql(`select c.id from public.collection_items c where c.owner_id = '${owner.id}' and c.claimed_game_id = '${game}' and c.release_id is null and c.claimed_region_code is null order by c.created_at desc limit 1;`);
    if (linkedCopy) await rpc(owner.headers, "remove_collection_item", { p_item: linkedCopy });
  }

  section("Concurrent requests");
  {
    const id = uuidv7();
    const add = `${as(owner)}\nselect public.add_private_game('${id}', 'Retry Racer', '${snes}');`;
    const [a, b] = await race(add, add);
    check("a request and its retry at once: one adds it", a.out.includes('"created": true') && b.out.includes('"created": false'), `${firstLine(a)} / ${firstLine(b)}`);
    check("one game, one copy", count(`public.private_games where owner_id = '${owner.id}' and title = 'Retry Racer'`) === 1 && count(`public.collection_items where id = '${id}'`) === 1);
    check("no deadlock", noDeadlock(a, b));
  }
  {
    const [a, b] = await race(`${as(owner)}\nselect public.add_private_game('${uuidv7()}', 'Twin Title', '${snes}');`, `${as(owner)}\nselect public.add_private_game('${uuidv7()}', 'TWIN TITLE', '${snes}');`);
    check("two adds of one title at once: the second waits", b.ms >= 1000, `${b.ms} ms`);
    check("and finds the first's game instead of making another", a.out.includes('"created": true') && b.out.includes('"existing": true'), `${firstLine(a)} / ${firstLine(b)}`);
    check("one game, one copy", count(`public.private_games where owner_id = '${owner.id}' and lower(title) = 'twin title'`) === 1 &&
      count(`public.collection_items c join public.private_games g on g.id = c.private_game_id where g.owner_id = '${owner.id}' and lower(g.title) = 'twin title'`) === 1);
    check("no deadlock", noDeadlock(a, b));
  }
  {
    const made = await rpc(owner.headers, "add_private_game", { p_item_id: uuidv7(), p_title: "Last Copy Standing", p_platform: snes });
    const gameId = made.body.private_game_id;
    const [a, b] = await race(`${as(owner)}\nselect public.remove_collection_item('${made.body.item_id}');`, `${as(owner)}\nselect public.add_private_game_copy('${uuidv7()}', '${gameId}');`);
    check("a copy added while the last one is removed: the removal goes ahead", a.code === 0, firstLine(a));
    check("the add waits, then is refused: the game went with its last copy", b.ms >= 1000 && b.code !== 0 && b.out.includes("private game unavailable"), `${b.ms} ms ${firstLine(b)}`);
    check("no game or copy is left", count(`public.private_games where id = '${gameId}'`) === 0 && count(`public.collection_items where private_game_id = '${gameId}'`) === 0);
    check("no deadlock", noDeadlock(a, b));
  }
  {
    const made = await rpc(owner.headers, "add_private_game", { p_item_id: uuidv7(), p_title: "Added First", p_platform: snes });
    const gameId = made.body.private_game_id;
    const extra = uuidv7();
    const [a, b] = await race(`${as(owner)}\nselect public.add_private_game_copy('${extra}', '${gameId}');`, `${as(owner)}\nselect public.remove_collection_item('${made.body.item_id}');`);
    check("the last copy removed while another is added: the add goes ahead", a.out.includes('"created": true'), firstLine(a));
    check("the removal waits, then removes only its copy", b.ms >= 1000 && b.code === 0, `${b.ms} ms`);
    check("the game stays, with the added copy", count(`public.private_games where id = '${gameId}'`) === 1 && count(`public.collection_items where private_game_id = '${gameId}'`) === 1 && count(`public.collection_items where id = '${extra}'`) === 1);
    check("no deadlock", noDeadlock(a, b));
  }
  {
    const made = await rpc(owner.headers, "add_private_game", { p_item_id: uuidv7(), p_title: "Two Left", p_platform: snes });
    const gameId = made.body.private_game_id;
    const other2 = uuidv7();
    await rpc(owner.headers, "add_private_game_copy", { p_item_id: other2, p_private_game: gameId });
    const [a, b] = await race(`${as(owner)}\nselect public.remove_collection_item('${made.body.item_id}');`, `${as(owner)}\nselect public.remove_collection_item('${other2}');`);
    check("its last two copies removed at once: both go", a.code === 0 && b.code === 0, `${firstLine(a)} / ${firstLine(b)}`);
    check("and so does the game: no empty game is left", count(`public.private_games where id = '${gameId}'`) === 0);
    check("no deadlock", noDeadlock(a, b));
  }
  {
    const made = await rpc(owner.headers, "add_private_game", { p_item_id: uuidv7(), p_title: "Moving Day", p_platform: snes });
    const gameId = made.body.private_game_id;
    const extra = uuidv7();
    const [a, b] = await race(`${as(owner)}\nselect public.update_private_game('${gameId}', 'Moving Day', '${n64}', 1);`, `${as(owner)}\nselect public.add_private_game_copy('${extra}', '${gameId}');`);
    check("a copy added while the game moves platform: the move goes ahead", a.out.includes('"changed": true'), firstLine(a));
    check("the add waits for it", b.ms >= 1000 && b.out.includes('"created": true'), `${b.ms} ms ${firstLine(b)}`);
    check("every copy is on the new platform", psql(`select string_agg(distinct claimed_platform_id::text, ',') from public.collection_items where private_game_id = '${gameId}';`) === n64);
    check("no deadlock", noDeadlock(a, b));
  }

  section("Editing and removing through the API");
  check("the owner renames it, with no confirmation needed", (await rpc(owner.headers, "update_private_game", { p_private_game: privateGame, p_title: "Joe & Mac 2: Lost in the Tropics", p_platform: snes, p_confirm_copies: null })).body?.changed === true);
  {
    const platformOf = () => psql(`select string_agg(distinct claimed_platform_id::text, ',') from public.collection_items where private_game_id = '${privateGame}';`);
    check("moving it to another platform unconfirmed is refused", error(await rpc(owner.headers, "update_private_game", { p_private_game: privateGame, p_title: "Joe & Mac 2: Lost in the Tropics", p_platform: n64, p_confirm_copies: null }), "confirm platform change"));
    check("and so is confirming a number of copies it no longer has", error(await rpc(owner.headers, "update_private_game", { p_private_game: privateGame, p_title: "Joe & Mac 2: Lost in the Tropics", p_platform: n64, p_confirm_copies: 1 }), "confirm platform change"));
    check("its copies stay where they are", platformOf() === snes);
  }
  check("and changes a copy's region", (await rpc(owner.headers, "set_my_private_copy_claim", { p_item: second, p_claim: { region_code: "ntsc-j" } })).body?.changed === true);
  check("and a copy's details", (await rpc(owner.headers, "update_collection_item", { p_item: first, p_changes: { completeness: "complete", box_condition: "good" } })).body === true);
  const read = (await rpc(owner.headers, "get_my_collection_item", { p_item: first })).body;
  check("the copy page reads it all", read?.private_game?.title === "Joe & Mac 2: Lost in the Tropics" && read?.status === "private" && read?.completeness === "complete" && read?.notes === "From a car boot sale",
    JSON.stringify(read?.private_game));
  const moveTo = await rpc(owner.headers, "move_my_copy", { p_item: first, p_release: release, p_expected_copy: { private_game_id: privateGame, platform_id: snes, region_code: "pal", edition_kind: null, edition_name: null }, p_expected_release_revision: Number(psql(`select revision from public.releases where id = '${release}';`)), p_confirm_other_game: true });
  check("no move puts a private copy on a release in this phase", moveTo.status >= 400 && count(`public.collection_items where id = '${first}' and private_game_id is not null and release_id is null`) === 1, moveTo.body?.message);
  psql(`update public.profiles set account_status = 'suspended' where id = '${owner.id}';`);
  check("a suspended owner can't add", error(await rpc(owner.headers, "add_private_game", { p_item_id: uuidv7(), p_title: "Suspended", p_platform: snes }), "account not active"));
  const removed = await rpc(owner.headers, "remove_private_game", { p_private_game: privateGame });
  check("but can remove a private game with every copy", removed.body === 2, removed.text);
  psql(`update public.profiles set account_status = 'active' where id = '${owner.id}';`);
  check("nothing of it is left", count(`public.private_games where id = '${privateGame}'`) === 0 && count(`public.collection_items where private_game_id = '${privateGame}'`) === 0);
  check("the owner's catalog copies are exactly as they were", catalogRows() === catalogBefore);

  section("Account deletion");
  const leaving = await createUser();
  await rpc(leaving.headers, "add_private_game", { p_item_id: uuidv7(), p_title: "Leaving Soon", p_platform: snes, p_details: { notes: "private" } });
  const deletion = await fetch(`${api}/auth/v1/admin/users/${leaving.id}`, { method: "DELETE", headers: service });
  check("Auth deletes an account that has private games", deletion.ok, `${deletion.status}`);
  check("and its private games and copies go with it",
    count(`public.private_games where owner_id = '${leaving.id}'`) + count(`public.collection_items where owner_id = '${leaving.id}'`) + count(`public.collection_item_private where owner_id = '${leaving.id}'`) === 0);
} catch (caught) {
  check("the checks ran to the end", false, caught.message);
} finally {
  let deletions = 0;
  for (const id of createdUsers) {
    const response = await fetch(`${api}/auth/v1/admin/users/${id}`, { method: "DELETE", headers: service });
    if (response.ok || response.status === 404) deletions += 1;
  }
  check("every test account is removed", deletions === createdUsers.size, `${deletions} of ${createdUsers.size}`);
  if (createdUsers.size) {
    const ids = [...createdUsers].map((id) => `'${id}'`).join(",");
    psql(`begin;
set local session_replication_role = replica;
delete from private.audit_events where actor_id in (${ids}) or target_profile_id in (${ids});
commit;`);
  }
  psql("delete from private.handle_holds where kind = 'released' and handle like 'pg\\_%';");
  // After the accounts: their unidentified copy holds the fixture's game.
  let fixtureRemoved = true;
  try {
    removeFixture();
  } catch {
    fixtureRemoved = false;
  }
  check("the catalog fixture is removed", fixtureRemoved);
  check("no collection or catalog data is left behind", footprint(psql, LEFTOVER_TABLES) === startingFootprint);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
