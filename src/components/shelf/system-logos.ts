import type { StaticImageData } from "next/image";

import logo3do from "@/assets/collection/logos/3do.svg";
import logoAtari2600 from "@/assets/collection/logos/atari-2600.svg";
import logoAtari5200 from "@/assets/collection/logos/atari-5200.svg";
import logoAtari7800 from "@/assets/collection/logos/atari-7800.svg";
import logoAtariJaguarCd from "@/assets/collection/logos/atari-jaguar-cd.svg";
import logoAtariJaguar from "@/assets/collection/logos/atari-jaguar.svg";
import logoAtariLynx from "@/assets/collection/logos/atari-lynx.svg";
import logoCdI from "@/assets/collection/logos/cd-i.svg";
import logoChannelF from "@/assets/collection/logos/channel-f.svg";
import logoColecovision from "@/assets/collection/logos/colecovision.svg";
import logoDreamcast from "@/assets/collection/logos/dreamcast.svg";
import logoFamicomDiskSystem from "@/assets/collection/logos/famicom-disk-system.svg";
import logoGameBoyAdvance from "@/assets/collection/logos/game-boy-advance.svg";
import logoGameBoyColor from "@/assets/collection/logos/game-boy-color.svg";
import logoGameBoy from "@/assets/collection/logos/game-boy.svg";
import logoGameGear from "@/assets/collection/logos/game-gear.svg";
import logoGamecube from "@/assets/collection/logos/gamecube.svg";
import logoIntellivision from "@/assets/collection/logos/intellivision.svg";
import logoMasterSystem from "@/assets/collection/logos/master-system.svg";
import logoMegaCd from "@/assets/collection/logos/mega-cd.webp";
import logoMegaDrive from "@/assets/collection/logos/mega-drive.svg";
import logoNeoGeoAes from "@/assets/collection/logos/neo-geo-aes.svg";
import logoNeoGeoCd from "@/assets/collection/logos/neo-geo-cd.svg";
import logoNeoGeoMvs from "@/assets/collection/logos/neo-geo-mvs.webp";
import logoNeoGeoPocketColor from "@/assets/collection/logos/neo-geo-pocket-color.svg";
import logoNeoGeoPocket from "@/assets/collection/logos/neo-geo-pocket.svg";
import logoNes from "@/assets/collection/logos/nes.svg";
import logoNintendo3ds from "@/assets/collection/logos/nintendo-3ds.svg";
import logoNintendo64 from "@/assets/collection/logos/nintendo-64.svg";
import logoNintendo64dd from "@/assets/collection/logos/nintendo-64dd.svg";
import logoNintendoDs from "@/assets/collection/logos/nintendo-ds.svg";
import logoNintendoSwitch2 from "@/assets/collection/logos/nintendo-switch-2.svg";
import logoNintendoSwitch from "@/assets/collection/logos/nintendo-switch.svg";
import logoPcEngine from "@/assets/collection/logos/pc-engine.svg";
import logoPcFx from "@/assets/collection/logos/pc-fx.svg";
import logoPlaystation2 from "@/assets/collection/logos/playstation-2.svg";
import logoPlaystation3 from "@/assets/collection/logos/playstation-3.svg";
import logoPlaystation4 from "@/assets/collection/logos/playstation-4.svg";
import logoPlaystation5 from "@/assets/collection/logos/playstation-5.svg";
import logoPlaystationPortable from "@/assets/collection/logos/playstation-portable.svg";
import logoPlaystationVita from "@/assets/collection/logos/playstation-vita.svg";
import logoPlaystation from "@/assets/collection/logos/playstation.svg";
import logoSega32x from "@/assets/collection/logos/sega-32x.svg";
import logoSegaSaturn from "@/assets/collection/logos/sega-saturn.webp";
import logoSg1000 from "@/assets/collection/logos/sg-1000.svg";
import logoSnes from "@/assets/collection/logos/snes.svg";
import logoSupergrafx from "@/assets/collection/logos/supergrafx.svg";
import logoVectrex from "@/assets/collection/logos/vectrex.svg";
import logoVirtualBoy from "@/assets/collection/logos/virtual-boy.svg";
import logoWiiU from "@/assets/collection/logos/wii-u.svg";
import logoWii from "@/assets/collection/logos/wii.svg";
import logoWonderswanColor from "@/assets/collection/logos/wonderswan-color.svg";
import logoWonderswan from "@/assets/collection/logos/wonderswan.svg";
import logoXbox360 from "@/assets/collection/logos/xbox-360.svg";
import logoXboxOne from "@/assets/collection/logos/xbox-one.svg";
import logoXboxSeries from "@/assets/collection/logos/xbox-series.svg";
import logoXbox from "@/assets/collection/logos/xbox.svg";

/**
 * V1.4: each system's real logo (scripts/prepare-system-logos.mjs; sources and licenses in
 * docs/architecture/system-logos-sources.md), by platform slug. `words` is what the logo reads,
 * its alt text, so a card's accessible name starts with what is shown (WCAG 2.5.3).
 */
export const SYSTEM_LOGOS: Record<string, { src: StaticImageData; words: string }> = {
  "3do": { src: logo3do, words: "3DO" },
  "atari-2600": { src: logoAtari2600, words: "2600 Video Computer System" },
  "atari-5200": { src: logoAtari5200, words: "Atari 5200" },
  "atari-7800": { src: logoAtari7800, words: "Atari 7800" },
  "atari-jaguar-cd": { src: logoAtariJaguarCd, words: "Jaguar 64-bit CD" },
  "atari-jaguar": { src: logoAtariJaguar, words: "Jaguar 64-bit" },
  "atari-lynx": { src: logoAtariLynx, words: "Lynx" },
  "cd-i": { src: logoCdI, words: "CD-i" },
  "channel-f": { src: logoChannelF, words: "Channel F" },
  colecovision: { src: logoColecovision, words: "ColecoVision" },
  dreamcast: { src: logoDreamcast, words: "Dreamcast" },
  "famicom-disk-system": { src: logoFamicomDiskSystem, words: "Family Computer Disk System" },
  "game-boy-advance": { src: logoGameBoyAdvance, words: "Game Boy Advance" },
  "game-boy-color": { src: logoGameBoyColor, words: "Game Boy Color" },
  "game-boy": { src: logoGameBoy, words: "Game Boy" },
  "game-gear": { src: logoGameGear, words: "Game Gear" },
  gamecube: { src: logoGamecube, words: "Nintendo GameCube" },
  intellivision: { src: logoIntellivision, words: "Intellivision" },
  "master-system": { src: logoMasterSystem, words: "Master System" },
  "mega-cd": { src: logoMegaCd, words: "Mega-CD" },
  "mega-drive": { src: logoMegaDrive, words: "Mega Drive" },
  "neo-geo-aes": { src: logoNeoGeoAes, words: "Neo Geo" },
  "neo-geo-cd": { src: logoNeoGeoCd, words: "Neo Geo CD" },
  "neo-geo-mvs": { src: logoNeoGeoMvs, words: "MVS Multi Video System" },
  "neo-geo-pocket-color": { src: logoNeoGeoPocketColor, words: "Neo Geo Pocket Color" },
  "neo-geo-pocket": { src: logoNeoGeoPocket, words: "Neo Geo Pocket" },
  nes: { src: logoNes, words: "Nintendo Entertainment System" },
  "nintendo-3ds": { src: logoNintendo3ds, words: "Nintendo 3DS" },
  "nintendo-64": { src: logoNintendo64, words: "Nintendo 64" },
  "nintendo-64dd": { src: logoNintendo64dd, words: "64DD" },
  "nintendo-ds": { src: logoNintendoDs, words: "Nintendo DS" },
  "nintendo-switch-2": { src: logoNintendoSwitch2, words: "Nintendo Switch 2" },
  "nintendo-switch": { src: logoNintendoSwitch, words: "Nintendo Switch" },
  "pc-engine": { src: logoPcEngine, words: "PC Engine" },
  "pc-fx": { src: logoPcFx, words: "PC-FX" },
  "playstation-2": { src: logoPlaystation2, words: "PS2 PlayStation 2" },
  "playstation-3": { src: logoPlaystation3, words: "PlayStation 3" },
  "playstation-4": { src: logoPlaystation4, words: "PS4" },
  "playstation-5": { src: logoPlaystation5, words: "PS5" },
  "playstation-portable": { src: logoPlaystationPortable, words: "PSP PlayStation Portable" },
  "playstation-vita": { src: logoPlaystationVita, words: "PS Vita PlayStation Vita" },
  playstation: { src: logoPlaystation, words: "PlayStation" },
  "sega-32x": { src: logoSega32x, words: "32X" },
  "sega-saturn": { src: logoSegaSaturn, words: "Sega Saturn" },
  "sg-1000": { src: logoSg1000, words: "SG-1000" },
  snes: { src: logoSnes, words: "Super Nintendo Entertainment System" },
  supergrafx: { src: logoSupergrafx, words: "SuperGrafx" },
  vectrex: { src: logoVectrex, words: "Vectrex" },
  "virtual-boy": { src: logoVirtualBoy, words: "Virtual Boy" },
  "wii-u": { src: logoWiiU, words: "Wii U" },
  wii: { src: logoWii, words: "Wii" },
  "wonderswan-color": { src: logoWonderswanColor, words: "WonderSwan Color" },
  wonderswan: { src: logoWonderswan, words: "WonderSwan" },
  "xbox-360": { src: logoXbox360, words: "Xbox 360" },
  "xbox-one": { src: logoXboxOne, words: "Xbox One" },
  "xbox-series": { src: logoXboxSeries, words: "Xbox Series X" },
  xbox: { src: logoXbox, words: "Xbox" },
};
