import { ShelfView } from "@/components/shelf/shelf-browser";
import { recessAspect } from "@/components/shelf/media-shells";
import type { ShelfItem } from "@/features/shelf/browse";
import { physicalMedia } from "@/features/shelf/copies";
import { approvedLabelFor } from "@/features/media/registry";
import { levelOf, minimumLabel, stateNotice, targetLine } from "@/features/wishlist/format";
import { type WishlistParams, wishHref } from "@/features/wishlist/params";
import type { WishlistItem } from "@/features/wishlist/types";

// UX-6: the wishlist as a shelf, the collection's shelf (UX-5) drawn with the wanted games.
// What each wish is drawn as follows what it names, and never more:
//   one exact release: its own shell (the catalog's format and region decide it, as on the
//     collector's shelves), with that release's approved label where one exists;
//   a platform and region, or a platform: that platform's shell for the region, if the
//     region decides it, with a BLANK label: the shape of what's wanted, never a release;
//   any version: the neutral placeholder: no console, region or edition is chosen for it.
// A wish is marked with the wishlist's heart, and is never counted or labelled as owned.

const REGION_UNKNOWN = "unknown";

/** "CIB+": the lowest completeness the collector accepts, short, for the line under the title. */
const MINIMUM_SHORT: Record<string, string> = { loose: "Loose+", incomplete: "Incomplete+", complete: "CIB+", sealed: "Sealed" };

function region(item: WishlistItem) {
  return item.region && item.region.code !== REGION_UNKNOWN ? item.region.code : null;
}

function media(item: WishlistItem) {
  if (!item.platform) return null;
  if (item.kind === "release") return physicalMedia(item.platform.slug, item.release?.format?.code ?? null, region(item));
  return physicalMedia(item.platform.slug, null, region(item));
}

/** What the wish wants, short, then its minimum: "SNES · PAL · CIB+", "Any version". A catalog change says so instead. */
function detail(item: WishlistItem): { text: string; label: string } {
  const notice = stateNotice(item);
  if (notice && item.state !== "available") {
    const text = item.state === "unavailable" ? "No longer in the catalog" : "Platform no longer listed";
    return { text, label: notice.text };
  }
  const platform = item.platform?.short_name ?? item.platform?.name ?? null;
  const regionText = item.region ? (item.region.code === REGION_UNKNOWN ? "Region unknown" : (item.region.label ?? item.region.code)) : null;
  const level = levelOf(item);
  const target = level === "game" ? "Any version" : level === "platform" ? platform : level === "region" ? `${platform} · ${regionText}` : [platform, regionText, "Exact"].filter(Boolean).join(" · ");
  const minimum = item.completeness ? MINIMUM_SHORT[item.completeness] : null;
  return { text: [target, minimum].filter(Boolean).join(" · "), label: `${targetLine(item)}, ${minimumLabel(item.completeness).toLowerCase()}` };
}

function shelfItem(item: WishlistItem, params: WishlistParams): ShelfItem {
  const drawn = media(item);
  const exact = item.kind === "release";
  const label =
    exact && drawn && item.release && item.platform && item.game.slug && region(item)
      ? approvedLabelFor({ game: item.game.slug, platform: item.platform.slug, region: region(item)!, release: item.release.id }, recessAspect(drawn.kind, drawn.region))
      : null;
  const { text, label: detailLabel } = detail(item);
  return {
    key: item.id,
    href: wishHref(item.id, params),
    title: item.game.title,
    media: drawn,
    labelSeed: item.game.id,
    favorite: false,
    region: item.region?.label ?? null,
    completeness: null,
    condition: null,
    acquired: null,
    added: item.added_at,
    year: null,
    details: targetLine(item),
    note: null,
    format: item.release?.format?.name ?? null,
    label,
    blank: !exact,
    wanted: true,
    detail: text,
    detailLabel,
    systemLabel: item.platform?.short_name ?? "",
  };
}

/** One page of the wishlist on the shelf: each wish opens its own page (edit, remove, the game). */
export function WishlistShelf({ items, params }: { items: WishlistItem[]; params: WishlistParams }) {
  return <ShelfView items={items.map((item) => shelfItem(item, params))} frame={null} systemLabel="" favorites={false} />;
}
