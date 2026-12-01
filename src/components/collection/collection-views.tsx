import { House, LayoutGrid, List } from "lucide-react";
import Link from "next/link";

import { cn } from "@/lib/utils";

const VIEWS = [
  { value: "overview", label: "Overview", href: "/home", icon: House },
  { value: "systems", label: "Systems", href: "/collection/systems", icon: LayoutGrid },
  { value: "games", label: "All Games", href: "/collection", icon: List },
] as const;

export type CollectionView = (typeof VIEWS)[number]["value"];

/**
 * UX-4: the three ways into the signed-in collector's own collection, in the Shelf/List
 * toggle's style: the overview (Home), the collection by system, and every copy as a list.
 * Plain links, so each view keeps its own URL and deep links stay as they were.
 */
export function CollectionViews({ current, className }: { current: CollectionView; className?: string }) {
  return (
    <nav aria-label="Collection views" className={cn("w-fit max-w-full", className)} data-collection-views="">
      <ul className="flex rounded-lg border border-input bg-input/20 p-1">
        {VIEWS.map(({ value, label, href, icon: Icon }) => (
          <li key={value}>
            <Link
              href={href}
              aria-current={current === value ? "page" : undefined}
              className={cn(
                "flex h-9 items-center gap-1.5 rounded-md px-3 text-sm font-medium whitespace-nowrap transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring",
                current === value ? "bg-primary-solid text-primary-solid-foreground shadow-[0_0_16px_-4px_rgb(139_92_246/0.8)]" : "text-muted-foreground hover:text-foreground",
              )}
            >
              <Icon aria-hidden="true" className="size-4 max-[379px]:hidden" />
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
