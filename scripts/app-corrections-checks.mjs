/**
 * Catalog Integrity (CI-2 to CI-4) end-to-end checks in the built app, over HTTP against the
 * local stack: withdrawing and restoring a platform pairing, excluding and restoring a whole
 * game, removing a relation, and who may do each. Forms are submitted as a browser without
 * JavaScript would; outcomes are judged by the database and the pages rendered after.
 *
 *   npm run build && npm run app:corrections-checks
 *
 * Local only. Uses its own two-game fixture and removes it, every test account and their
 * records at the end. Prints check names and statuses, never keys, tokens or cookies.
 */
import { randomBytes } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

import { appErrorLines, Browser, check, createUser, decode, deleteUsers, formById, formWith, location, psql, results, root, section, signInAs, startApp, stopApp } from "./app-harness.mjs";
import { footprint } from "./lib/footprint.mjs";

const plain = (html) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
const hrefs = (html) => [...html.matchAll(/href="([^"]+)"/g)].map((m) => decode(m[1]));
const NOT_AVAILABLE = "This page isn't available";
const users = [];

async function person(role = null) {
  const user = await createUser({ prefix: "cia", mfa: Boolean(role) });
  users.push(user.id);
  const browser = new Browser();
  await signInAs(browser, user, "/home");
  const welcome = await browser.get("/welcome");
  await browser.submit("/welcome", formWith(welcome.html, "handle"), { handle: `ci_${randomBytes(5).toString("hex")}` });
  if (role) psql(`insert into public.staff_roles (user_id, role) values ('${user.id}', '${role}');`);
  return { ...user, browser };
}

const GAME = "00000000-0000-4000-8000-00000000c1a1";
const OTHER = "00000000-0000-4000-8000-00000000c1a2";
const SLUG = "zqc-correction-quest";
const platform = (slug) => psql(`select id from public.platforms where slug = '${slug}';`);
const pairing = (p) => psql(`select status from public.game_platforms where game_id = '${GAME}' and platform_id = '${p}';`);
const gameStatus = () => psql(`select status from public.games where id = '${GAME}';`);
const BASIS = `'{"source": "wikidata", "reference": "Q999081", "physical_eligibility": "confirmed", "note": "Cartridge and box photographed; label checked against the listing"}'::jsonb`;

const LEFTOVER_TABLES = ["public.games", "public.game_platforms", "public.game_relations", "private.catalog_game_exclusions", "private.catalog_pairing_withdrawals", "private.catalog_verifications"];
const startingFootprint = footprint(psql, LEFTOVER_TABLES);

try {
  const snes = platform("snes");
  const nes = platform("nes");
  // A published identity with two verified pairings and no release, and a second game it relates to.
  psql(`begin;
insert into public.games (id, slug, title, sort_title, kind, status, verified_at) values ('${GAME}', '${SLUG}', 'Zqc Correction Quest', 'Zqc Correction Quest', 'game', 'published', now());
insert into public.games (id, title, sort_title, kind, status) values ('${OTHER}', 'Zqc Correction Remaster', 'Zqc Correction Remaster', 'game', 'under_review');
insert into public.game_platforms (game_id, platform_id, status, verified_at, verified_game_revision, verification_basis) values
  ('${GAME}', '${snes}', 'published', now(), 1, ${BASIS}), ('${GAME}', '${nes}', 'published', now(), 1, ${BASIS});
insert into public.game_relations (source_game_id, target_game_id, relation) values ('${GAME}', '${OTHER}', 'remaster_of');
commit;`);
  await startApp(3296);

  const editor = await person("catalog_editor");
  const admin = await person("admin");
  const admin2 = await person("admin");
  const collector = await person();
  const record = `/admin/catalog/games/${GAME}`;

  section("Who can reach it");
  const page = await editor.browser.get(record);
  check("an editor sees the catalog corrections on the game record", plain(page.html).includes("Catalog corrections"));
  check("with “Withdraw this platform” for each listed platform", [snes, nes].every((p) => hrefs(page.html).includes(`${record}/withdraw/${p}`)));
  check("but not “Exclude the whole game”: administrators only", !hrefs(page.html).includes(`${record}/exclude`));
  check("a collector gets the page for an address that doesn't exist", plain((await collector.browser.get(`${record}/withdraw/${nes}`)).html).includes(NOT_AVAILABLE));
  check("an editor can't open the game exclusion", plain((await editor.browser.get(`${record}/exclude`)).html).includes(NOT_AVAILABLE));
  check("an administrator sees “Exclude the whole game”", hrefs((await admin.browser.get(record)).html).includes(`${record}/exclude`));

  section("Withdrawing a platform, and restoring it");
  const withdrawPage = await editor.browser.get(`${record}/withdraw/${nes}`);
  const withdrawForm = formById(withdrawPage.html, "withdraw-pairing");
  check("the preview says what withdrawing does", plain(withdrawPage.html).includes("The game stays listed on its other platforms") && Boolean(withdrawForm));
  const noReason = await editor.browser.submit(`${record}/withdraw/${nes}`, withdrawForm, { reason: " " });
  check("without a reason it's refused", noReason.response.status !== 303 && pairing(nes) === "published");
  const forged = await collector.browser.submit(`${record}/withdraw/${nes}`, withdrawForm, { reason: "Forged" });
  check("a collector's forged withdrawal is refused", forged.response.status !== 303 && pairing(nes) === "published");
  const withdrawn = await editor.browser.submit(`${record}/withdraw/${nes}`, withdrawForm, { reason: "No NES release: a different game" });
  check("withdrawn, it lands on the record with a notice", withdrawn.response.status === 303 && location(withdrawn.response) === `${record}?notice=pairing_withdrawn` && pairing(nes) === "excluded");
  const afterWithdraw = plain((await editor.browser.get(record)).html);
  check("the record lists it as withdrawn, by the editor, with the reason", afterWithdraw.includes("withdrawn") && afterWithdraw.includes("by you") && afterWithdraw.includes("No NES release: a different game"));
  check("and doesn't offer the editor restoring their own withdrawal", afterWithdraw.includes("You withdrew it, so another editor restores it"));
  const lastPage = await editor.browser.get(`${record}/withdraw/${snes}`);
  check("the last listed platform can't be withdrawn, and the page says why", plain(lastPage.html).includes("last listed platform") && !formById(lastPage.html, "withdraw-pairing"));
  const withdrawal = psql(`select id from private.catalog_pairing_withdrawals where game_id = '${GAME}' and restored_at is null;`);
  const adminRecord = await admin.browser.get(record);
  const restorePairing = formById(adminRecord.html, `restore-pairing-${withdrawal}`);
  check("another editor is offered restoring it", Boolean(restorePairing));
  const restored = await admin.browser.submit(record, restorePairing, { reason: "Withdrawn by mistake" });
  check("restored, the pairing goes back to review, not straight to published", restored.response.status === 303 && location(restored.response) === `${record}?notice=pairing_restored` && pairing(nes) === "under_review");

  section("Excluding the whole game, and restoring it");
  check("its public page is there before", (await new Browser().get(`/games/${SLUG}`)).response.status === 200);
  const excludePage = await admin.browser.get(`${record}/exclude`);
  const excludeForm = formById(excludePage.html, "exclude-game");
  check("the preview says what excluding does and that nothing is deleted", plain(excludePage.html).includes("Nothing is deleted") && Boolean(excludeForm));
  check("with an evidence field, a reason and an acknowledgement", excludeForm && ["evidence", "reason", "acknowledge"].every((n) => excludeForm.names.includes(n)));
  const unacknowledged = await admin.browser.submit(`${record}/exclude`, excludeForm, { evidence: "Wikipedia: a separate game", reason: "Adaptation", acknowledge: "" });
  check("without the acknowledgement it's refused", unacknowledged.response.status !== 303 && gameStatus() === "published");
  const noEvidence = await admin.browser.submit(`${record}/exclude`, excludeForm, { evidence: " ", reason: "Adaptation", acknowledge: "yes" });
  check("without the evidence it's refused", noEvidence.response.status !== 303 && gameStatus() === "published");
  const excluded = await admin.browser.submit(`${record}/exclude`, excludeForm, { evidence: "Wikipedia: released as a separate game", reason: "Adaptation catalogued as the original", acknowledge: "yes" });
  check("confirmed, the game is excluded, not deleted", excluded.response.status === 303 && location(excluded.response) === `${record}?notice=game_excluded` && gameStatus() === "excluded" && pairing(snes) === "excluded");
  const gone = await new Browser().get(`/games/${SLUG}`);
  check("its public page is gone", gone.response.status === 404 || (!plain(gone.html).includes("Zqc Correction Quest") && plain(gone.html).includes("404")), `${gone.response.status} ${plain(gone.html).includes("Zqc Correction Quest") ? "title shown" : "title absent"}`);
  const ownPage = plain((await admin.browser.get(record)).html);
  check("the administrator who excluded it isn't offered restoring it", ownPage.includes("You excluded it, so another administrator restores it"));
  const exclusion = psql(`select id from private.catalog_game_exclusions where game_id = '${GAME}' and restored_at is null;`);
  const otherPage = await admin2.browser.get(record);
  const restoreGame = formById(otherPage.html, `restore-game-${exclusion}`);
  check("another administrator sees the evidence and is offered restoring it", plain(otherPage.html).includes("Wikipedia: released as a separate game") && Boolean(restoreGame));
  const back = await admin2.browser.submit(record, restoreGame, { reason: "Excluded by mistake" });
  check("restored, the game and its pairing are published again", back.response.status === 303 && gameStatus() === "published" && pairing(snes) === "published");
  check("and its public page is back", (await new Browser().get(`/games/${SLUG}`)).response.status === 200);

  section("Removing a relation, and the history");
  const edit = await editor.browser.get(`${record}/edit`);
  const removeForm = formById(edit.html, "remove-relation");
  check("the edit page offers removing the relation", Boolean(removeForm) && plain(edit.html).includes("Zqc Correction Remaster"));
  const removed = await editor.browser.submit(`${record}/edit`, removeForm, { relation_key: `remaster_of:${OTHER}`, reason: "Not a remaster" });
  check("removed, with a notice", removed.response.status === 303 && location(removed.response) === `${record}/edit?notice=relation_removed`
    && psql(`select count(*) from public.game_relations where source_game_id = '${GAME}';`) === "0");
  const history = plain((await editor.browser.get(record)).html);
  check("the record history shows each correction", ["Withdrew a platform from the game", "Restored a withdrawn platform to review", "Excluded the game from the catalog", "Restored the game from exclusion", "Removed a related game"].every((t) => history.includes(t)));

  const files = readdirSync(join(root, ".next", "static"), { recursive: true }).filter((f) => String(f).endsWith(".js"));
  const bundle = files.map((f) => readFileSync(join(root, ".next", "static", String(f)), "utf8")).join("\n");
  check("the browser bundle calls no correction function directly", !/exclude_game|restore_game_exclusion|withdraw_game_platform|restore_game_platform|remove_game_relation|get_game_corrections/.test(bundle), `${files.length} files`);
} catch (error) {
  check("the checks ran to the end", false, error.message);
} finally {
  stopApp();
  const ids = users.map((id) => `'${id}'`).join(",") || "null";
  // The history tables keep their rows by trigger; the fixture's are removed in replica mode.
  psql(`begin; set local session_replication_role = replica;
delete from private.catalog_game_exclusions where game_id in ('${GAME}', '${OTHER}');
delete from private.catalog_pairing_withdrawals where game_id in ('${GAME}', '${OTHER}');
delete from public.game_relations where source_game_id in ('${GAME}', '${OTHER}') or target_game_id in ('${GAME}', '${OTHER}');
delete from private.catalog_pairing_origins where game_id in ('${GAME}', '${OTHER}');
delete from public.game_platforms where game_id in ('${GAME}', '${OTHER}');
delete from private.catalog_record_origins where game_id in ('${GAME}', '${OTHER}');
delete from private.catalog_verifications where game_id in ('${GAME}', '${OTHER}');
delete from public.games where id in ('${GAME}', '${OTHER}');
commit;`);
  const deleted = await deleteUsers();
  psql("delete from private.handle_holds where kind = 'released' and handle like 'ci\\_%';");
  const all = [...new Set([...deleted, ...users])].map((id) => `'${id}'`).join(",");
  if (all || ids) psql(`begin; set local session_replication_role = replica; delete from private.audit_events where ${all ? `actor_id in (${all}) or target_profile_id in (${all}) or ` : ""}metadata ->> 'id' in ('${GAME}', '${OTHER}'); commit;`);
  check("no fixture, exclusion or withdrawal is left behind", footprint(psql, LEFTOVER_TABLES) === startingFootprint);
}

const errorLines = appErrorLines();
check("the app logged no errors", errorLines.length === 0, `${errorLines.length} lines`);
for (const line of errorLines.slice(0, 10)) console.log(`  ${line}`);
console.log(`\n${results.passed} passed, ${results.failed} failed`);
process.exit(results.failed === 0 ? 0 : 1);
