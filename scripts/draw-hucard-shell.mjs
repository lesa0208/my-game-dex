// Draws just the PC Engine HuCard shell (scripts/lib/hucard-shell.mjs) into
// src/assets/collection/media/hucard.webp and records it in manifest.json, leaving every other
// shell and entry as it is. scripts/derive-collection-art.mjs draws it too, with the rest.
//
//   node scripts/draw-hucard-shell.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { drawHucard } from "./lib/hucard-shell.mjs";

const OUT = join(import.meta.dirname, "..", "src", "assets", "collection");
const file = join(OUT, "manifest.json");
const manifest = JSON.parse(readFileSync(file, "utf8"));
manifest.media.hucard = await drawHucard(join(OUT, "media", "hucard.webp"));
writeFileSync(file, `${JSON.stringify(manifest, null, 2)}\n`);
console.log("manifest.json: hucard recorded");
