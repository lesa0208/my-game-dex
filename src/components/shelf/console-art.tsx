import Image, { type StaticImageData } from "next/image";

import gameBoy from "@/assets/collection/consoles/game-boy.webp";
import gameBoyAdvance from "@/assets/collection/consoles/game-boy-advance.webp";
import gameBoyColor from "@/assets/collection/consoles/game-boy-color.webp";
import megaDrive from "@/assets/collection/consoles/mega-drive.webp";
import n64 from "@/assets/collection/consoles/n64.webp";
import nes from "@/assets/collection/consoles/nes.webp";
import playstation from "@/assets/collection/consoles/playstation.webp";
import playstation2 from "@/assets/collection/consoles/playstation-2.webp";
import saturn from "@/assets/collection/consoles/saturn.webp";
import snes from "@/assets/collection/consoles/snes.webp";
import artPlaystation3 from "@/assets/collection/consoles/playstation-3.webp";
import artPlaystation4 from "@/assets/collection/consoles/playstation-4.webp";
import artPlaystation5 from "@/assets/collection/consoles/playstation-5.webp";
import artPsp from "@/assets/collection/consoles/psp.webp";
import artPsVita from "@/assets/collection/consoles/ps-vita.webp";
import artNintendoDs from "@/assets/collection/consoles/nintendo-ds.webp";
import artNintendo3ds from "@/assets/collection/consoles/nintendo-3ds.webp";
import artWii from "@/assets/collection/consoles/wii.webp";
import artWiiU from "@/assets/collection/consoles/wii-u.webp";
import artSwitch from "@/assets/collection/consoles/switch.webp";
import artGamecube from "@/assets/collection/consoles/gamecube.webp";
import artVirtualBoy from "@/assets/collection/consoles/virtual-boy.webp";
import artFamicomDiskSystem from "@/assets/collection/consoles/famicom-disk-system.webp";
import artNintendo64dd from "@/assets/collection/consoles/nintendo-64dd.webp";
import artMasterSystem from "@/assets/collection/consoles/master-system.webp";
import artGameGear from "@/assets/collection/consoles/game-gear.webp";
import artSega32x from "@/assets/collection/consoles/sega-32x.webp";
import artMegaCd from "@/assets/collection/consoles/mega-cd.webp";
import artSg1000 from "@/assets/collection/consoles/sg-1000.webp";
import artDreamcast from "@/assets/collection/consoles/dreamcast.webp";
import artAtari2600 from "@/assets/collection/consoles/atari-2600.webp";
import artAtari5200 from "@/assets/collection/consoles/atari-5200.webp";
import artAtari7800 from "@/assets/collection/consoles/atari-7800.webp";
import artAtariJaguar from "@/assets/collection/consoles/atari-jaguar.webp";
import artAtariLynx from "@/assets/collection/consoles/atari-lynx.webp";
import artXbox from "@/assets/collection/consoles/xbox.webp";
import artXbox360 from "@/assets/collection/consoles/xbox-360.webp";
import artXboxOne from "@/assets/collection/consoles/xbox-one.webp";
import artXboxSeriesX from "@/assets/collection/consoles/xbox-series-x.webp";
import artPcEngine from "@/assets/collection/consoles/pc-engine.webp";
import artPcEngineCd from "@/assets/collection/consoles/pc-engine-cd.webp";
import artSupergrafx from "@/assets/collection/consoles/supergrafx.webp";
import artPcFx from "@/assets/collection/consoles/pc-fx.webp";
import artNeoGeoAes from "@/assets/collection/consoles/neo-geo-aes.webp";
import artNeoGeoMvs from "@/assets/collection/consoles/neo-geo-mvs.webp";
import artNeoGeoCd from "@/assets/collection/consoles/neo-geo-cd.webp";
import artNeoGeoPocket from "@/assets/collection/consoles/neo-geo-pocket.webp";
import artNeoGeoPocketColor from "@/assets/collection/consoles/neo-geo-pocket-color.webp";
import art3do from "@/assets/collection/consoles/3do.webp";
import type { ConsoleKind } from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

// Console art from the owner's reference sets (scripts/derive-collection-art.mjs for the ten
// approved, scripts/prepare-console-art.mjs for V1.3): one image per hardware model, trimmed
// to the object on a transparent background.

const CONSOLES: Record<ConsoleKind, StaticImageData> = {
  snes,
  nes,
  n64,
  gameboy: gameBoy,
  gbc: gameBoyColor,
  gba: gameBoyAdvance,
  megadrive: megaDrive,
  playstation,
  ps2: playstation2,
  saturn,
  ps3: artPlaystation3,
  ps4: artPlaystation4,
  ps5: artPlaystation5,
  psp: artPsp,
  vita: artPsVita,
  ds: artNintendoDs,
  n3ds: artNintendo3ds,
  wii: artWii,
  wiiu: artWiiU,
  switch: artSwitch,
  gamecube: artGamecube,
  virtualboy: artVirtualBoy,
  fds: artFamicomDiskSystem,
  n64dd: artNintendo64dd,
  mastersystem: artMasterSystem,
  gamegear: artGameGear,
  sega32x: artSega32x,
  megacd: artMegaCd,
  sg1000: artSg1000,
  dreamcast: artDreamcast,
  atari2600: artAtari2600,
  atari5200: artAtari5200,
  atari7800: artAtari7800,
  jaguar: artAtariJaguar,
  lynx: artAtariLynx,
  xbox: artXbox,
  xbox360: artXbox360,
  xboxone: artXboxOne,
  xboxseries: artXboxSeriesX,
  pcengine: artPcEngine,
  pcenginecd: artPcEngineCd,
  supergrafx: artSupergrafx,
  pcfx: artPcFx,
  neogeoaes: artNeoGeoAes,
  neogeomvs: artNeoGeoMvs,
  neogeocd: artNeoGeoCd,
  ngp: artNeoGeoPocket,
  ngpc: artNeoGeoPocketColor,
  threedo: art3do,
};

/**
 * Fills the box its className gives it, contained and standing on the box's bottom edge,
 * so portrait handhelds and wide consoles share one scale. Decorative: the system's name
 * is always shown as text beside it.
 */
export function ConsoleArt({
  kind,
  className,
  style,
  sizes = "320px",
  priority = false,
}: {
  kind: ConsoleKind;
  className?: string;
  style?: React.CSSProperties;
  sizes?: string;
  priority?: boolean;
}) {
  return (
    // A span, so it can sit inside text such as a paragraph.
    <span aria-hidden="true" className={cn("relative block", className)} style={style}>
      <Image src={CONSOLES[kind]} alt="" fill sizes={sizes} priority={priority} draggable={false} className="object-contain object-bottom" />
    </span>
  );
}

/** The console image's own shape, width over height. */
export function consoleAspect(kind: ConsoleKind) {
  const { width, height } = CONSOLES[kind];
  return width / height;
}
