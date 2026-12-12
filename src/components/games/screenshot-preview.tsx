"use client";

import { ArrowRight } from "lucide-react";
import { type MouseEvent, useState } from "react";

import type { GalleryItem } from "@/features/media/gallery";

/**
 * V5.6b: after the Gallery tab is shown (GameTabs handles the "#gallery" link and focuses its panel),
 * move focus to the Gallery's own frame of the screenshot chosen here, so a keyboard or screen-reader
 * user lands on that image, one Enter away from the viewer.
 */
function focusGalleryFrame(index: number) {
  let frames = 0;
  const step = () => {
    const panel = document.querySelector<HTMLElement>('[data-panel="gallery"][data-state="active"]');
    if (!panel) {
      if (++frames < 30) requestAnimationFrame(step);
      return;
    }
    requestAnimationFrame(() => {
      const frame = panel.querySelector<HTMLElement>(`[data-gallery-index="${index}"] button`);
      if (!frame) return;
      frame.focus({ preventScroll: true });
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      frame.scrollIntoView({ block: "nearest", behavior: reduce ? "auto" : "smooth" });
    });
  };
  requestAnimationFrame(step);
}

/**
 * V5.6b (the V5.2 A2 Overview): a few of the game's screenshots, the Gallery's own items, in frames of
 * the Gallery's shape: each image whole on a dark matte (object-contain), never cropped or stretched.
 * Each frame and "See all" lead to the Gallery tab; nothing here opens, loads or credits anything the
 * Gallery doesn't. IGDB's screenshots are the game's, never a platform release's or an edition's.
 */
export function ScreenshotPreview({ items, offset, total, igdbUrl }: { items: GalleryItem[]; offset: number; total: number; igdbUrl: string | null }) {
  const [failed, setFailed] = useState<Set<string>>(() => new Set());
  const preview = items.slice(0, 4);
  const open = (index: number) => (event: MouseEvent<HTMLAnchorElement>) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    focusGalleryFrame(index);
  };
  return (
    <section aria-labelledby="game-screenshots" className="gov-card" data-screenshot-preview={items.length}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="game-screenshots" className="gov-title">
          Screenshots
        </h2>
        <a href="#gallery" className="gov-link" data-see-gallery="">
          {total === 1 ? "See it in the Gallery" : `See all ${total} in the Gallery`}
          <ArrowRight aria-hidden="true" className="size-3.5" />
        </a>
      </div>
      <ul className="gov-shots" aria-label={`${preview.length === items.length ? "Screenshots" : `${preview.length} of ${items.length} screenshots`}`}>
        {preview.map((item, i) => (
          <li key={item.id}>
            <a href="#gallery" onClick={open(offset + i)} className="gov-shot" aria-label={`${item.label}: open it in the Gallery`} data-preview-shot={offset + i}>
              {failed.has(item.id) ? (
                <span className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">Not available</span>
              ) : (
                // The Gallery's own address for it (the authorization-checked route), whole, never cropped.
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={item.src}
                  alt=""
                  width={item.width ?? undefined}
                  height={item.height ?? undefined}
                  loading="lazy"
                  decoding="async"
                  onError={() => setFailed((prev) => new Set(prev).add(item.id))}
                />
              )}
            </a>
          </li>
        ))}
      </ul>
      <p className="gov-source">
        Game screenshots from{" "}
        <a href={igdbUrl ?? "https://www.igdb.com"} className="underline underline-offset-2 hover:text-foreground" rel="noopener noreferrer" target="_blank">
          IGDB.com
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
        , not tied to a platform or release.
      </p>
    </section>
  );
}
