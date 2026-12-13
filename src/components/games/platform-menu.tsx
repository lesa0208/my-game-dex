"use client";

import { Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";

export type MenuPlatform = { slug: string; name: string; href: string; editions: number; current: boolean };

const GAP = 6;
const EDGE = 8;

/**
 * V5.3: every platform of the game behind one button, as a disclosure: the button says whether
 * the list is open (aria-expanded) and which list it opens (aria-controls); the list is plain
 * links, in the page's order after the button, so Tab moves through them and a screen reader
 * reads them as links. Nothing else on the page is hidden from assistive technology while it is
 * open (the V5.1 and V5.2b axe findings were the modal menu's). Built on the native popover: it
 * stands above the hero (whose wall clips its overflow), Escape and a click elsewhere close it,
 * and focus returns to the button when it closes from inside. The list always holds every
 * platform, those shown as chips too, so nothing depends on the screen's width.
 */
export function PlatformMenu({ platforms, title }: { platforms: MenuPlatform[]; title: string }) {
  const id = useId();
  const listId = `${id}platforms`;
  const headingId = `${id}heading`;
  const button = useRef<HTMLButtonElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);

  // Under the button, inside the window; above it where there is no room below.
  const place = useCallback(() => {
    const anchor = button.current?.getBoundingClientRect();
    const pop = list.current;
    if (!anchor || !pop) return;
    const width = Math.min(288, window.innerWidth - EDGE * 2);
    const left = Math.max(EDGE, Math.min(anchor.left, window.innerWidth - width - EDGE));
    const height = pop.offsetHeight;
    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - height;
    const top = below + height > window.innerHeight - EDGE && above >= EDGE ? above : below;
    pop.style.width = `${width}px`;
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
  }, []);

  useEffect(() => {
    const pop = list.current;
    if (!pop) return;
    const onBeforeToggle = (event: Event) => {
      if ((event as ToggleEvent).newState === "open") place();
    };
    const onToggle = (event: Event) => {
      const isOpen = (event as ToggleEvent).newState === "open";
      setOpen(isOpen);
      // Closed from inside (Escape on a link): back to the button, not to the page's start.
      if (!isOpen && (document.activeElement === document.body || pop.contains(document.activeElement))) button.current?.focus();
    };
    pop.addEventListener("beforetoggle", onBeforeToggle);
    pop.addEventListener("toggle", onToggle);
    return () => {
      pop.removeEventListener("beforetoggle", onBeforeToggle);
      pop.removeEventListener("toggle", onToggle);
    };
  }, [place]);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, { passive: true, capture: true });
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, { capture: true });
    };
  }, [open, place]);

  const close = () => {
    if (list.current?.matches(":popover-open")) list.current.hidePopover();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        className="gs-platform-more"
        popoverTarget={listId}
        aria-expanded={open}
        aria-controls={listId}
        aria-label={`All ${platforms.length} platforms for ${title}`}
        data-platform-menu=""
      >
        <span aria-hidden="true">All {platforms.length}</span>
        <ChevronDown aria-hidden="true" className="gs-platform-more-icon" />
      </button>
      <div ref={list} id={listId} popover="auto" className="gs-platform-pop" data-platform-list="">
        <p id={headingId} className="gs-platform-pop-title">
          Platforms
        </p>
        <ul aria-labelledby={headingId} className="gs-platform-pop-list">
          {platforms.map((p) => (
            <li key={p.slug}>
              <Link href={p.href} scroll={false} aria-current={p.current ? "true" : undefined} className="gs-platform-pop-item" onClick={close}>
                <span className="gs-platform-pop-name">{p.name}</span>
                {p.editions ? (
                  <span className="gs-platform-pop-meta">
                    <span className="sr-only">, </span>
                    {p.editions} {p.editions === 1 ? "edition" : "editions"}
                  </span>
                ) : null}
                {p.current ? <Check aria-hidden="true" className="gs-platform-pop-check" /> : null}
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
