"use client";

import { ArrowDownUp, LayoutGrid, List, Lock, Search, SearchX, SlidersHorizontal, Star, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  activeFilterCount,
  browseShelf,
  DEFAULT_FILTERS,
  filterOptions,
  type MediaKind,
  type ShelfFilters,
  type ShelfItem,
  type ShelfSort,
  SORT_LABELS,
} from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

import { APPROVED_CABINET, CabinetView } from "./game-cabinet";
import { GameMedia } from "./game-media";
import { isDiscCase, shelfShape } from "./media-shells";
import { ShelfBoard, ShelfFillers, ShelfLight } from "./shelf-parts";
import { ShelfCaption } from "./shelf-caption";

type View = "shelf" | "list";

const SHELF_COLUMNS = { base: 3, sm: 4, md: 5, lg: 6, xl: 8 } as const;

/**
 * UX-5: how many items a shelf shows at first, and how many more each "Show more" adds, in
 * both views; search, sort and filters always cover the whole shelf. A multiple of 3, 4, 6
 * and 8 columns, so those shelves end on a full row.
 */
export const SHELF_PAGE = 48;

const dateFormat = new Intl.DateTimeFormat("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" });

function formatDate(iso: string) {
  return dateFormat.format(new Date(`${iso}T00:00:00Z`));
}

const control =
  "h-10 rounded-lg border border-input bg-input/30 px-3 text-sm outline-none transition-colors hover:bg-input/50 focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";

const NOT_RECORDED = "Not recorded";

/**
 * A system's shelf with search, sort, filters and a Shelf/List toggle, all in the
 * browser over the items it's given: the preview's sample games or the collector's own
 * copies. `noun` names what the items are ("games", "copies"); `sorts` are the orders
 * offered; `favorites` shows the favourites filter and stars, for data that has them.
 * `frame` is the shell the shelf is framed for, so mixed shells share a baseline.
 *
 * V2.3g: the Shelf view is the physical game cabinet (game-cabinet.tsx) in its approved
 * presentation: each copy's shell and its title, nothing else. Favourites are not drawn on it
 * (the cabinet's star means ownership); the favourites filter and the List view are unchanged.
 */
export function ShelfBrowser({
  items,
  systemLabel,
  frame,
  sorts,
  favorites,
  noun,
}: {
  items: readonly ShelfItem[];
  systemLabel: string;
  frame: MediaKind | null;
  sorts: readonly ShelfSort[];
  favorites: boolean;
  noun: { one: string; many: string };
}) {
  const [view, setView] = useState<View>("shelf");
  const [sort, setSort] = useState<ShelfSort>(sorts[0] ?? "title");
  const [filters, setFilters] = useState<ShelfFilters>(DEFAULT_FILTERS);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [limit, setLimit] = useState(SHELF_PAGE);
  // After "Show more", focus moves to the first newly shown item (keyboard and screen readers).
  const revealFrom = useRef<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const ids = useId();

  const options = useMemo(() => filterOptions(items), [items]);
  const shown = useMemo(() => browseShelf(items, sort, filters), [items, sort, filters]);
  const active = activeFilterCount(filters);
  // A new search, sort or filter starts again from the first page.
  const update = (patch: Partial<ShelfFilters>) => {
    setFilters((current) => ({ ...current, ...patch }));
    setLimit(SHELF_PAGE);
  };
  const visible = useMemo(() => shown.slice(0, limit), [shown, limit]);
  const remaining = shown.length - visible.length;
  useEffect(() => {
    if (revealFrom.current === null) return;
    listRef.current?.querySelectorAll<HTMLAnchorElement>("[data-shelf-item]")[revealFrom.current]?.focus();
    revealFrom.current = null;
  }, [visible]);
  const count = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? noun.one : noun.many}`;

  return (
    <section aria-labelledby={`${ids}-heading`}>
      <h2 id={`${ids}-heading`} className="sr-only">
        {noun.many[0].toUpperCase() + noun.many.slice(1)} on the {systemLabel} shelf
      </h2>

      {/* Toolbar: search, sort, filters, and the view toggle. */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <label className="relative min-w-0 flex-1 basis-56 sm:flex-none">
            <span className="sr-only">Search this shelf</span>
            <Search aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={filters.query}
              onChange={(event) => update({ query: event.target.value })}
              placeholder="Search this shelf…"
              className={cn(control, "w-full pl-9 sm:w-60")}
            />
          </label>
          <label className="relative">
            <span className="sr-only">Sort</span>
            <ArrowDownUp aria-hidden="true" className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
            <select
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as ShelfSort);
                setLimit(SHELF_PAGE);
              }} className={cn(control, "select-chevron appearance-none pr-9 pl-9")}>
              {sorts.map((value) => (
                <option key={value} value={value}>
                  Sort: {SORT_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <Button
            type="button"
            variant="outline"
            size="control"
            aria-expanded={filtersOpen}
            aria-controls={`${ids}-filters`}
            onClick={() => setFiltersOpen((open) => !open)}
          >
            <SlidersHorizontal aria-hidden="true" />
            Filters
            {active > 0 ? <span className="ml-0.5 rounded-full bg-primary-solid px-1.5 text-xs leading-5 text-primary-solid-foreground tabular-nums">{active}</span> : null}
          </Button>
        </div>

        <div className="flex items-center justify-between gap-3 lg:justify-end">
          <p role="status" className="text-sm text-muted-foreground tabular-nums">
            {visible.length === items.length
              ? count(items.length)
              : shown.length === items.length
                ? `Showing ${visible.length.toLocaleString("en")} of ${count(items.length)}`
                : `Showing ${visible.length.toLocaleString("en")} of ${shown.length.toLocaleString("en")} matching, ${count(items.length)} in all`}
          </p>
          <div role="group" aria-label="View" className="flex rounded-lg border border-input bg-input/20 p-1">
            {(
              [
                { value: "shelf", label: "Shelf", icon: LayoutGrid },
                { value: "list", label: "List", icon: List },
              ] as const
            ).map(({ value, label, icon: Icon }) => (
              <button
                key={value}
                type="button"
                aria-pressed={view === value}
                onClick={() => setView(value)}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-md px-3 text-sm font-medium transition-colors outline-none focus-visible:ring-3 focus-visible:ring-ring",
                  view === value ? "bg-primary-solid text-primary-solid-foreground shadow-[0_0_16px_-4px_rgb(139_92_246/0.8)]" : "text-muted-foreground hover:text-foreground",
                )}
              >
                <Icon aria-hidden="true" className="size-4" />
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtersOpen ? (
        <div id={`${ids}-filters`} className="mt-3 flex flex-wrap items-end gap-x-6 gap-y-4 rounded-xl border bg-card/60 p-4">
          <fieldset>
            <legend className="mb-1.5 text-xs font-medium text-muted-foreground">Completeness</legend>
            <div className="flex flex-wrap gap-1.5">
              {[{ value: "all", label: "All" }, ...options.completeness].map((option) => (
                <label
                  key={option.value}
                  className="cursor-pointer rounded-lg border border-input px-3 py-1.5 text-sm transition-colors has-checked:border-primary has-checked:bg-primary/15 has-checked:text-foreground has-focus-visible:ring-3 has-focus-visible:ring-ring hover:bg-input/40"
                >
                  <input
                    type="radio"
                    name={`${ids}-completeness`}
                    value={option.value}
                    checked={filters.completeness === option.value}
                    onChange={() => update({ completeness: option.value })}
                    className="sr-only"
                  />
                  {option.label}
                </label>
              ))}
            </div>
          </fieldset>
          <label className="flex flex-col gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">Region</span>
            <select value={filters.region} onChange={(event) => update({ region: event.target.value })} className={cn(control, "select-chevron appearance-none pr-9")}>
              <option value="all">All regions</option>
              {options.regions.map((region) => (
                <option key={region.value} value={region.value}>
                  {region.label}
                </option>
              ))}
            </select>
          </label>
          {favorites ? (
            <label className="flex h-10 cursor-pointer items-center gap-2 text-sm">
              <input type="checkbox" checked={filters.favoritesOnly} onChange={(event) => update({ favoritesOnly: event.target.checked })} className="size-4 accent-primary" />
              Favorites only
            </label>
          ) : null}
          {active > 0 ? (
            <Button type="button" variant="ghost" size="control" onClick={() => update(DEFAULT_FILTERS)}>
              <X aria-hidden="true" />
              Clear filters
            </Button>
          ) : null}
        </div>
      ) : null}

      <div className="mt-5" ref={listRef}>
        {shown.length === 0 ? (
          <div className="flex flex-col items-center rounded-xl border border-dashed px-6 py-14 text-center">
            <span className="flex size-12 items-center justify-center rounded-lg bg-secondary">
              <SearchX aria-hidden="true" className="size-6 text-muted-foreground" />
            </span>
            <h3 className="mt-4 font-medium">No {noun.many} match</h3>
            <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">Nothing on this shelf matches your search and filters.</p>
            <Button type="button" variant="secondary" size="lg" className="mt-5" onClick={() => update(DEFAULT_FILTERS)}>
              Clear search and filters
            </Button>
          </div>
        ) : view === "shelf" ? (
          <CabinetView items={visible} frame={frame} systemLabel={systemLabel} {...APPROVED_CABINET} />
        ) : (
          <ListView items={visible} frame={frame} systemLabel={systemLabel} favorites={favorites} />
        )}
        {remaining > 0 ? (
          <div className="mt-4 flex justify-center">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              onClick={() => {
                revealFrom.current = visible.length;
                setLimit((current) => current + SHELF_PAGE);
              }}
              data-shelf-more=""
            >
              Show {Math.min(remaining, SHELF_PAGE).toLocaleString("en")} more {Math.min(remaining, SHELF_PAGE) === 1 ? noun.one : noun.many}
            </Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}

type ViewProps = { items: readonly ShelfItem[]; frame: MediaKind | null; systemLabel: string; favorites: boolean };

/**
 * How much of its bay an item fills. Cartridges are wide and short, so they keep a
 * roomier gap; a jewel case is nearly square and its cover is the thing to look at, so
 * it takes more of the bay's width (a few pixels of gap still part neighbours). The
 * columns stay the same; only the gap changes, so the size follows the container.
 */
function bayInset(frame: MediaKind | null) {
  return frame && isDiscCase(frame) ? "mx-0.5 px-0.5 sm:mx-1 sm:px-0.5" : "mx-1 px-1 sm:mx-1.5 sm:px-1.5";
}

/** The room a caption takes under the board, kept in the empty bays that end a row. */
function CaptionSpace({ detail }: { detail: boolean }) {
  return (
    <span aria-hidden="true" className="block px-1.5 pb-3 sm:px-2">
      <span className="mt-2.5 block min-h-[2lh] text-[0.72rem] leading-snug sm:text-xs" />
      {detail ? <span className="block min-h-[1lh] text-[0.68rem] leading-snug sm:text-[0.7rem]" /> : null}
    </span>
  );
}

/** What tells a copy apart from other copies of the same game on the shelf: its region and completeness. */
function copyDetail(item: ShelfItem) {
  return [item.region, item.completeness?.short].filter(Boolean).join(" · ") || NOT_RECORDED;
}

/**
 * The shelf itself, without the toolbar (UX-6: also the wishlist's shelf). `frame` is the shell
 * the shelf is framed for; null for a shelf of mixed systems, where each item stands at its
 * real size relative to the others (Recently Added's scale).
 */
export function ShelfView({ items, frame, systemLabel, favorites }: ViewProps) {
  // UX-5: when a title stands more than once on the shelf, its copies get a detail line; every
  // caption then keeps that line's room, so the rows stay level. UX-6: items that bring their
  // own line (the wishlist's) always have it.
  const repeated = useMemo(() => {
    const seen = new Map<string, number>();
    for (const item of items) seen.set(item.title, (seen.get(item.title) ?? 0) + 1);
    return new Set([...seen].filter(([, n]) => n > 1).map(([title]) => title));
  }, [items]);
  const ownDetail = items.some((item) => item.detail !== undefined);
  const withDetail = ownDetail || repeated.size > 0;
  // UX-6: on a mixed shelf, the widest item present fills its bay; the others are drawn at their size relative to it.
  const widest = frame ? 1 : Math.max(...items.map((item) => shelfShape(item.media?.kind ?? null)).map((s) => s.height * s.aspect));
  const widthOf = (item: ShelfItem) => {
    if (frame) return undefined;
    const s = shelfShape(item.media?.kind ?? null);
    return `${((s.height * s.aspect) / widest) * 100}%`;
  };
  return (
    <div className="wood-frame rounded-xl p-1.5 shadow-[0_24px_60px_-20px_rgb(0_0_0/0.8)] sm:p-2.5">
      <ul className="shelf-wall grid grid-cols-3 overflow-hidden rounded-lg shadow-[inset_0_10px_24px_rgb(0_0_0/0.65)] sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-8">
        {items.map((item) => (
          <li key={item.key} className="relative flex flex-col">
            <ShelfLight />
            <Link
              href={item.href}
              data-shelf-item=""
              className="group relative flex flex-1 flex-col rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
            >
              {/* UX-5: the item stands on the board (its contact shadow on the board's top), every
                  item of a row on one line, its title under the board, as on Home's Recently Added. */}
              <span className={cn("relative mt-auto block pt-7", bayInset(frame))}>
                <span
                  className="relative mx-auto block w-full transition-transform duration-300 group-hover:-translate-y-1 group-focus-visible:-translate-y-1 motion-reduce:transition-none motion-reduce:group-hover:translate-y-0"
                  style={widthOf(item) ? { width: widthOf(item) } : undefined}
                >
                <GameMedia
                  media={item.media}
                  frame={frame}
                  seed={item.labelSeed}
                  title={item.title}
                  systemLabel={item.systemLabel ?? systemLabel}
                  sizes="(min-width: 1280px) 130px, (min-width: 768px) 16vw, 31vw"
                  interactive
                  blank={item.privateGame || item.blank}
                  label={item.label}
                />
                </span>
              </span>
              <ShelfBoard />
              <span className="block px-1.5 pb-3 sm:px-2">
                <ShelfCaption
                  title={item.title}
                  favorite={favorites && item.favorite}
                  privateGame={item.privateGame}
                  wanted={item.wanted}
                  detail={withDetail ? (item.detail ?? (repeated.has(item.title) ? copyDetail(item) : "")) : undefined}
                  detailLabel={item.detailLabel}
                />
              </span>
            </Link>
          </li>
        ))}
        <ShelfFillers count={items.length} columns={SHELF_COLUMNS} trailing={<CaptionSpace detail={withDetail} />} />
      </ul>
    </div>
  );
}

function ListView({ items, systemLabel, favorites }: ViewProps) {
  return (
    <ul className="divide-y overflow-hidden rounded-xl border bg-card/60">
      {items.map((item) => {
        const region = item.region ?? NOT_RECORDED;
        const completeness = item.completeness?.short ?? NOT_RECORDED;
        return (
          <li key={item.key} className="group relative flex items-center gap-3 px-3 py-2.5 transition-colors hover:bg-white/[0.03] sm:gap-4 sm:px-4">
            <div className="w-12 shrink-0 sm:w-14">
              <GameMedia media={item.media} seed={item.labelSeed} title={item.title} systemLabel={systemLabel} sizes="56px" blank={item.privateGame} label={item.label} />
            </div>
            <div className="min-w-0 flex-1">
              <Link
                href={item.href}
                data-shelf-item=""
                className="font-medium outline-none after:absolute after:inset-0 hover:text-primary-text focus-visible:after:rounded-lg focus-visible:after:ring-3 focus-visible:after:ring-ring focus-visible:after:ring-inset"
              >
                {item.title}
              </Link>
              {favorites && item.favorite ? <Star aria-label="Favorite" className="ml-1.5 inline size-3.5 -translate-y-px fill-amber-300 text-amber-300" /> : null}
              <p className="mt-0.5 truncate text-xs text-muted-foreground">{item.details}</p>
              {item.note || !item.media || item.privateGame ? (
                <p className="mt-1 flex flex-wrap gap-1.5 text-xs">
                  {item.privateGame ? (
                    <span className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-muted-foreground" data-private-marker="">
                      <Lock aria-hidden="true" className="size-3" />
                      Private
                    </span>
                  ) : null}
                  {item.note ? <span className="rounded-md border border-amber-500/40 bg-amber-500/10 px-1.5 py-0.5">{item.note}</span> : null}
                  {!item.media ? <span className="rounded-md border px-1.5 py-0.5 text-muted-foreground">{item.format ?? "Format not recorded"}</span> : null}
                </p>
              ) : null}
            </div>
            <dl className="hidden shrink-0 grid-cols-4 gap-6 text-sm md:grid">
              {[
                ["Region", region],
                ["Completeness", completeness],
                ["Condition", item.condition?.label ?? NOT_RECORDED],
                ["Acquired", item.acquired ? formatDate(item.acquired) : NOT_RECORDED],
              ].map(([label, value]) => (
                <div key={label} className="w-24">
                  <dt className="text-xs text-muted-foreground">{label}</dt>
                  <dd className={cn("truncate", value === NOT_RECORDED && "text-muted-foreground")}>{value}</dd>
                </div>
              ))}
            </dl>
            <p className="shrink-0 rounded-md border px-2 py-0.5 text-xs text-muted-foreground md:hidden">
              {completeness} · {region}
            </p>
          </li>
        );
      })}
    </ul>
  );
}
