/*
 * The text wordmark for a system without a logo (system-logos.ts has the real logos, V1.4):
 * the maker over the short name, in the tile accent, in the app's own typeface. It is real
 * text, so a card's accessible name starts with what is shown (WCAG 2.5.3). Styles:
 * globals.css, "Wordmarks".
 */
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
