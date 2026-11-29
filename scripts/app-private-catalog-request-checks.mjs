/**
 * M19 Phase 5: a collector who identified a missing game through Wikidata asks for it in the
 * catalog, editors add it with the existing review and publication workflow, and the collector
 * links their private game to it. In a real browser (collector) and through the editors' own
 * MFA-verified sessions (the same database functions the admin forms call), against a local
 * stand-in for Wikidata serving a real, trimmed record (Super Mario World, Q853143, CC0) under a
 * fictional title.
 *
 *   - The private game's page offers "Suggest it for the catalog" (an explicit action): the
 *     existing submission form, filled in from the private game, adds no second copy.
 *   - Once suggested, the page shows the open suggestion instead of offering it again.
 *   - The existing submission lookup finds the Wikidata item; editor A confirms it as the game's
 *     source, starts the review and records the release's physical evidence; editor B accepts the
 *     evidence (nobody accepts their own); editor A approves. Game, pairing and release are published.
 *   - The collector's monthly check (Phase 4) finds the published game; they confirm the link
 *     (Phase 3). One catalog game, no duplicate: a second suggestion is offered the catalog game.
 *
 *   npm run build && MGD_TEST_STACK=scratch node scripts/test-stack.mjs run app:private-catalog-request-checks
 *
 * With MGD_SCREENSHOT_DIR set (outside the repository), it saves screenshots there.
 * The scratch or test stack only. Makes its own accounts, submission and catalog game and
 * removes all of it at the end. Prints check names, never keys, tokens or cookies.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { join } from "node:path";

import { chromium } from "playwright-core";

import { api, appErrorLines, Browser, check, createUser, deleteUsers, formWith, psql, publishableKey, readSession, results, section, signInAs, startApp, stopApp } from "./app-harness.mjs";
import { stackName } from "./lib/stack.mjs";

if (stackName !== "scratch" && stackName !== "test") {
  console.error("Refusing: run on the scratch or test stack.");
  process.exit(2);
}

const shots = process.env.MGD_SCREENSHOT_DIR ?? null;
if (shots) mkdirSync(shots, { recursive: true });
const DESKTOP = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };
const TITLE = `Zqv Lantern Isle ${randomBytes(3).toString("hex")}`;
const QID = "Q990001201";

// ---------------------------------------------------------------------------
// The stand-in for Wikidata
// ---------------------------------------------------------------------------

const MARIO = JSON.parse(readFileSync(new URL("./fixtures/wikidata-b1/real-q853143-trimmed.json", import.meta.url), "utf8")).entities.Q853143;
const ENTITY = { ...structuredClone(MARIO), id: QID, lastrevid: 4242, labels: { en: { language: "en", value: TITLE } }, aliases: {} };
const LABELS = { Q170420: "Nintendo EAD", Q8093: "Nintendo" };
const seen = [];
const wikidata = createServer((req, res) => {
  const url = new URL(req.url, "http://127.0.0.1");
  const p = url.searchParams;
  seen.push(url.search);
  const send = (status, body) => {
    res.writeHead(status, { "content-type": "application/json" });
    res.end(JSON.stringify(body));
  };
  if (p.get("action") === "wbsearchentities") return send(200, { search: p.get("search") === TITLE ? [{ id: QID }] : [] });
  if (p.get("action") === "wbgetentities") {
    const ids = (p.get("ids") ?? "").split("|");
    if (p.get("props") === "labels") return send(200, { entities: Object.fromEntries(ids.filter((id) => LABELS[id]).map((id) => [id, { labels: { en: { value: LABELS[id] } } }])) });
    return send(200, { entities: ids.includes(QID) ? { [QID]: ENTITY } : {} });
  }
  return send(400, { error: "unknown action" });
});
await new Promise((resolve) => wikidata.listen(0, "127.0.0.1", resolve));
process.env.MGD_WIKIDATA_API_URL = `http://127.0.0.1:${wikidata.address().port}/w/api.php`;
process.env.WIKIDATA_USER_AGENT = "MyGameDexChecks/1.0 (https://example.test/checks)";

// Wikidata cleared as a source for the confirmation, as in the enrichment checks; restored afterwards.
const clearance = psql("select coalesce(terms_sha256, '') || '|' || coalesce(terms_reviewed_at::text, '') || '|' || coalesce(cleared_note, '') || '|' || commercial_use_cleared from private.external_providers where code = 'wikidata';");
psql("update private.external_providers set terms_sha256 = coalesce(terms_sha256, repeat('a', 64)), terms_reviewed_at = coalesce(terms_reviewed_at, now()), cleared_note = coalesce(cleared_note, 'App check clearance (restored after)'), commercial_use_cleared = true where code = 'wikidata';");

// ---------------------------------------------------------------------------

let browser;
let origin;
const requests = [];

async function account(prefix, role = null) {
  const user = await createUser({ prefix, mfa: Boolean(role) });
  const http = new Browser();
  await signInAs(http, user, "/home");
  const welcome = await http.get("/welcome");
  await http.submit("/welcome", formWith(welcome.html, "handle"), { handle: `${prefix}_${randomBytes(5).toString("hex")}` });
  if (role) psql(`insert into public.staff_roles (user_id, role) values ('${user.id}', '${role}');`);
  return { ...user, http };
}
/** A database function, called with the person's own session (as the app's server does). */
async function rpc(person, name, body) {
  const response = await fetch(`${api}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: publishableKey, Authorization: `Bearer ${readSession(person.http).session.access_token}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  return { status: response.status, text: await response.text() };
}
/** A browser page as the person, with their session's cookies. */
async function pageAs(person, viewport = DESKTOP) {
  const context = await browser.newContext({ viewport, colorScheme: "dark" });
  await context.addCookies([...person.http.cookies].map(([name, value]) => ({ name, value, url: origin })));
  return context.newPage();
}
async function eventually(condition, ms = 15000) {
  const until = Date.now() + ms;
  for (;;) {
    if (await condition().catch(() => false)) return true;
    if (Date.now() > until) return false;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
}
async function shot(page, name) {
  if (!shots) return;
  const viewport = page.viewportSize();
  const height = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: viewport.width, height: Math.min(Math.max(height, viewport.height), 6000) });
  await page.screenshot({ path: join(shots, `${name}.png`) });
  await page.setViewportSize(viewport);
}
const text = async (page) => (await page.locator("main").innerText()).replace(/\s+/g, " ");
const sameTitle = () => psql(`select count(*) from public.games where title = '${TITLE}';`);

try {
  origin = await startApp(3299);
  for (const channel of ["msedge", "chrome"]) {
    try {
      browser = await chromium.launch({ channel, headless: true });
      break;
    } catch {
      // Try the next one.
    }
  }
  if (!browser) throw new Error("Needs Microsoft Edge or Google Chrome installed.");
  const collector = await account("pcr");
  const editorA = await account("pcea", "catalog_editor");
  const editorB = await account("pceb", "catalog_editor");
  const desk = await pageAs(collector);

  section("The collector has a private game identified through Wikidata");
  await desk.goto(`${origin}/collection/private/new?${new URLSearchParams({ title: TITLE, platform: "snes", wikidata: QID })}`, { waitUntil: "networkidle" });
  await desk.locator("main form#add-private-game select[name=region]").selectOption("ntsc-uc");
  await desk.locator("main form#add-private-game").getByRole("button", { name: "Add a Private Game" }).click();
  await desk.waitForURL((u) => /^\/collection\/[0-9a-f-]{36}$/.test(u.pathname), { timeout: 15000 });
  const privateCopy = new URL(desk.url()).pathname.split("/")[2];
  const privateGame = psql(`select id from public.private_games where owner_id = '${collector.id}' and title = '${TITLE}';`);
  check("the private game keeps the Wikidata item the collector chose", psql(`select wikidata_id from public.private_games where id = '${privateGame}';`) === QID);
  check("the catalog doesn't have the game", sameTitle() === "0" && (await desk.locator("main details#link-catalog").getAttribute("data-catalog-match")) === "none");
  const suggest = desk.locator("main [data-catalog-suggest]").getByRole("link", { name: "Suggest it for the catalog" });
  check("its page offers to suggest it for the catalog, as an explicit action", (await suggest.count()) === 1);
  check("choosing it in Wikidata made no request by itself", psql(`select count(*) from public.catalog_change_requests where submitted_by = '${collector.id}';`) === "0");
  await shot(desk, "p5-1-private-game-suggest");

  section("Suggesting it reuses the existing submission");
  await suggest.click();
  await desk.waitForURL((u) => u.pathname === "/submit");
  const params = new URL(desk.url()).searchParams;
  check("the submission form opens filled in from the private game: title, platform and region", params.get("title") === TITLE && params.get("platform") === "snes" && params.get("region") === "ntsc-uc" && (await desk.locator("main form#new-submission input[name=title]").inputValue()) === TITLE);
  check("it says the copy stays in the private game, and offers no second copy", (await desk.locator("main [data-from-private]").count()) === 1 && (await desk.locator("main form#new-submission input[name=add_copy]").count()) === 0);
  await shot(desk, "p5-2-submit-from-private");
  const copiesBefore = psql(`select count(*) from public.collection_items where owner_id = '${collector.id}';`);
  await desk.locator("main form#new-submission input[name=physical]").check();
  await desk.locator("main form#new-submission").getByRole("button", { name: /submit/i }).click();
  const submitted = await desk.waitForURL((u) => /^\/submissions\/[0-9a-f-]{36}/.test(u.pathname), { timeout: 15000 }).then(() => true, () => false);
  if (!submitted) throw new Error(`not submitted: ${(await desk.locator("main form#new-submission [role=alert]").allInnerTexts()).join(" | ")} ${desk.url()}`);
  const request =new URL(desk.url()).pathname.split("/")[2];
  requests.push(request);
  const game = psql(`select game_id from public.catalog_change_requests where id = '${request}';`);
  const releaseId = psql(`select release_id from public.catalog_change_requests where id = '${request}';`);
  check("the request is the existing kind: a new game with its physical release, awaiting editors", psql(`select request_type || '/' || status || '/' || created_game from public.catalog_change_requests where id = '${request}';`).endsWith("/true") && psql(`select status from public.games where id = '${game}';`) !== "published");
  check("no copy was added: the private game still holds the collector's copy", psql(`select count(*) from public.collection_items where owner_id = '${collector.id}';`) === copiesBefore);
  await desk.goto(`${origin}/collection/${privateCopy}`, { waitUntil: "networkidle" });
  check("back on the private game, the open suggestion is shown instead of a second one", (await desk.locator(`main [data-catalog-suggested="${request}"]`).count()) === 1 && (await desk.locator("main [data-catalog-suggest]").count()) === 0);

  section("The existing lookup finds the Wikidata item");
  const looked = await eventually(async () => psql(`select status from private.submission_enrichments where submission_id = '${request}';`) === "single_match");
  check("the submission's automatic lookup found the item the collector chose", looked && psql(`select candidates -> 0 ->> 'external_id' from private.submission_enrichments where submission_id = '${request}';`) === QID);
  check("only the title and platform went to Wikidata", seen.length > 0 && seen.every((q) => !/note|price|storage|copy/i.test(q)) && seen.some((q) => new URLSearchParams(q).get("search") === TITLE));

  section("Editors review and approve it, with the existing workflow");
  const version = () => Number(psql(`select version from public.catalog_change_requests where id = '${request}';`));
  const releaseRevision = () => Number(psql(`select revision from public.releases where id = '${releaseId}';`));
  const review = await pageAs(editorA);
  await review.goto(`${origin}/admin/catalog/${request}`, { waitUntil: "networkidle" });
  check("editor A's existing review page shows the request and its Wikidata match", (await text(review)).includes(TITLE) && (await text(review)).includes(QID));
  await shot(review, "p5-3-editor-review");
  await review.context().close();
  const confirmed = await rpc(editorA, "decide_submission_enrichment", { p_submission: request, p_external_id: QID, p_decision: "confirm", p_reason: "Same game: title and platform match" });
  check("editor A confirms the Wikidata item as the game's source", confirmed.status === 200, confirmed.text);
  check("which records the source, with its provenance", psql(`select count(*) from private.external_references where provider_code = 'wikidata' and external_id = '${QID}' and game_id = '${game}';`) === "1" && psql(`select count(*) from private.provider_records where external_id = '${QID}' and matched_game_id = '${game}';`) === "1");
  const started = await rpc(editorA, "start_submission_review", { p_request: request, p_expected_version: version(), p_reason: "Reviewing" });
  check("editor A starts the review", started.status === 200, started.text);
  // As on the review page ("correct the record"): what the release needs before it can be published.
  const completed = await rpc(editorA, "update_release", { p_release: releaseId, p_changes: { edition_name: "Standard", edition_kind: "standard", media_count: 1, packaging_code: "cardboard-box", media_format_code: "snes-game-pak-na" }, p_reason: "Standard edition, one boxed North American cartridge" });
  check("editor A completes and classifies the release record (edition, count, packaging, format)", completed.status === 200, completed.text);
  // The release keeps its own rule: accepted physical evidence, from two different editors.
  const recorded = await rpc(editorA, "record_release_evidence", {
    p_release: releaseId, p_expected_revision: releaseRevision(), p_kind: "item_photos",
    p_note: "The collector's photos show the SNES cartridge, front and back, with its label.", p_source_reference: null, p_supplied_by: collector.id, p_reason: "Collector's photos",
  });
  check("editor A records the physical evidence for the release", recorded.status === 200, recorded.text);
  const evidence = psql(`select id from private.release_physical_evidence where release_id = '${releaseId}' order by recorded_at desc limit 1;`);
  const ownAccept = await rpc(editorA, "accept_release_evidence", { p_evidence: evidence, p_expected_release_revision: releaseRevision(), p_reason: "Fine" });
  check("editor A can't accept evidence they recorded", ownAccept.status >= 400);
  const accepted = await rpc(editorB, "accept_release_evidence", { p_evidence: evidence, p_expected_release_revision: releaseRevision(), p_reason: "Photos match" });
  check("editor B accepts it", accepted.status === 200, accepted.text);
  const decide = await pageAs(editorA);
  await decide.goto(`${origin}/admin/catalog/${request}`, { waitUntil: "networkidle" });
  const approveForm = decide.locator("main form#decision-approve");
  check("the review page offers Approve, with listed reasons: nothing to write", (await approveForm.count()) === 1 && (await approveForm.locator('input[name="reason_choice"]').count()) >= 3);
  await approveForm.getByLabel("Matches a reliable source I checked").check();
  await approveForm.scrollIntoViewIfNeeded();
  await shot(decide, "p5-4-editor-approve");
  await approveForm.locator('button[type="submit"]').click();
  await decide.waitForURL((u) => u.searchParams.get("notice") === "approved", { timeout: 15000 }).catch(() => undefined);
  check("editor A approves it in the review form with one choice and one button", new URL(decide.url()).searchParams.get("notice") === "approved", decide.url());
  await decide.context().close();
  check("the approval's reason is the listed one", psql(`select reason from private.audit_events where actor_id = '${editorA.id}' and action::text = 'catalog_submission_approved' order by occurred_at desc limit 1;`) === "Matches a reliable source I checked");
  check("the game is a published catalog identity on the SNES", psql(`select g.status || '/' || gp.status from public.games g join public.game_platforms gp on gp.game_id = g.id where g.id = '${game}';`) === "published/published");
  check("with its evidence-backed physical release", psql(`select status from public.releases where id = '${releaseId}';`) === "published");
  check("the request is closed as approved", psql(`select status from public.catalog_change_requests where id = '${request}';`) === "approved");
  check("every step is in the audit log", Number(psql(`select count(*) from private.audit_events where actor_id in ('${editorA.id}', '${editorB.id}');`)) >= 4);
  check("one catalog game with the title: no duplicate", sameTitle() === "1");

  section("The collector links their private game");
  await desk.goto(`${origin}/collection`, { waitUntil: "networkidle" });
  const entry = desk.locator(`main [data-suggestion="${privateGame}"]`);
  check("their monthly check finds it as an exact Wikidata match", (await entry.getAttribute("data-kind")) === "wikidata" && (await entry.innerText()).includes("Match found"));
  await shot(desk, "p5-5-collection-match");
  await entry.getByRole("link", { name: /^Review and confirm/ }).click();
  await desk.waitForURL((u) => u.pathname === `/collection/${privateCopy}`);
  const box = desk.locator("main details#link-catalog");
  check("the private game's page has it chosen for them to confirm", (await box.locator(`[data-catalog-candidate="${game}"] input[type=radio]`).isChecked()));
  await box.locator("input[name=confirm]").check();
  await box.getByRole("button", { name: "Link to the catalog game" }).click();
  await desk.waitForURL((u) => u.searchParams.get("notice") === "private_linked", { timeout: 15000 });
  check("the copy is now the catalog game's, with no release chosen", psql(`select coalesce(claimed_game_id::text, 'none') || ':' || coalesce(release_id::text, 'none') || ':' || coalesce(private_game_id::text, 'none') from public.collection_items where id = '${privateCopy}';`) === `${game}:none:none`);
  check("its region is kept, the private game is gone, and the collection has the same copies", psql(`select claimed_region_code from public.collection_items where id = '${privateCopy}';`) === "ntsc-uc" && psql(`select count(*) from public.private_games where id = '${privateGame}';`) === "0" && psql(`select count(*) from public.collection_items where owner_id = '${collector.id}';`) === copiesBefore);
  await shot(desk, "p5-6-linked");

  section("No duplicate requests");
  const phone = await pageAs(collector, PHONE);
  await phone.goto(`${origin}/submit?${new URLSearchParams({ title: TITLE, platform: "snes", check: "1" })}`, { waitUntil: "networkidle" });
  check("suggesting the same game again offers the catalog game first", (await phone.locator(`main a[href^="/games/"]`).filter({ hasText: TITLE }).count()) >= 1);
  await shot(phone, "p5-7-again-offers-catalog-phone");
  await phone.context().close();
  check("still one catalog game with the title", sameTitle() === "1");
  await desk.context().close();
} catch (error) {
  check("the checks ran to the end", false, error.message.split("\n")[0]);
} finally {
  await browser?.close();
  stopApp();
  wikidata.close();
  const deleted = await deleteUsers();
  const ids = deleted.map((u) => `'${u}'`).join(",") || "null";
  const subs = requests.map((r) => `'${r}'`).join(",") || "null";
  psql(`begin; set local session_replication_role = replica;
delete from public.collection_items where claimed_game_id in (select id from public.games where title = '${TITLE}');
delete from private.external_references where external_id = '${QID}';
delete from private.provider_records where import_run_id in (select id from private.import_runs where source_name like 'submission-lookup:%');
delete from private.import_runs where source_name like 'submission-lookup:%';
delete from private.catalog_record_origins where game_id in (select id from public.games where title = '${TITLE}') or release_id in (select r.id from public.releases r join public.games g on g.id = r.game_id where g.title = '${TITLE}');
delete from private.game_title_keys where game_id in (select id from public.games where title = '${TITLE}');
delete from private.release_physical_evidence where release_id in (select r.id from public.releases r join public.games g on g.id = r.game_id where g.title = '${TITLE}');
delete from private.catalog_verifications where game_id in (select id from public.games where title = '${TITLE}') or release_id in (select r.id from public.releases r join public.games g on g.id = r.game_id where g.title = '${TITLE}');
delete from private.submission_enrichments where submission_id in (${subs});
delete from public.catalog_change_requests where id in (${subs});
delete from public.releases where game_id in (select id from public.games where title = '${TITLE}');
delete from public.game_platforms where game_id in (select id from public.games where title = '${TITLE}');
delete from public.games where title = '${TITLE}';
delete from private.audit_events where actor_id in (${ids}) or target_profile_id in (${ids});
commit;`);
  psql("delete from private.handle_holds where kind = 'released' and (handle like 'pcr\\_%' or handle like 'pcea\\_%' or handle like 'pceb\\_%');");
  const [terms, reviewed, note, cleared] = clearance.split("|");
  psql(`update private.external_providers set commercial_use_cleared = ${cleared === "true"}, terms_sha256 = ${terms ? `'${terms}'` : "null"}, terms_reviewed_at = ${reviewed ? `'${reviewed}'` : "null"}, cleared_note = ${note ? `'${note.replaceAll("'", "''")}'` : "null"} where code = 'wikidata';`);
  check("nothing is left behind", psql(`select count(*) from public.games where title = '${TITLE}';`) === "0" && psql(`select count(*) from public.catalog_change_requests where id in (${subs});`) === "0" && psql(`select count(*) from private.external_references where external_id = '${QID}';`) === "0");
}

const errorLines = appErrorLines();
check("the app logged no errors", errorLines.length === 0, `${errorLines.length} lines`);
for (const line of errorLines.slice(0, 10)) console.log(`  ${line}`);
console.log(`\n${results.passed} passed, ${results.failed} failed`);
process.exit(results.failed ? 1 : 0);
