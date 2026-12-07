import "server-only";

import { readFileSync } from "node:fs";

import registry from "@/assets/game-images/registry.json";

import { featuredImageFor, type GameImage, imageFor, imageProblems, type ImageKind, type ImageQuery, labelFitsRecess, labelImageFor, releaseImageFor } from "./game-images";

/** The approved image for a game's page (see game-images.ts), or null: never a stand-in. */
export function approvedImageFor(query: ImageQuery): GameImage | null {
  return imageFor(registry.images as GameImage[], query);
}

/** Every approved image of a game, for a gallery: shown only when there are some. Never a label scan: it's drawn on its cartridge. */
export function approvedImagesOf(game: string): GameImage[] {
  return (registry.images as GameImage[]).filter((i) => i.game === game && i.kind !== "label" && imageProblems(i).length === 0);
}

/** The approved photo of a featured game's media, of exactly its region and kind (see featuredImageFor), or null. */
export function approvedFeaturedImageFor(query: { game: string; platform: string; region: string; kind: ImageKind }): GameImage | null {
  return featuredImageFor(registry.images as GameImage[], query);
}

/** The approved photo of exactly this release, for its card (see releaseImageFor), or null. */
export function approvedReleaseImageFor(query: { game: string; platform: string; release: string }): GameImage | null {
  return releaseImageFor(registry.images as GameImage[], query);
}

// ---------------------------------------------------------------------------
// Release labels (the M19 label pilot)
// ---------------------------------------------------------------------------

/**
 * Test-only labels, for the shelf checks on the disposable scratch stack and nowhere else:
 * read only when the app runs with MGD_STACK=scratch and MGD_LABEL_FIXTURES naming a fixture
 * file (scripts/app-shelf-checks.mjs writes one outside the repo). Each fixture's id starts
 * "test-label-" and its art, an inline SVG, says TEST LABEL, so a fixture can never pass for a
 * real label. Nothing is served from /public for them.
 */
type LabelFixtures = { images: GameImage[]; art: Record<string, string> };
let fixtures: LabelFixtures | null | undefined;

function labelFixtures(env: NodeJS.ProcessEnv = process.env): LabelFixtures | null {
  if (fixtures !== undefined) return fixtures;
  fixtures = null;
  if (env.MGD_STACK !== "scratch" || !env.MGD_LABEL_FIXTURES) return fixtures;
  const file = JSON.parse(readFileSync(env.MGD_LABEL_FIXTURES, "utf8")) as Partial<LabelFixtures>;
  const art = file.art ?? {};
  const marked = (id: string) => typeof art[id] === "string" && art[id].startsWith("<svg") && art[id].includes("TEST LABEL");
  fixtures = { images: (file.images ?? []).filter((i) => i.id.startsWith("test-label-") && marked(i.id)), art };
  return fixtures;
}

/**
 * The approved label of exactly this copy's release (labelImageFor), as the client draws it, or
 * null: then the shell keeps its usual label. Refused unless its proportions fit the shell's recess
 * (`recessAspect`, width over height, within labelFitsRecess's tolerance): never stretched, and cropped by
 * at most that sliver.
 */
export function approvedLabelFor(query: { game: string; platform: string; region: string; release: string }, recessAspect: number) {
  const test = labelFixtures();
  const image = labelImageFor([...(registry.images as GameImage[]), ...(test?.images ?? [])], query);
  if (!image || !labelFitsRecess(image, recessAspect)) return null;
  const inline = test?.images.includes(image) ? test.art[image.id] : undefined;
  return {
    id: image.id,
    src: inline ? `data:image/svg+xml;charset=utf-8,${encodeURIComponent(inline)}` : `/${image.file}`,
    width: image.width,
    height: image.height,
  };
}
