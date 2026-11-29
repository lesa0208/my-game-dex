import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

import { featuredImageFor, imageCaption, imageFor, imageProblems, labelFitsRecess, labelImageFor, releaseImageFor } from "./game-images.ts";

const root = join(import.meta.dirname, "..", "..", "..");
const base = {
  game: "chrono-trigger",
  platform: "snes",
  region: "ntsc-uc",
  release: null,
  kind: "cartridge",
  width: 1200,
  height: 760,
  alt: "Chrono Trigger cartridge for the Super Nintendo, North American release",
  source: { name: "Owner's photograph", url: null },
  license: "user_contributed",
  licenseDetail: "Photographed by its owner, who agreed to its use",
  attribution: null,
  approvedBy: "Editor",
  approvedOn: "2026-11-26",
};
const image = (id, extra = {}) => ({ ...base, id, file: `game-images/chrono-trigger/${id}.webp`, ...extra });

test("the registry lists only valid, approved images, and every file is there", () => {
  const registry = JSON.parse(readFileSync(join(root, "src", "assets", "game-images", "registry.json"), "utf8"));
  assert.ok(Array.isArray(registry.images));
  const ids = new Set();
  for (const entry of registry.images) {
    assert.deepEqual(imageProblems(entry), [], `${entry.id}: ${imageProblems(entry).join(", ")}`);
    assert.ok(existsSync(join(root, "public", entry.file)), `${entry.id}: missing ${entry.file}`);
    assert.ok(!ids.has(entry.id), `${entry.id} twice`);
    ids.add(entry.id);
  }
});

test("an image without its source, licence or approval is never listed", () => {
  assert.deepEqual(imageProblems(image("ok")), []);
  assert.ok(imageProblems(image("a", { license: "fair_use" })).includes("license"));
  assert.ok(imageProblems(image("b", { licenseDetail: " " })).includes("license detail"));
  assert.ok(imageProblems(image("c", { source: { name: "", url: null } })).includes("source"));
  assert.ok(imageProblems(image("d", { source: { name: "Site", url: "http://example.test/x.jpg" } })).includes("source url"));
  assert.ok(imageProblems(image("e", { approvedBy: "" })).includes("approved by"));
  assert.ok(imageProblems(image("f", { file: "https://example.test/hotlink.jpg" })).includes("file"));
  // And an invalid one isn't chosen even if it matches.
  assert.equal(imageFor([image("g", { license: "unknown" })], { game: "chrono-trigger", platform: "snes", region: "ntsc-uc", release: null }), null);
});

test("the exact release first, then platform and region, then any region on that platform", () => {
  const release = "0190a0a0-0000-7000-8000-000000000001";
  const images = [image("na"), image("pal", { region: "pal" }), image("any", { region: null }), image("rel", { release })];
  const q = (platform, region, rel = null) => imageFor(images, { game: "chrono-trigger", platform, region, release: rel })?.id ?? null;
  assert.equal(q("snes", "ntsc-uc", release), "rel");
  assert.equal(q("snes", "ntsc-uc"), "na");
  assert.equal(q("snes", "pal"), "pal");
  assert.equal(q("snes", "ntsc-j"), "any");
  assert.equal(q("snes", null), "any");
});

test("never another platform's image, nor another region's when the region is known", () => {
  const images = [image("na")];
  assert.equal(imageFor(images, { game: "chrono-trigger", platform: "playstation", region: null, release: null }), null);
  assert.equal(imageFor(images, { game: "chrono-trigger", platform: "snes", region: "pal", release: null }), null);
  assert.equal(imageFor(images, { game: "another-game", platform: "snes", region: null, release: null }), null);
});

test("with no platform chosen, only a game imaged on a single platform shows one", () => {
  assert.equal(imageFor([image("na")], { game: "chrono-trigger", platform: null, region: null, release: null })?.id, "na");
  assert.equal(imageFor([image("na"), image("ps", { platform: "playstation", region: null })], { game: "chrono-trigger", platform: null, region: null, release: null }), null);
});

test("a featured game shows only an approved photo of its exact region and kind", () => {
  const query = { game: "chrono-trigger", platform: "snes", region: "ntsc-uc", kind: "cartridge" };
  assert.equal(featuredImageFor([image("na")], query)?.id, "na");
  assert.equal(featuredImageFor([image("any", { region: null })], query), null, "not an image for every region: labels differ");
  assert.equal(featuredImageFor([image("jp", { region: "ntsc-j" })], query), null, "not another region's");
  assert.equal(featuredImageFor([image("box", { kind: "box" })], query), null, "not a box for a cartridge");
  assert.equal(featuredImageFor([image("ps", { platform: "playstation" })], query), null, "not another platform's");
  assert.equal(featuredImageFor([image("unapproved", { approvedBy: "" })], query), null, "not one without its approval");
  assert.equal(featuredImageFor([image("na")], { ...query, game: "super-metroid" }), null, "not another game's");
});

test("every featured lineup is about seven games, each one release in its platform's real format", async () => {
  // e03ba4c: the lineup is built by featuredLineup (src/features/shelf/featured.ts), not a literal.
  const { featuredLineup } = await import("../shelf/featured.ts");
  const snesCart = (platform, format, region) => (platform === "snes" ? { kind: "snes-cart", region: region === "ntsc-uc" ? "NTSC-U" : region === "pal" ? "PAL" : "NTSC-J" } : null);
  const lineup = featuredLineup("snes", {}, snesCart);
  const games = lineup.slots.map((s) => s.game);
  assert.equal(games.length, 7);
  assert.equal(games[3], "super-metroid", "Super Metroid stands in the middle");
  assert.ok(lineup.region === "ntsc-uc" && lineup.media?.kind === "snes-cart" && lineup.media.region === "NTSC-U", "one region, and the shell drawn is that region's");
  assert.equal(new Set(games).size, 7, "no game twice");
});

test("the caption never claims to be the collector's copy", () => {
  assert.equal(imageCaption(image("na"), "NTSC-U/C"), "An example cartridge (NTSC-U/C), not necessarily your copy.");
  assert.equal(imageCaption(image("r", { release: "0190a0a0-0000-7000-8000-000000000001" }), null), "This release, not necessarily your copy.");
});

// Game Details 2.0, Phase 3: the Gallery's items.
test("the Gallery: an approved photo keeps its source, licence and credit; IGDB's screenshots go through the app's route", async () => {
  const { galleryItems, screenshotSize, viewerMaxWidth } = await import("./gallery.ts");
  const { LICENSE_LABELS } = await import("./game-images.ts");
  const photo = image("snes-ntsc-uc-cartridge", { source: { name: "Example Archive", url: "https://example.test/item" }, license: "licensed", licenseDetail: "CC BY 4.0", attribution: "Photo: A. Collector" });
  const items = galleryItems({
    title: "Chrono Trigger",
    photos: [photo],
    licenseLabels: LICENSE_LABELS,
    platformName: (s) => (s === "snes" ? "SNES" : null),
    regionName: (c) => (c === "ntsc-uc" ? "NTSC-U/C" : null),
    screenshots: [
      { imageId: "scabc", width: 256, height: 224 },
      { imageId: "scdef", width: 1920, height: 1080 },
      { imageId: "scghi", width: null, height: null },
    ],
    igdbUrl: "https://www.igdb.com/games/chrono-trigger",
  });
  assert.equal(items.length, 4);
  const [p, s1, s2, s3] = items;
  assert.deepEqual(
    { src: p.src, width: p.width, height: p.height, alt: p.alt, label: p.label, credit: p.credit },
    { src: "/game-images/chrono-trigger/snes-ntsc-uc-cartridge.webp", width: 1200, height: 760, alt: photo.alt, label: "SNES · NTSC-U/C · Cartridge", credit: { name: "Example Archive", url: "https://example.test/item", license: "Licensed · CC BY 4.0", attribution: "Photo: A. Collector" } },
  );
  // Never IGDB's own address, and never the cropped "screenshot_big".
  assert.equal(s1.src, "/media/igdb/720p/scabc.jpg");
  assert.equal(s2.src, "/media/igdb/1080p/scdef.jpg");
  assert.equal(s3.src, "/media/igdb/720p/scghi.jpg");
  assert.ok(items.every((i) => !/igdb\.com|screenshot_big/.test(i.src)));
  assert.deepEqual([s1.width, s1.height], [256, 224]);
  assert.equal(s1.alt, "Screenshot 1 of 3 from Chrono Trigger");
  assert.deepEqual(s1.credit, { name: "IGDB.com", url: "https://www.igdb.com/games/chrono-trigger", license: null, attribution: null });
  assert.equal(screenshotSize({ imageId: "x", width: 1280, height: 720 }), "720p");
  // The viewer: a small original up to three times its size, a large one at its own, never past 1280.
  assert.equal(viewerMaxWidth(256), 768);
  assert.equal(viewerMaxWidth(512), 1024);
  assert.equal(viewerMaxWidth(1000), 1000);
  assert.equal(viewerMaxWidth(1595), 1280);
  assert.equal(viewerMaxWidth(null), 1280);
});

test("the Gallery: no sources, no items; nothing filled in", async () => {
  const { galleryItems } = await import("./gallery.ts");
  const { LICENSE_LABELS } = await import("./game-images.ts");
  assert.deepEqual(galleryItems({ title: "Tetris", photos: [], licenseLabels: LICENSE_LABELS, platformName: () => null, regionName: () => null, screenshots: [], igdbUrl: null }), []);
});

test("Physical Releases 2.0: a release card shows only a photo of exactly that release, never an example", () => {
  const release = "0190a0a0-0000-7000-8000-000000000001";
  const other = "0190a0a0-0000-7000-8000-000000000002";
  const images = [image("na"), image("any", { region: null }), image("rel", { release })];
  const q = (rel, extra = {}) => releaseImageFor(images, { game: "chrono-trigger", platform: "snes", release: rel, ...extra })?.id ?? null;
  assert.equal(q(release), "rel");
  // Another release of the same platform and region gets no stand-in.
  assert.equal(q(other), null);
  // Never across platforms or games, even with the release's id.
  assert.equal(q(release, { platform: "playstation" }), null);
  assert.equal(q(release, { game: "another-game" }), null);
  // An image that fails its checks (no licence) is never shown.
  assert.equal(releaseImageFor([image("bad", { release, license: "unknown" })], { game: "chrono-trigger", platform: "snes", release }), null);
});

test("the label pilot: a label goes only on exactly its release's cartridge, in its own region", () => {
  const na = "0190a0a0-0000-7000-8000-00000000000a";
  const pal = "0190a0a0-0000-7000-8000-00000000000b";
  const variant = "0190a0a0-0000-7000-8000-00000000000c";
  const label = (id, extra = {}) => image(id, { kind: "label", release: na, region: "ntsc-uc", width: 860, height: 400, ...extra });
  const images = [label("na-label"), image("na-cart", { release: na }), image("any", { region: null })];
  const q = (extra = {}) => labelImageFor(images, { game: "chrono-trigger", platform: "snes", region: "ntsc-uc", release: na, ...extra })?.id ?? null;
  assert.equal(q(), "na-label");
  // Never on another release, edition or variant of the same game, nor in another region.
  assert.equal(q({ release: pal, region: "pal" }), null);
  assert.equal(q({ release: variant }), null);
  assert.equal(q({ region: "pal" }), null);
  // Never across games or platforms, even with the release's id.
  assert.equal(q({ game: "another-game" }), null);
  assert.equal(q({ platform: "playstation" }), null);
  // A photo of the cartridge, or an example for every region, is never used as its label.
  assert.equal(labelImageFor([image("na-cart", { release: na })], { game: "chrono-trigger", platform: "snes", region: "ntsc-uc", release: na }), null);
  // Without approval (no approver, no licence), nothing: the shell keeps its usual label.
  for (const missing of [{ approvedBy: "" }, { license: "unknown" }, { licenseDetail: " " }]) {
    assert.equal(labelImageFor([label("unapproved", missing)], { game: "chrono-trigger", platform: "snes", region: "ntsc-uc", release: na }), null);
  }
  // A label must name its release and region: it's never an example for every release.
  assert.ok(imageProblems(label("no-release", { release: null })).includes("label release"));
  assert.ok(imageProblems(label("no-region", { region: null })).includes("label release"));
  assert.deepEqual(imageProblems(label("ok")), []);
});

test("the label pilot: a label scan is never shown as a photo on the game's page or a release card", () => {
  const na = "0190a0a0-0000-7000-8000-00000000000a";
  const label = image("na-label", { kind: "label", release: na, region: "ntsc-uc" });
  assert.equal(imageFor([label], { game: "chrono-trigger", platform: "snes", region: "ntsc-uc", release: na }), null);
  assert.equal(releaseImageFor([label], { game: "chrono-trigger", platform: "snes", release: na }), null);
  assert.equal(featuredImageFor([label], { game: "chrono-trigger", platform: "snes", region: "ntsc-uc", kind: "cartridge" }), null);
});

test("the label pilot: a label must fit its recess: never stretched, never visibly cropped", () => {
  // The North American SNES recess (manifest.json): 54.15% of 600 px by 41.2% of 368 px.
  const recess = (54.15 * 600) / (41.2 * 368);
  assert.ok(labelFitsRecess({ width: 643, height: 300 }, recess));
  assert.ok(labelFitsRecess({ width: 2143, height: 1000 }, recess));
  // A cover-shaped image, a square one or a much wider one doesn't fit.
  assert.equal(labelFitsRecess({ width: 300, height: 420 }, recess), false);
  assert.equal(labelFitsRecess({ width: 500, height: 500 }, recess), false);
  assert.equal(labelFitsRecess({ width: 1000, height: 300 }, recess), false);
  assert.equal(labelFitsRecess({ width: 0, height: 300 }, recess), false);
});
