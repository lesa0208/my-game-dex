// V2.1b: prepares the product owner's shelf textures (the originals stay outside Git, untouched)
// as the WebP files the open shelves use (docs/architecture/shelves-v2.md, "Textures").
//
//   node scripts/prepare-shelf-textures.mjs <source-dir> [preview-dir]
//
// <source-dir> holds wood-top.png, wood-front.png and wall.png. Each texture is cropped to the
// target's aspect ratio and scaled uniformly (never stretched), then made to repeat without a
// seam: the end of the strip is crossfaded into its start over a wide band, so the last column
// runs straight into the first. [preview-dir] receives each result tiled twice, to check by eye.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import sharp from "sharp";

const [source, preview] = process.argv.slice(2);
if (!source) throw new Error("Usage: node scripts/prepare-shelf-textures.mjs <source-dir> [preview-dir]");
const OUT = "src/assets/shelf";

const TEXTURES = [
  // The board's top: a band through the figured grain (knots kept: they are the wood's own).
  { name: "wood-top", width: 2048, height: 256, band: 0.56, wrapX: true },
  // The front edge: the even middle, away from the bevel highlight and dark edge baked into the
  // source's top and bottom (the arris is drawn by the CSS, the same along the whole board).
  { name: "wood-front", width: 2048, height: 128, band: 0.5, wrapX: true },
  // The wall: the whole square, scaled, its faint edge seams crossfaded both ways; a higher
  // quality, so the very dark, subtle plaster doesn't band into blocks.
  { name: "wall", width: 1024, height: 1024, band: 0.5, wrapX: true, wrapY: true, quality: 92 },
];

/** Crossfades the strip's last `overlap` columns into its first ones and drops them: seamless in x. */
function wrapSeamless(data, w, h, overlap) {
  const outW = w - overlap;
  const out = Buffer.alloc(outW * h * 3);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < outW; x++) {
      const i = (y * outW + x) * 3;
      const own = (y * w + x) * 3;
      if (x >= overlap) {
        data.copy(out, i, own, own + 3);
        continue;
      }
      // Smoothstep from the tail (continuing the strip's end) to the strip's own start.
      const t = (x + 0.5) / overlap;
      const k = t * t * (3 - 2 * t);
      const tail = (y * w + (w - overlap + x)) * 3;
      for (let c = 0; c < 3; c++) out[i + c] = Math.round(data[tail + c] * (1 - k) + data[own + c] * k);
    }
  }
  return { data: out, width: outW };
}

mkdirSync(OUT, { recursive: true });
if (preview) mkdirSync(preview, { recursive: true });
for (const t of TEXTURES) {
  const src = sharp(join(source, `${t.name}.png`)).removeAlpha();
  const { width: sw, height: sh } = await src.metadata();
  // Keep the source's full width, plus a crossfade band when it must wrap; crop the height to match.
  const overlapSrc = t.wrapX ? Math.round(sw * (t.wrapY ? 0.06 : 0.12)) : 0;
  const cropH = t.wrapY ? sh : Math.min(sh, Math.round(((sw - overlapSrc) * t.height) / t.width));
  const top = Math.max(0, Math.min(sh - cropH, Math.round(sh * t.band - cropH / 2)));
  let { data, info } = await src.extract({ left: 0, top, width: sw, height: cropH }).raw().toBuffer({ resolveWithObject: true });
  let width = info.width;
  let height = cropH;
  if (t.wrapX) ({ data, width } = wrapSeamless(data, width, height, overlapSrc));
  if (t.wrapY) {
    // The same in y: turn the image a quarter, crossfade, turn it back.
    const turned = await sharp(data, { raw: { width, height, channels: 3 } }).rotate(90).raw().toBuffer();
    const wrapped = wrapSeamless(turned, height, width, overlapSrc);
    data = await sharp(wrapped.data, { raw: { width: wrapped.width, height: width, channels: 3 } }).rotate(-90).raw().toBuffer();
    height = wrapped.width;
  }
  const img = sharp(data, { raw: { width, height, channels: 3 } }).resize(t.width, t.height, { fit: "fill", kernel: "lanczos3" });
  const webp = await img.clone().webp({ quality: t.quality ?? 82, effort: 6 }).toBuffer();
  writeFileSync(join(OUT, `${t.name}.webp`), webp);
  const scaleX = t.width / width;
  const scaleY = t.height / height;
  console.log(
    `${t.name}.webp ${t.width}×${t.height} ${(webp.length / 1024).toFixed(1)} KB; source rows ${top}–${top + cropH} of ${sh}` +
      `, scale ${scaleX.toFixed(4)} × ${scaleY.toFixed(4)} (aspect kept within ${(Math.abs(scaleX / scaleY - 1) * 100).toFixed(2)}%)` +
      (t.wrapX ? `, ${overlapSrc}px crossfade${t.wrapY ? " in x and y" : ""}` : ""),
  );
  if (preview) {
    const tile = await sharp(webp).png().toBuffer();
    const across = 2;
    const down = t.wrapY ? 2 : 1;
    await sharp({ create: { width: t.width * across, height: t.height * down, channels: 3, background: "#000" } })
      .composite(Array.from({ length: across * down }, (_, k) => ({ input: tile, left: (k % across) * t.width, top: Math.floor(k / across) * t.height })))
      .png()
      .toFile(join(preview, `${t.name}-tiled.png`));
  }
}

// V2.3: the cabinet's vertical posts, whose grain runs up and down: the front edge's texture
// (above) turned a quarter, so the posts are the same wood as the boards.
{
  const post = await sharp(join(OUT, "wood-front.webp")).rotate(90).webp({ quality: 82, effort: 6 }).toBuffer();
  writeFileSync(join(OUT, "wood-post.webp"), post);
  const meta = await sharp(post).metadata();
  console.log(`wood-post.webp ${meta.width}×${meta.height} ${(post.length / 1024).toFixed(1)} KB; the front edge's texture turned 90°`);
}
