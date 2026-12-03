import type { ConsoleKind } from "@/features/shelf/browse";

/*
 * V1.2: the system names on the glossy cards. The project has no authorized logo assets, so
 * every mark here is a TEMPORARY styled-text approximation in the app's own typeface, not an
 * official logo; an approved asset replaces one component (an image in the same box) and
 * nothing else on the card changes. Each is real text, so a card's accessible name starts
 * with what is shown (WCAG 2.5.3, label in name). Styles: globals.css, "V1.2 wordmarks".
 * `words` is what each mark reads as.
 */

type Wordmark = { words: string; Mark: () => React.ReactNode };

/** V1.3: the newer systems have no styled mark yet and use GenericWordmark. */
export const WORDMARKS: Partial<Record<ConsoleKind, Wordmark>> = {
  snes: {
    words: "Super Nintendo Entertainment System",
    Mark: function SnesWordmark() {
      return (
        <span className="wm wm-snes">
          <span className="wm-1">Super </span>
          <span className="wm-2">Nintendo</span>
          <span className="wm-3"> Entertainment System</span>
        </span>
      );
    },
  },
  nes: {
    words: "Nintendo NES",
    Mark: function NesWordmark() {
      return (
        <span className="wm wm-nes">
          <span className="wm-1">Nintendo</span> <span className="wm-2">NES</span>
        </span>
      );
    },
  },
  n64: {
    words: "Nintendo64",
    Mark: function N64Wordmark() {
      return (
        <span className="wm wm-n64">
          <span className="wm-1">Nintendo</span>
          <span className="wm-2">64</span>
        </span>
      );
    },
  },
  gameboy: {
    words: "Game Boy",
    Mark: function GameBoyWordmark() {
      return (
        <span className="wm wm-gameboy">
          <span className="wm-1">Game Boy</span>
        </span>
      );
    },
  },
  gbc: {
    words: "Game Boy Color",
    Mark: function GameBoyColorWordmark() {
      return (
        <span className="wm wm-gbc">
          <span className="wm-1">Game Boy </span>
          <span className="wm-2">
            <span className="wm-c1">C</span>
            <span className="wm-c2">o</span>
            <span className="wm-c3">l</span>
            <span className="wm-c4">o</span>
            <span className="wm-c5">r</span>
          </span>
        </span>
      );
    },
  },
  gba: {
    words: "Game Boy Advance",
    Mark: function GameBoyAdvanceWordmark() {
      return (
        <span className="wm wm-gba">
          <span className="wm-1">Game Boy </span>
          <span className="wm-2">Advance</span>
        </span>
      );
    },
  },
  megadrive: {
    words: "Sega Mega Drive",
    Mark: function MegaDriveWordmark() {
      return (
        <span className="wm wm-megadrive">
          <span className="wm-1">Sega </span>
          <span className="wm-2">Mega Drive</span>
        </span>
      );
    },
  },
  playstation: {
    words: "PlayStation",
    Mark: function PlayStationWordmark() {
      return (
        <span className="wm wm-playstation">
          <span className="wm-1">PlayStation</span>
        </span>
      );
    },
  },
  ps2: {
    words: "PlayStation 2 PS2",
    Mark: function PlayStation2Wordmark() {
      return (
        <span className="wm wm-ps2">
          <span className="wm-1">PlayStation 2 </span>
          <span className="wm-2">PS2</span>
        </span>
      );
    },
  },
  saturn: {
    words: "Sega Saturn",
    Mark: function SaturnWordmark() {
      return (
        <span className="wm wm-saturn">
          <span className="wm-1">Sega </span>
          <span className="wm-2">Saturn</span>
        </span>
      );
    },
  },
};

/** A system without its own mark: the maker over the short name, in the tile accent. */
export function GenericWordmark({ maker, shortName, accentLight }: { maker: string | null; shortName: string; accentLight: string }) {
  return (
    <span className="wm wm-generic">
      {maker ? <span className="wm-1">{maker} </span> : null}
      <span className="wm-2" style={{ backgroundImage: `linear-gradient(180deg, #ffffff 10%, ${accentLight})` }}>
        {shortName}
      </span>
    </span>
  );
}
