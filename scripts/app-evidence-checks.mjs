/**
 * M18b Phase 4B-1d end-to-end checks: the editorial evidence interface in the built app, on the
 * scratch stack. Isolated human-role fixture accounts (catalog editors with a real TOTP factor, a
 * collector) act through the pages, forms submitted the way a browser without JavaScript would;
 * outcomes are judged by the database and the pages rendered after. Covers who reaches the panel,
 * independent acceptance (nobody accepts their own evidence or evidence for their own record),
 * the recent-verification step-up, publication blocked and then allowed, revision invalidation,
 * rejection, withdrawal, the worklist, the submission review, and that every decision expires
 * the public catalog's cache, so the app stops (and starts) offering exact copies at once.
 *
 *   npm run build && MGD_STACK=scratch npm run app:evidence-checks
 *   PR_SCREENSHOTS=<folder> ... also takes screenshots of the interface.
 *
 * Synthetic records only ("Evd…" titles), removed at the end with every test account. Never
 * approves real evidence: the evidence here is about fictional releases on scratch.
 */
import { randomBytes } from "node:crypto";
import { mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";

import {
  appErrorLines,
  Browser,
  check,
  createUser,
  decode,
  deleteUsers,
  formById,
  formWith,
  forms,
  location,
  psql,
  readSession,
  results,
  root,
  section,
  signInAs,
  startApp,
  stopApp,
} from "./app-harness.mjs";
import { installFixture, removeFixture } from "./catalog-fixture.mjs";
import { decodeClaims } from "./lib/mfa-session.mjs";
import { stackName } from "./lib/stack.mjs";

if (stackName !== "scratch") {
  console.error(`Refusing: the evidence checks run only on the scratch stack (MGD_STACK=scratch), not "${stackName}".`);
  process.exit(1);
}

const plain = (html) => decode(html.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ");
const NOT_AVAILABLE = "This page isn't available";
const TAG = `Evd${randomBytes(3).toString("hex")}`;
const SHOTS = process.env.PR_SCREENSHOTS || null;
const users = [];
let origin = null;
let browser = null;

async function person(role = null) {
  const user = await createUser({ prefix: "evd", mfa: Boolean(role) });
  users.push(user.id);
  const http = new Browser();
  await signInAs(http, user, "/home");
  const welcome = await http.get("/welcome");
  const handle = `ev_${randomBytes(5).toString("hex")}`;
  await http.submit("/welcome", formWith(welcome.html, "handle"), { handle });
  if (role) psql(`insert into public.staff_roles (user_id, role) values ('${user.id}', '${role}');`);
  return { ...user, handle, browser: http };
}
const sessionOf = (user) => decodeClaims(readSession(user.browser).session.access_token).session_id;
/** Makes the user's TOTP verification 11 minutes old, or fresh again. Only postgres can do this. */
const age = (user, fresh = false) =>
  psql(`update auth.mfa_amr_claims set updated_at = now() - interval '${fresh ? "0" : "11"} minutes' where session_id = '${sessionOf(user)}';`);
const evidence = (id) => psql(`select status || '/' || coalesce(attested_revision::text, '-') from private.release_physical_evidence where id = '${id}';`);
const evidenceCount = (release) => Number(psql(`select count(*) from private.release_physical_evidence where release_id = '${release}';`));
const latestEvidence = (release) => psql(`select id from private.release_physical_evidence where release_id = '${release}' order by recorded_at desc limit 1;`);
const revision = (release) => psql(`select revision from public.releases where id = '${release}';`);

/** A screenshot as the user, in a real browser with their session. Only with PR_SCREENSHOTS. */
async function shot(user, file, path, { width = 1440, height = 1100, anchor = null } = {}) {
  if (!SHOTS) return;
  if (!browser) {
    const { chromium } = createRequire(join(root, "package.json"))("playwright-core");
    browser = await chromium.launch({ channel: "msedge", headless: true });
    mkdirSync(SHOTS, { recursive: true });
  }
  const context = await browser.newContext({ viewport: { width, height }, colorScheme: "dark", deviceScaleFactor: 2 });
  await context.addCookies([...user.browser.cookies].map(([name, value]) => ({ name, value, url: origin })));
  const page = await context.newPage();
  await page.goto(origin + path, { waitUntil: "networkidle" });
  if (anchor) await page.locator(anchor).first().scrollIntoViewIfNeeded();
  await page.evaluate(() => document.activeElement instanceof HTMLElement && document.activeElement.blur());
  await page.screenshot({ path: join(SHOTS, file), fullPage: !anchor });
  await context.close();
}

try {
  installFixture();
  origin = await startApp(3298);
  const creator = await person("catalog_editor");
  const reviewer = await person("catalog_editor");
  const acceptor = await person("catalog_editor");
  const third = await person("catalog_editor");
  const collector = await person();

  section("Setup: an editor creates a release, another verifies it");
  const newGame = await creator.browser.get("/admin/catalog/games/new");
  await creator.browser.submit("/admin/catalog/games/new", formById(newGame.html, "new-game"), { title: `${TAG} Lantern Ridge`, kind: "game", first_release_year: "1994", reason: "From the box" });
  const g = psql(`select id from public.games where title = '${TAG} Lantern Ridge';`);
  const newRelease = await creator.browser.get(`/admin/catalog/releases/new?game=${g}`);
  await creator.browser.submit(`/admin/catalog/releases/new?game=${g}`, formById(newRelease.html, "new-release"), {
    platform: "snes", format: "snes-game-pak-na", region_code: "ntsc-uc", edition_name: "Standard", edition_kind: "standard", media_count: "1", packaging_code: "cardboard-box",
    product_code: `${TAG}-1`, reason: "From the box",
  });
  const r = psql(`select id from public.releases where product_code = '${TAG}-1';`);
  const path = `/admin/catalog/releases/${r}`;
  await reviewer.browser.submit(`/admin/catalog/games/${g}`, formById((await reviewer.browser.get(`/admin/catalog/games/${g}`)).html, "verify-game"), { reason: "Title checked" });
  await reviewer.browser.submit(path, formById((await reviewer.browser.get(path)).html, "verify-release"), { reason: "Serial checked" });
  check("the release is verified, not published", psql(`select status || '/' || (verified_by = '${reviewer.id}') from public.releases where id = '${r}';`) === "under_review/true");

  section("Publication is blocked, and says why");
  let page = await reviewer.browser.get(path);
  check("the record says publication is blocked: no accepted evidence for this revision", page.html.includes('data-publication-blocked="no-evidence"') && plain(page.html).includes("publication is blocked: no accepted evidence attests this revision"));
  check("and offers no form to publish", !formById(page.html, "publish-release"));
  check("its evidence panel says the same, and that it can't take exact copies", page.html.includes('data-evidence-panel="blocked"') && plain(page.html).includes("can't be published and can't take exact copies"));
  check("and that evidence never makes an image displayable", plain(page.html).includes("It never makes an image displayable"));
  await shot(reviewer, "01-release-blocked-no-evidence.png", path, { anchor: "#evidence" });

  section("Who may record evidence");
  check("a collector gets the page for an address that doesn't exist", plain((await collector.browser.get(path)).html).includes(NOT_AVAILABLE));
  const recordForm = formById(page.html, `record-evidence-${r}`);
  check(
    "an editor gets the form to record evidence: kind, what it shows, a private source",
    Boolean(recordForm) &&
      // The harness's form parser stops at the note's textarea, so the fields are read from the page itself.
      ["kind", "note", "source_reference", "reason"].every((n) =>
        page.html.includes('name="' + n + '"'),
      ),
  );
  const forgedRecord = await collector.browser.submit(path, recordForm, {
    kind: "item_photos",
    note: "Forged evidence from a collector account",
    reason: "Mine",
  });
  check(
    "a collector's forged form records nothing",
    forgedRecord.response.status !== 303 && evidenceCount(r) === 0,
  );
  const tooShort = await reviewer.browser.submit(path, recordForm, {
    kind: "item_photos",
    note: "Looks right",
    reason: "Photos",
  });
  check(
    "a note that doesn't say what the evidence shows is refused",
    tooShort.response.status !== 303 && evidenceCount(r) === 0,
  );
  const recorded = await reviewer.browser.submit(path, recordForm, {
    kind: "item_photos",
    note: "Photos of the cartridge label, its back and the box spine with the product code",
    source_reference: "archive/evd-1",
    reason: "Photos from the seller",
  });
  const ev1 = latestEvidence(r);
  check("an editor records evidence, and comes back to the panel", recorded.response.status === 303 && location(recorded.response).startsWith(`${path}?notice=evidence_recorded`) && evidence(ev1) === "pending/-");
  page = await reviewer.browser.get(path);
  check("the panel lists it as pending, with its private source and who recorded it", page.html.includes(`data-evidence-item="${ev1}"`) && page.html.includes('data-evidence-status="pending"')
    && plain(page.html).includes("archive/evd-1") && plain(page.html).includes(`@${reviewer.handle} (you)`));
  check("its recorder is told another editor accepts it, with no form to do it", page.html.includes('data-evidence-accept-problem="own evidence"') && !formById(page.html, `accept-${ev1}`));
  check("nor to reject it", !formById(page.html, `reject-${ev1}`));
  check("publication is still blocked", page.html.includes('data-publication-blocked="no-evidence"'));
  await shot(reviewer, "02-release-pending-evidence.png", path, { anchor: "#evidence" });

  section("Accepting takes an independent editor with a recent verification");
  const creatorPage = await creator.browser.get(path);
  check("the release's creator is told why they can't accept it", creatorPage.html.includes('data-evidence-accept-problem="own record"') && !formById(creatorPage.html, `accept-${ev1}`));
  page = await acceptor.browser.get(path);
  const acceptForm = formById(page.html, `accept-${ev1}`);
  check("another editor gets the form to accept it for the current revision", Boolean(acceptForm) && plain(page.html).includes(`Accept for revision ${revision(r)}`));
  await shot(acceptor, "03-release-accept-form.png", path, { anchor: "#evidence" });
  const selfAccept = await reviewer.browser.submit(path, acceptForm, { reason: "Mine" });
  check("the recorder's forged acceptance is refused by the database", selfAccept.response.status !== 303 && evidence(ev1) === "pending/-");
  const byCreator = await creator.browser.submit(path, acceptForm, { reason: "Mine" });
  check("and so is the creator's", byCreator.response.status !== 303 && evidence(ev1) === "pending/-");
  age(acceptor);
  const stale = await acceptor.browser.submit(path, acceptForm, { reason: "Checked" });
  check("with an old verification, accepting goes to step-up and changes nothing", stale.response.status === 303 && location(stale.response).startsWith("/settings/security/verify?next=") && evidence(ev1) === "pending/-");
  check("and the panel asks for a recent verification instead of offering the form", plain((await acceptor.browser.get(path)).html).includes("Recording and deciding evidence need a recent verification"));
  age(acceptor, true);
  const accepted = await acceptor.browser.submit(path, acceptForm, { reason: "Label and serial match the record" });
  check("verified again, the independent editor accepts it", accepted.response.status === 303 && evidence(ev1) === `accepted/${revision(r)}`);
  page = await acceptor.browser.get(path);
  check("the panel says it attests the current revision", page.html.includes('data-evidence-current="true"') && page.html.includes('data-evidence-panel="qualifies"'));
  check("its acceptor is told another editor publishes it", page.html.includes('data-publication-blocked="own-evidence"') && !formById(page.html, "publish-release"));
  page = await reviewer.browser.get(path);
  const publishForm = formById(page.html, "publish-release");
  check("another editor now gets the form to publish", Boolean(publishForm));
  await shot(reviewer, "04-release-ready-to-publish.png", path, { anchor: "#review" });
  const published = await reviewer.browser.submit(path, publishForm, { reason: "Ready" });
  check("and publishes it", published.response.status === 303 && psql(`select status from public.releases where id = '${r}';`) === "published");
  check("its evidence still attests it, as published", evidence(ev1) === `accepted/${revision(r)}`);

  section("Every decision reaches the public pages at once");
  const slug = psql(`select slug from public.games where id = '${g}';`);
  const fastAdd = `/games/${slug}/add?platform=snes&region=ntsc-uc&release=${r}`;
  check("the published release is offered for exact copies", !(await new Browser().get(fastAdd)).html.includes("data-exact-copy-unavailable"));
  page = await acceptor.browser.get(path);
  await acceptor.browser.submit(path, formById(page.html, `withdraw-${ev1}`), { reason: "The photos were of another printing" });
  check("an editor withdraws the evidence", evidence(ev1) === `withdrawn/${revision(r)}`);
  check("and the public page stops offering the release for exact copies at once (its cache is expired)", (await new Browser().get(fastAdd)).html.includes("data-exact-copy-unavailable"));
  check("the release stays published", psql(`select status from public.releases where id = '${r}';`) === "published");
  let worklist = await reviewer.browser.get("/admin/catalog/evidence");
  check("the worklist lists it as withdrawn", worklist.html.includes(`data-evidence-work="${r}"`) && worklist.html.includes('data-evidence-state="withdrawn"'));
  check("a collector can't see the worklist", plain((await collector.browser.get("/admin/catalog/evidence")).html).includes(NOT_AVAILABLE));

  section("New evidence, an edit, and attesting again");
  page = await third.browser.get(path);
  await third.browser.submit(path, formById(page.html, `record-evidence-${r}`), { kind: "item_inspection", note: "Inspected the cartridge and box in hand: label, serial and spine match", reason: "In hand" });
  const ev2 = latestEvidence(r);
  page = await acceptor.browser.get(path);
  await acceptor.browser.submit(path, formById(page.html, `accept-${ev2}`), { reason: "Inspection report checked" });
  check("new evidence is recorded and independently accepted", evidence(ev2) === `accepted/${revision(r)}`);
  check("and the release is offered for exact copies again", !(await new Browser().get(fastAdd)).html.includes("data-exact-copy-unavailable"));
  psql(`update public.releases set publisher_name = '${TAG} Works' where id = '${r}';`);
  page = await reviewer.browser.get(path);
  check("after an edit, the panel says the evidence is for an earlier revision", page.html.includes('data-evidence-current="false"') && plain(page.html).includes(`the release is now at revision ${revision(r)}`));
  worklist = await reviewer.browser.get("/admin/catalog/evidence");
  check("and the worklist lists the release as outdated", worklist.html.includes(`data-evidence-work="${r}"`) && worklist.html.includes('data-evidence-state="stale"'));
  await shot(reviewer, "05-worklist.png", "/admin/catalog/evidence");
  const attest = formById(page.html, `accept-${ev2}`);
  check("another editor gets the form to attest it for the new revision", Boolean(attest) && plain(page.html).includes(`Attest for revision ${revision(r)}`));
  await reviewer.browser.submit(path, attest, { reason: "Edit checked against the inspection" });
  check("and attests it", evidence(ev2) === `accepted/${revision(r)}`);
  check("the release leaves the worklist", !(await reviewer.browser.get("/admin/catalog/evidence")).html.includes(`data-evidence-work="${r}"`));

  section("Rejecting");
  page = await third.browser.get(path);
  await third.browser.submit(path, formById(page.html, `record-evidence-${r}`), { kind: "retail_listing", note: "A retail listing showing a different box and serial", reason: "Listing" });
  const ev3 = latestEvidence(r);
  check("the recorder can't reject their own evidence", !formById((await third.browser.get(path)).html, `reject-${ev3}`));
  page = await acceptor.browser.get(path);
  await acceptor.browser.submit(path, formById(page.html, `reject-${ev3}`), { reason: "Not this release" });
  check("another editor rejects it", evidence(ev3) === "rejected/-");
  check("and the release still qualifies on the other evidence", psql(`select count(*) from private.release_physical_evidence e join public.releases r on r.id = e.release_id where e.release_id = '${r}' and e.status = 'accepted' and e.attested_revision = r.revision;`) === "1");
  await shot(acceptor, "06-release-evidence-history.png", path, { anchor: "#evidence" });
  await shot(acceptor, "07-release-evidence-phone.png", path, { width: 390, height: 1400, anchor: "#evidence" });

  section("A submission's review: approval blocked until evidence is accepted");
  const submit = await collector.browser.get(`/submit?game=${slug}`);
  await collector.browser.submit(`/submit?game=${slug}`, formWith(submit.html, "platform"), { platform: "snes", media_format: "snes-cartridge-jp-pal", region: "pal", physical: "on" });
  const sub = psql(`select id from public.catalog_change_requests where submitted_by = '${collector.id}';`);
  const review = `/admin/catalog/${sub}`;
  page = await reviewer.browser.get(review);
  const start = forms(page.html).find((f) => f.hidden.decision === "start");
  await reviewer.browser.submit(review, start, { reason: "Checking it" });
  page = await reviewer.browser.get(review);
  check("in review, the evidence panel is there", page.html.includes("data-evidence-panel") && Boolean(formById(page.html, `record-evidence-${psql(`select release_id from public.catalog_change_requests where id = '${sub}';`)}`)));
  check("and approval says why it's blocked, with no form to approve", page.html.includes('data-approval-blocked="no-evidence"') && !forms(page.html).some((f) => f.hidden.decision === "approve"));
  await shot(reviewer, "08-submission-approval-blocked.png", review, { anchor: "#review-approve" });

  const errors = appErrorLines();
  check("the app logged no errors", errors.length === 0, errors.slice(0, 3).join(" | "));
} catch (error) {
  check("the checks ran to the end", false, error.message);
} finally {
  await browser?.close();
  stopApp();
  psql(`begin;
create temp table our_games on commit drop as select id from public.games where title like '${TAG}%';
delete from public.catalog_change_requests where game_id in (select id from our_games);
delete from public.release_components where release_id in (select id from public.releases where game_id in (select id from our_games));
delete from public.releases where game_id in (select id from our_games);
delete from public.games where id in (select id from our_games);
commit;`);
  const ids = await deleteUsers();
  const list = ids.map((id) => `'${id}'`).join(",") || "null";
  psql(`begin; set local session_replication_role = replica; delete from private.audit_events where actor_id in (${list}) or target_profile_id in (${list}); commit;`);
  psql("delete from private.handle_holds where kind = 'released' and handle like 'ev\\_%';");
  removeFixture();
  check("no record, evidence, account, hold or audit row is left behind",
    psql(`select (select count(*) from public.games where title like '${TAG}%') + (select count(*) from auth.users where id in (${list}))
      + (select count(*) from private.release_physical_evidence e where not exists (select 1 from public.releases r where r.id = e.release_id))
      + (select count(*) from private.handle_holds where handle like 'ev\\_%') + (select count(*) from private.audit_events where actor_id in (${list}));`) === "0");
  console.log(`\n${results.passed} passed, ${results.failed} failed`);
  process.exit(results.failed ? 1 : 0);
}
