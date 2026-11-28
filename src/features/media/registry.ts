import "server-only";

import registry from "@/assets/game-images/registry.json";

import { featuredImageFor, type GameImage, imageFor, imageProblems, type ImageKind, type ImageQuery, releaseImageFor } from "./game-images";

/** The approved image for a game's page (see game-images.ts), or null: never a stand-in. */
export function approvedImageFor(query: ImageQuery): GameImage | null {
  return imageFor(registry.images as GameImage[], query);
}

/** Every approved image of a game, for a gallery: shown only when there are some. */
export function approvedImagesOf(game: string): GameImage[] {
  return (registry.images as GameImage[]).filter((i) => i.game === game && imageProblems(i).length === 0);
}

/** The approved photo of a featured game's media, of exactly its region and kind (see featuredImageFor), or null. */
export function approvedFeaturedImageFor(query: { game: string; platform: string; region: string; kind: ImageKind }): GameImage | null {
  return featuredImageFor(registry.images as GameImage[], query);
}

/** The approved photo of exactly this release, for its card (see releaseImageFor), or null. */
export function approvedReleaseImageFor(query: { game: string; platform: string; release: string }): GameImage | null {
  return releaseImageFor(registry.images as GameImage[], query);
}
