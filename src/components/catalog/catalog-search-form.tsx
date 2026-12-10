"use client";

import Form from "next/form";
import { useRef } from "react";

import { SearchAutocomplete } from "@/components/catalog/search-autocomplete";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import type { CatalogPlatform } from "@/features/catalog/types";
import { cn } from "@/lib/utils";

const selectClassName =
  "select-chevron h-12 w-full min-w-0 appearance-none rounded-xl border border-input bg-card pr-9 pl-3.5 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring md:w-64 md:text-sm dark:bg-input/30";

/**
 * V4.3c: Explore's compact layout. Every control is 44 px tall (a full touch target). From
 * 768 px the field, the platform list and Search share one row. Narrower, the field has its
 * own row, and the list and Search share the next.
 */
const compactClassNames = {
  form: "flex flex-wrap gap-2 md:flex-nowrap",
  field: "min-w-0 basis-full md:basis-auto md:flex-1",
  input: "h-11",
  select: "h-11 w-auto min-w-0 flex-1 md:w-56 md:flex-none lg:w-64",
  button: "h-11 shrink-0 rounded-xl px-5",
};

/**
 * Explore's search (M17a): suggestions while typing, and a platform list of the systems
 * that have games, with their counts, which applies as soon as one is chosen. Search
 * runs the full results page. Submits to /explore, so it works without JavaScript too
 * (the platform then applies with Search).
 */
export function CatalogSearchForm({
  query,
  platform,
  platforms,
  large = false,
  compact = false,
}: {
  query: string;
  platform: string | null;
  platforms: CatalogPlatform[];
  large?: boolean;
  compact?: boolean;
}) {
  const form = useRef<HTMLFormElement>(null);
  // Systems with games to browse; one chosen by its address stays listed even without.
  const listed = platforms.filter((p) => p.gameCount > 0 || p.slug === platform).sort((a, b) => a.name.localeCompare(b.name, "en"));
  return (
    <Form
      ref={form}
      action="/explore"
      role="search"
      aria-label="Catalog"
      className={cn(compact ? compactClassNames.form : "flex flex-col gap-2 md:flex-row", !compact && large && "md:gap-3")}
      data-explore-search=""
    >
      <SearchAutocomplete
        className={compact ? compactClassNames.field : "min-w-0 flex-1"}
        label="Search by title, other title, product code or barcode"
        placeholder="Search games by title, product code or barcode"
        defaultValue={query}
        large
        inputClassName={cn("rounded-xl bg-card dark:bg-card", compact && compactClassNames.input)}
        // UX-7: the header search is gone; its "Add … as a Private Game" (M19) is offered here.
        offerPrivateGame
      />
      <label className="sr-only" htmlFor="catalog-platform">
        Platform
      </label>
      <select
        id="catalog-platform"
        name="platform"
        defaultValue={platform ?? ""}
        key={platform ?? ""}
        className={cn(selectClassName, compact && compactClassNames.select)}
        onChange={() => form.current?.requestSubmit()}
      >
        <option value="">All systems</option>
        {listed.map((p) => (
          <option key={p.slug} value={p.slug}>
            {p.name} ({p.gameCount.toLocaleString("en")})
          </option>
        ))}
      </select>
      <Button type="submit" size="lg" className={compact ? compactClassNames.button : "h-12 rounded-xl px-6"}>
        Search
      </Button>
    </Form>
  );
}

export function CatalogSearchFormSkeleton({ compact = false }: { compact?: boolean }) {
  if (compact) {
    return (
      <div className={compactClassNames.form} aria-hidden="true">
        <Skeleton className={cn("rounded-xl", compactClassNames.field, compactClassNames.input)} />
        <Skeleton className={cn("rounded-xl", compactClassNames.select)} />
        <Skeleton className="h-11 w-24 shrink-0 rounded-xl" />
      </div>
    );
  }
  return (
    <div className="flex flex-col gap-2 md:flex-row" aria-hidden="true">
      <Skeleton className="h-12 flex-1 rounded-xl" />
      <Skeleton className="h-12 rounded-xl md:w-64" />
      <Skeleton className="h-12 rounded-xl md:w-24" />
    </div>
  );
}
