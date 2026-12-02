/**
 * V1.1 prototype: a TEMPORARY styled-text stand-in for the Super Nintendo Entertainment System
 * wordmark. The project has no authorized logo asset yet; an approved one replaces this
 * component (an image in the same box) and nothing else on the card changes. It is real
 * text, so the card's accessible name starts with what is shown (WCAG 2.5.3, label in name).
 * Sized in the card's container units, so it keeps its proportion at every width.
 */
export function SnesWordmark() {
  return (
    <span className="glossy-wordmark">
      <span className="glossy-wordmark-top">Super </span>
      <span className="glossy-wordmark-main">Nintendo</span>
      <span className="glossy-wordmark-sub"> Entertainment System</span>
    </span>
  );
}
