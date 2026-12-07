import { Flag, Info, Library, TriangleAlert } from "lucide-react";

import { GameMedia } from "@/components/shelf/game-media";
import { recessAspect } from "@/components/shelf/media-shells";
import { approvedLabelFor } from "@/features/media/registry";
import type { DrawnMedia } from "@/features/shelf/browse";
import { physicalMedia } from "@/features/shelf/copies";
import { levelLabel, levelOf, minimumLabel, ownedLine, priorityLabel, releaseFacts, stateNotice, targetLine } from "@/features/wishlist/format";
import type { WishlistItem } from "@/features/wishlist/types";
import { cn } from "@/lib/utils";

// How one wishlist entry is shown, on the wishlist (shelf and list), the game's page and the
// entry's own page, by one rule (UX-6, shared in UX-7): an exact release in its own original
// shell (its format and region decide it); a platform (and region) in that platform's original
// shell for the region, when the region decides it; any version, or a shell the record
// doesn't decide, the neutral placeholder. Every recess is blank unless the exact release has an
// approved label: a preference is never drawn as a release that may not exist.

/** The original shell a wish is drawn in, or null for the neutral placeholder. */
export function wishMedia(item: Pick<WishlistItem, "kind" | "platform" | "region" | "release">) {
  if (!item.platform) return null;
  const region = item.region && item.region.code !== "unknown" ? item.region.code : null;
  return physicalMedia(item.platform.slug, item.kind === "release" ? (item.release?.format?.code ?? null) : null, region);
}

/**
 * The approved label of an exact-release wish's release, in its shell's artwork area (recessAspect), or null. A
 * platform or region wish never has one: a preference is never drawn as a release that may not exist. V3.7: the one
 * rule for the cabinet, the list and the entry's page.
 */
export function wishLabel(item: Pick<WishlistItem, "kind" | "platform" | "region" | "release" | "game">, drawn: DrawnMedia | null) {
  const region = item.region && item.region.code !== "unknown" ? item.region.code : null;
  if (item.kind !== "release" || !drawn || !item.release || !item.platform || !item.game.slug || !region) return null;
  return approvedLabelFor({ game: item.game.slug, platform: item.platform.slug, region, release: item.release.id }, recessAspect(drawn.kind, drawn.region, drawn.variant));
}

/** The entry's media: its original shell (its release's approved label, else a blank recess), or the neutral placeholder. */
export function WishMedia({ item, sizes = "64px", className }: { item: WishlistItem; sizes?: string; className?: string }) {
  const media = wishMedia(item);
  return (
    <div className={cn("shrink-0", className)}>
      <GameMedia media={media} label={wishLabel(item, media)} seed={item.game.id} title={item.release?.local_title ?? item.game.title} systemLabel={item.platform?.short_name ?? ""} sizes={sizes} />
    </div>
  );
}

const PRIORITY_TONES: Record<number, string> = {
  1: "border-primary/50 bg-primary/15 text-foreground",
  2: "border-white/10 bg-white/[0.04] text-muted-foreground",
  3: "border-white/10 bg-transparent text-muted-foreground",
};

export function PriorityChip({ priority }: { priority: number }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-xs font-medium", PRIORITY_TONES[priority])}>
      <Flag aria-hidden="true" className={cn("size-3", priority === 1 && "text-primary-text")} />
      {priorityLabel(priority)} priority
    </span>
  );
}

/** "Exact release", "Any version": what kind of wish this is, before what it names. */
export function LevelChip({ item }: { item: WishlistItem }) {
  const level = levelOf(item);
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs font-medium",
        level === "release" ? "border-primary/40 text-primary-text" : "border-dashed border-white/20 text-muted-foreground",
      )}
    >
      {levelLabel(level)}
    </span>
  );
}

/** The wanted target, the minimum, ownership and anything the catalog changed. */
export function WishFacts({ item, showNote = true }: { item: WishlistItem; showNote?: boolean }) {
  const owned = ownedLine(item);
  const notice = stateNotice(item);
  const facts = releaseFacts(item.release);
  return (
    <>
      <p className="text-sm text-pretty">{targetLine(item)}</p>
      {item.release?.local_title && item.release.local_title !== item.game.title ? <p className="text-xs text-muted-foreground">Title on the box: {item.release.local_title}</p> : null}
      {facts.length ? <p className="text-xs text-muted-foreground">{facts.join(" · ")}</p> : null}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        <LevelChip item={item} />
        <PriorityChip priority={item.priority} />
        <span className="inline-flex items-center rounded-md border border-white/10 px-1.5 py-0.5 text-xs text-muted-foreground">
          <span className="sr-only">Minimum completeness: </span>
          {minimumLabel(item.completeness)}
        </span>
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-xs">
        <Library aria-hidden="true" className="mt-px size-3.5 shrink-0 text-muted-foreground" />
        <span>
          <span className={item.owned.copies ? "font-medium" : "text-muted-foreground"}>{owned.headline}</span>
          {owned.detail ? <span className="text-muted-foreground">. {owned.detail}</span> : null}
        </span>
      </p>
      {showNote && item.note ? (
        <p className="mt-2 line-clamp-3 rounded-md border border-white/[0.07] bg-white/[0.02] px-2 py-1.5 text-xs break-words whitespace-pre-wrap text-foreground/90">
          <span className="sr-only">Your private note: </span>
          {item.note}
        </p>
      ) : null}
      {notice ? (
        <p
          className={cn(
            "mt-2 flex gap-1.5 rounded-md border px-2 py-1.5 text-xs",
            notice.tone === "warning" ? "border-amber-500/40 bg-amber-500/10" : "border-primary/30 bg-primary/5",
          )}
        >
          {notice.tone === "warning" ? <TriangleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" /> : <Info aria-hidden="true" className="mt-px size-3.5 shrink-0" />}
          {notice.text}
        </p>
      ) : null}
    </>
  );
}
