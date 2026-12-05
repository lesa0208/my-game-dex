import { WISHLIST_CABINET } from "@/components/shelf/cabinet-presets";
import { CabinetView } from "@/components/shelf/game-cabinet";
import { recessAspect } from "@/components/shelf/media-shells";
import type { ShelfItem } from "@/features/shelf/browse";
import { approvedLabelFor } from "@/features/media/registry";
import { minimumLabel, stateNotice, targetLine } from "@/features/wishlist/format";
import { type WishlistParams, wishHref } from "@/features/wishlist/params";
import type { WishlistItem } from "@/features/wishlist/types";

import { wishMedia } from "./wish-parts";

// V2.4: the wishlist on the approved physical game cabinet (V2.3), in the collection's own
// presentation: each wish's shell on the wood with its title, and the full title alone on hover
// and focus. What each wish is drawn as follows what it names, and never more (UX-6, unchanged):
//   one exact release: its own shell (the catalog's format and region decide it, as on the
//     collector's shelves), with that release's approved label where one exists;
//   a platform and region, or a platform: that platform's shell for the region, if the
//     region decides it, with a BLANK label: the shape of what's wanted, never a release;
//   any version: the neutral placeholder: no console, region or edition is chosen for it.
// Nothing else is drawn: no target, minimum, priority or edition line (the list and each wish's
// own page have them). A wish the collector already owns a qualifying copy of carries the
// ownership star.

const REGION_UNKNOWN = "unknown";

function region(item: WishlistItem) {
  return item.region && item.region.code !== REGION_UNKNOWN ? item.region.code : null;
}

/**
 * What the wish wants and its minimum, in words, for screen readers ("SNES, PAL, any edition,
 * complete in box or better"): what tells two wishes for one game apart. A catalog change says so instead.
 */
function spokenTarget(item: WishlistItem) {
  const notice = stateNotice(item);
  if (notice && item.state !== "available") return notice.text;
  return `${targetLine(item).replaceAll(" · ", ", ")}, ${minimumLabel(item.completeness).toLowerCase()}`;
}

/**
 * Confirmed ownership, by the wish's own target. This is private.wishlist_json's count: for an
 * exact edition, copies of that release; for a platform and region, a platform, or any version,
 * copies of the game there, identified or not. Only copies that meet the wish's minimum
 * completeness count (when a minimum is set, a copy with none recorded doesn't). No qualifying
 * copy means no star.
 */
export function ownsWish(item: Pick<WishlistItem, "owned">) {
  return item.owned.meeting_completeness > 0;
}

function shelfItem(item: WishlistItem, params: WishlistParams): ShelfItem {
  const drawn = wishMedia(item);
  const exact = item.kind === "release";
  const label =
    exact && drawn && item.release && item.platform && item.game.slug && region(item)
      ? approvedLabelFor({ game: item.game.slug, platform: item.platform.slug, region: region(item)!, release: item.release.id }, recessAspect(drawn.kind, drawn.region, drawn.variant))
      : null;
  // Only what the cabinet draws and says: the shell, its label and the title, with the target in words.
  return {
    key: item.id,
    href: wishHref(item.id, params),
    title: item.game.title,
    media: drawn,
    labelSeed: item.game.id,
    favorite: false,
    region: null,
    completeness: null,
    condition: null,
    acquired: null,
    added: null,
    year: null,
    details: "",
    note: null,
    format: null,
    label,
    blank: !exact,
    wanted: true,
    detailLabel: spokenTarget(item),
    systemLabel: item.platform?.short_name ?? "",
  };
}

/** One page of the wishlist in the cabinet: each wish opens its own page (edit, upgrade, remove, the game). */
export function WishlistShelf({ items, params }: { items: WishlistItem[]; params: WishlistParams }) {
  const owned = new Set(items.filter(ownsWish).map((item) => item.id));
  return <CabinetView items={items.map((item) => shelfItem(item, params))} owned={owned} {...WISHLIST_CABINET} />;
}
