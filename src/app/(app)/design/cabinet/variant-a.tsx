"use client";

import { Type } from "lucide-react";
import { useState } from "react";

import { CabinetView } from "@/components/shelf/game-cabinet";
import type { MediaKind, ShelfItem } from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

/**
 * V2.3c prototype, Variant A with the proposed "Show titles" switch: a viewer's own choice to keep
 * every game's compact title showing. On a touch screen, where nothing hovers, it is how titles
 * are seen at a glance; a tap still opens the game at once, and the game's page has everything.
 * After approval it would sit with the collection's Shelf and List switch.
 */
export function VariantACabinet({
  items,
  frame,
  systemLabel,
  owned,
  titlesFirst = false,
}: {
  items: readonly ShelfItem[];
  frame: MediaKind | null;
  systemLabel: string;
  owned?: ReadonlySet<string>;
  titlesFirst?: boolean;
}) {
  const [titles, setTitles] = useState(titlesFirst);
  return (
    <div>
      <div className="mb-2 flex justify-end">
        <button
          type="button"
          aria-pressed={titles}
          data-titles-switch=""
          onClick={() => setTitles((on) => !on)}
          className={cn(
            "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring",
            titles ? "border-primary/50 bg-primary/15 text-foreground" : "border-white/10 text-muted-foreground hover:text-foreground",
          )}
        >
          <Type aria-hidden="true" className="size-3.5" />
          Show titles
        </button>
      </div>
      <CabinetView items={items} frame={frame} systemLabel={systemLabel} owned={owned} presentation="physical" titles={titles} />
    </div>
  );
}
