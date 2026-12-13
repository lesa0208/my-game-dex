"use client";

import { FileText, Images, Layers, Library } from "lucide-react";
import { Tabs as TabsPrimitive } from "radix-ui";
import { type ReactNode, useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

export type ProtoTab = { id: "overview" | "releases" | "my-copies" | "gallery"; label: string; count?: number | null; content: ReactNode };

const ICONS = { overview: FileText, releases: Layers, "my-copies": Library, gallery: Images } as const;

function subscribe(onChange: () => void) {
  window.addEventListener("hashchange", onChange);
  return () => window.removeEventListener("hashchange", onChange);
}
const readHash = () => window.location.hash.slice(1);
const noHash = () => "";

function showPanel(root: HTMLElement | null, id: string) {
  if (!root) return;
  root.scrollIntoView({ block: "start" });
  root.querySelector<HTMLElement>(`[data-panel="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
}

/**
 * V5.2 prototype tabs: the production GameTabs behaviour unchanged (Radix tabs, the address hash,
 * every panel in the HTML, in-page links into a tab), restyled as the showcase's tab bar: an icon,
 * the label and a quiet count, the active tab lit from below. The sections are the production ones
 * and hide by the same rules (Editions only with editions, Gallery only with items).
 */
export function ProtoTabs({ tabs }: { tabs: ProtoTab[] }) {
  const hash = useSyncExternalStore(subscribe, readHash, noHash);
  const [chosen, setChosen] = useState<string | null>(null);
  const fromHash = tabs.some((t) => t.id === hash) ? hash : null;
  const value = fromHash ?? chosen ?? tabs[0].id;
  const root = useRef<HTMLDivElement>(null);
  const internal = useRef(false);

  const choose = useCallback((id: string) => {
    setChosen(id);
    internal.current = true;
    window.history.replaceState(window.history.state, "", `#${id}`);
    window.dispatchEvent(new HashChangeEvent("hashchange"));
  }, []);

  const [reveal, setReveal] = useState<{ id: string; at: number } | null>(null);
  const ids = tabs.map((t) => t.id).join(" ");
  useEffect(() => {
    const known = new Set(ids.split(" "));
    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const link = (event.target as Element | null)?.closest?.("a[href^='#']");
      const id = link?.getAttribute("href")?.slice(1) ?? "";
      if (!link || !known.has(id) || link.closest("[role=tablist]")) return;
      event.preventDefault();
      setChosen(id);
      if (window.location.hash.slice(1) !== id) {
        internal.current = true;
        window.history.pushState(window.history.state, "", `#${id}`);
        window.dispatchEvent(new HashChangeEvent("hashchange"));
      }
      setReveal({ id, at: Date.now() });
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, [ids]);

  useEffect(() => {
    if (internal.current) {
      internal.current = false;
      return;
    }
    if (fromHash) showPanel(root.current, fromHash);
  }, [fromHash]);

  useEffect(() => {
    if (reveal) showPanel(root.current, reveal.id);
  }, [reveal]);

  return (
    <TabsPrimitive.Root ref={root} value={value} onValueChange={choose} className="gdx-tabs" data-game-tabs="">
      <TabsPrimitive.List aria-label="About this game" className="gdx-tablist">
        {tabs.map((tab) => {
          const Icon = ICONS[tab.id];
          return (
            <TabsPrimitive.Trigger key={tab.id} value={tab.id} data-tab={tab.id} className="gdx-tab">
              <Icon aria-hidden="true" className="gdx-tab-icon" />
              {tab.label}
              {typeof tab.count === "number" ? <span className="gdx-tab-count">{tab.count}</span> : null}
            </TabsPrimitive.Trigger>
          );
        })}
      </TabsPrimitive.List>
      {tabs.map((tab) => (
        <TabsPrimitive.Content key={tab.id} value={tab.id} data-panel={tab.id} forceMount className="gdx-tabpanel">
          {tab.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}
