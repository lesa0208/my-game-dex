import type { StaticImageData } from "next/image";

import pixelLamp from "@/assets/decor/decor-pixel-lamp.webp";
import wallFrame from "@/assets/decor/decor-wall-frame.webp";

/**
 * The collector room's objects (V4.1b, scripts/prepare-decor-art.mjs). Each is a transparent
 * image of the object alone: its shadow, reflection and light are CSS layers. The approved
 * headers use two: the framed picture and the pixel star (V4.6 removed the unused ones).
 */
export type DecorAsset = "wall-frame" | "pixel-star";

export type DecorAssetInfo = {
  src: StaticImageData;
  /** How it meets the room: it stands on the board, or it hangs on the wall above the board (a frame). */
  mount: "stand" | "wall";
  /** Where its base touches the board, as fractions of its width from the left and the right. */
  foot: [number, number];
  /** The light it gives: the pixel star's golden glow. */
  light?: "star";
};

export const DECOR_ASSETS: Record<DecorAsset, DecorAssetInfo> = {
  "wall-frame": { src: wallFrame, mount: "wall", foot: [0.02, 0.02] },
  "pixel-star": { src: pixelLamp, mount: "stand", foot: [0.19, 0.27], light: "star" },
};
