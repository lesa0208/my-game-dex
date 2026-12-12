"use client";

/**
 * V5.6: brings the game page's Your wishlist section into view from anywhere on the page (the hero's
 * Wishlist when the collector has several wishes, More → Wishlist options): it opens the My Copies tab
 * (the tabs follow the address's hash), scrolls the section in, and moves focus to its heading, or, with
 * `openForm`, opens the add form's disclosure and focuses its summary. Nothing is added or removed.
 */
export function showGameWishlist({ openForm = false }: { openForm?: boolean } = {}) {
  if (window.location.hash !== "#my-copies") window.location.hash = "my-copies";
  // After the tab shows (two frames: the hash change, then its render).
  requestAnimationFrame(() =>
    requestAnimationFrame(() => {
      const heading = document.getElementById("game-wishlist");
      const section = heading?.closest("section");
      if (!heading || !section) return;
      const form = openForm ? section.querySelector<HTMLDetailsElement>("#wishlist-add") : null;
      if (form && !form.open) form.open = true;
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      section.scrollIntoView({ block: "start", behavior: reduced ? "auto" : "smooth" });
      const target = form?.querySelector<HTMLElement>(":scope > summary") ?? heading;
      target.focus({ preventScroll: true });
    }),
  );
}
