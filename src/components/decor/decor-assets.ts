import type { StaticImageData } from "next/image";

import boxStack from "@/assets/decor/decor-box-stack.webp";
import comicsStanding from "@/assets/decor/decor-comics-standing.webp";
import deskLamp from "@/assets/decor/decor-desk-lamp.webp";
import pixelLamp from "@/assets/decor/decor-pixel-lamp.webp";
import plantSmall from "@/assets/decor/decor-plant-small.webp";
import plantTrailing from "@/assets/decor/decor-plant-trailing.webp";
import wallFrame from "@/assets/decor/decor-wall-frame.webp";

/**
 * V4.1b: the collector room's objects (scripts/prepare-decor-art.mjs). Each is a transparent
 * image of the object alone: its shadow, reflection and light are CSS layers.
 */
export type DecorAsset = "plant-trailing" | "desk-lamp" | "comics" | "plant-small" | "wall-frame" | "pixel-star" | "box-stack";

export type DecorAssetInfo = {
  src: StaticImageData;
  /**
   * How it meets the room: it stands on the board, hangs over the board's front edge (its pot
   * stands on the board, the rest falls in front of the edge), or hangs on the wall above it.
   */
  mount: "stand" | "drape" | "wall";
  /** Where its base touches the board, as fractions of its width from the left and the right. */
  foot: [number, number];
  /** A drape: the share of its height below the pot's bottom. */
  drape?: number;
  /** The light it gives: the desk lamp's warm cone, the pixel star's golden glow. */
  light?: "lamp" | "star";
};

export const DECOR_ASSETS: Record<DecorAsset, DecorAssetInfo> = {
  "plant-trailing": { src: plantTrailing, mount: "drape", foot: [0.44, 0.13], drape: 0.487 },
  "desk-lamp": { src: deskLamp, mount: "stand", foot: [0.37, 0.03], light: "lamp" },
  comics: { src: comicsStanding, mount: "stand", foot: [0.05, 0.05] },
  "plant-small": { src: plantSmall, mount: "stand", foot: [0.14, 0.14] },
  "wall-frame": { src: wallFrame, mount: "wall", foot: [0.02, 0.02] },
  "pixel-star": { src: pixelLamp, mount: "stand", foot: [0.19, 0.27], light: "star" },
  "box-stack": { src: boxStack, mount: "stand", foot: [0.06, 0.03] },
};

/** The bulb under the desk lamp's shade, as fractions of the image (measured). */
export const LAMP_BULB = { x: 0.355, y: 0.417 };
