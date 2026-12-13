"use client";

import { Check, CircleCheck, Heart, Loader2, LogIn, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { uuidv7 } from "@/features/collection/uuid";
import { addWish, removeWishNow } from "@/features/wishlist/actions";
import { cn } from "@/lib/utils";

import { showGameWishlist } from "@/components/wishlist/show-wishlist";

import { QuickAddDialog } from "./quick-add-dialog";

/** Who is looking: what the buttons can do for them. */
export type ExploreViewer = "signed_out" | "needs_handle" | "inactive" | "ready";

/**
 * M17a: the two actions on every Explore result, apart from its link to the game (no
 * control is nested in another).
 *
 * - Add to Collection opens the quick add. Signed out, it's a link to sign in that comes
 *   back to this result with the dialog open (`?add=`), where the copy still waits for
 *   the collector to press Add.
 * - Wishlist adds the game at "any version" (W1's game level: no platform, region or
 *   edition assumed). Signed out, it comes back here asking to confirm (`?wish=`).
 *
 * UX-7 (product owner):
 * - Once the collector owns the game here (`owned`: on the page's platform, or the game on a
 *   card), the main action says "In your collection" and opens their copies in My Collection;
 *   it never adds another copy (more copies are added from My Collection).
 * - Wishlist is a toggle: wanted (at any level), it shows the filled heart, and pressing it
 *   removes that one entry. When the collector wants the game more than once (`wishCount`),
 *   which to remove isn't for the button to guess: it opens the game's wishlist panel, where
 *   each entry is listed. Owning a game never removes a wish.
 */
export function ResultActions({
  game,
  viewer,
  presetPlatform,
  owned,
  wishId,
  wishCount = wishId ? 1 : 0,
  ownedHref,
  returnPath,
  autoOpen,
  addAnother = false,
  optimisticOwned = true,
  wishPanel,
}: {
  game: { id: string; slug: string; title: string };
  viewer: ExploreViewer;
  presetPlatform: string | null;
  /** Copies the collector owns here: on the page's platform (Game Details), or of the game (a card). */
  owned: number;
  wishId: string | null;
  /** How many wishes the collector has for the game, at every level. */
  wishCount?: number;
  /** Where "In your collection" leads: their copies in My Collection. */
  ownedHref?: string;
  /** This page, to come back to after signing in. */
  returnPath: string;
  /** Opened by a return from signing in. */
  autoOpen: "add" | "wish" | null;
  /**
   * V5.6, Game Details only: once owned here, a visible "Add another copy" (the same quick add), so a
   * further copy is never behind a menu. Explore's cards leave it off (UX-7: they say In your collection).
   */
  addAnother?: boolean;
  /**
   * V5.6, Game Details only: whether a copy just added may be shown as owned at once. Off when "here" is
   * one exact edition: the quick add may record another, so the page's own read decides.
   */
  optimisticOwned?: boolean;
  /**
   * V5.6, Game Details only: the collector's wishes when the toggle can't speak for them (more than one,
   * or one that isn't "any version"). The button then opens the page's Your wishlist section instead of
   * removing a wish it can't name; `covers` says whether one of them covers what the page shows, so a
   * different edition is never called wishlisted.
   */
  wishPanel?: { count: number; covers: boolean };
}) {
  const router = useRouter();
  const [adding, setAdding] = useState(autoOpen === "add" && viewer === "ready");
  const [confirmWish, setConfirmWish] = useState(autoOpen === "wish" && viewer === "ready" && !wishId);
  const [wish, setWish] = useState<{ id: string | null; status: "none" | "saving" | "saved" | "removing" | "removed" | "error"; message: string | null; failed?: boolean }>({
    id: wishId,
    status: wishId ? "saved" : "none",
    message: null,
  });
  const [, startTransition] = useTransition();
  // Added here: owned at once, before the page's own read catches up.
  const [justAdded, setJustAdded] = useState(false);
  const ownedHere = owned > 0 || justAdded;
  // Wanted more than once: the panel lists them. A wish just added here is the only one.
  const [several, setSeveral] = useState(wishCount > 1);

  // A wish the page reads as saved (after a refresh) is shown as saved.
  const [shownWishId, setShownWishId] = useState(wishId);
  if (shownWishId !== wishId) {
    setShownWishId(wishId);
    // The same entry just saved here keeps its confirmation.
    if (wishId) setWish((w) => (w.id === wishId && w.status === "saved" ? w : { id: wishId, status: "saved", message: null }));
  }
  const [shownCount, setShownCount] = useState(wishCount);
  if (shownCount !== wishCount) {
    setShownCount(wishCount);
    setSeveral(wishCount > 1);
    if (!wishId) setWish((w) => (w.status === "saved" ? { id: null, status: "none", message: null } : w));
  }

  // Owned here at once only when the copy went on this page's platform (or the card has none).
  const onAdded = useCallback(
    (_copies: number | null, platform: string | null) => {
      if (optimisticOwned && (!presetPlatform || platform === presetPlatform)) setJustAdded(true);
      router.refresh();
    },
    [router, presetPlatform, optimisticOwned],
  );
  // V5.6: the hero's wishes, when the toggle can't speak for them (see wishPanel): the page passes a
  // wishId only when its one wish is "any version".
  const choose = Boolean(wishPanel && wishPanel.count > 0 && !(wishPanel.count === 1 && wishId));

  function removeWish() {
    const id = wish.id;
    if (!id) return;
    setWish((w) => ({ ...w, status: "removing", message: null }));
    startTransition(async () => {
      try {
        const result = await removeWishNow(id);
        if (result.status === "removed" || result.status === "already") {
          setWish({ id: null, status: "removed", message: result.message });
          router.refresh();
        } else setWish({ id, status: "saved", message: result.message, failed: true });
      } catch {
        // Not confirmed: the button keeps saying what the page last knew.
        setWish({ id, status: "saved", message: "We couldn't confirm the wish was removed. Try again.", failed: true });
      }
    });
  }

  function saveWish() {
    setWish((w) => ({ ...w, status: "saving", message: null }));
    const data = new FormData();
    data.set("item_id", uuidv7());
    data.set("level", "game");
    data.set("game_id", game.id);
    startTransition(async () => {
      try {
        const result = await addWish({ status: "idle", message: null, itemId: "", wishId: null }, data);
        if (result.status === "added" || result.status === "already") {
          setWish({ id: result.wishId, status: "saved", message: result.message });
          setSeveral(false);
        }
        else setWish({ id: null, status: "error", message: result.message ?? "The game couldn't be added to your wishlist. Try again." });
      } catch {
        setWish({ id: null, status: "error", message: "We couldn't confirm the wish was saved. Try again: it won't be added twice." });
      }
    });
  }

  const back = (intent: "add" | "wish") => {
    const url = new URL(returnPath, "http://next.invalid");
    url.searchParams.set(intent, game.slug);
    return `/sign-in?next=${encodeURIComponent(`${url.pathname}${url.search}`)}`;
  };
  const welcome = `/welcome?next=${encodeURIComponent(returnPath)}`;

  return (
    <div className="flex flex-col gap-1.5">
      <div className="grid grid-cols-[1fr_auto] gap-2">
        {viewer === "ready" && ownedHere ? (
          <Button asChild variant="secondary" size="lg" className="h-10 text-primary-text" data-action="owned" data-owned-state="">
            <Link href={ownedHref ?? `/collection?q=${encodeURIComponent(game.title)}`} aria-label={`In your collection: see your copies of ${game.title}`}>
              <CircleCheck aria-hidden="true" />
              In your collection
            </Link>
          </Button>
        ) : viewer === "ready" ? (
          <Button type="button" size="lg" className="h-10" onClick={() => setAdding(true)} data-action="add">
            <Plus aria-hidden="true" />
            Add to Collection
          </Button>
        ) : viewer === "inactive" ? (
          <Button type="button" size="lg" className="h-10" disabled title="Your account can't add copies right now">
            <Plus aria-hidden="true" />
            Add to Collection
          </Button>
        ) : (
          <Button asChild size="lg" className="h-10" data-action="add">
            <Link href={viewer === "signed_out" ? back("add") : welcome}>
              {viewer === "signed_out" ? <LogIn aria-hidden="true" /> : <Plus aria-hidden="true" />}
              Add to Collection
            </Link>
          </Button>
        )}

        {choose && wishPanel && viewer === "ready" ? (
          // V5.6, Game Details: open the page's own list of wishes, where each is shown and managed.
          <Button
            asChild
            variant="secondary"
            size="lg"
            className={cn("h-10", wishPanel.covers && "text-primary-text")}
            data-action="wish"
            data-wished={wishPanel.covers ? "" : undefined}
            data-wish-choose=""
          >
            <a
              href="#my-copies"
              onClick={(event) => {
                event.preventDefault();
                showGameWishlist();
              }}
              aria-label={`${wishPanel.covers ? "Wishlisted" : "Wishlist"} ${wishPanel.count}: ${game.title}, ${wishPanel.count} ${wishPanel.count === 1 ? "wish" : "wishes"}${wishPanel.covers ? "" : ", none for what this page shows"}. See your wishlist for this game`}
            >
              <Heart aria-hidden="true" className={cn(wishPanel.covers && "fill-current")} />
              <span className="max-[359px]:sr-only" data-wish-label="">{wishPanel.covers ? "Wishlisted" : "Wishlist"}</span>{" "}
              <span aria-hidden="true" className="rounded-full bg-white/10 px-1.5 text-xs leading-5 tabular-nums" data-wish-count="">
                {wishPanel.count}
              </span>
            </a>
          </Button>
        ) : (wish.status === "saved" || wish.status === "removing") && wish.id && several ? (
          // Wanted more than once: the game's wishlist panel lists each, to choose from.
          <Button asChild variant="secondary" size="lg" className="h-10 text-primary-text" data-action="wish" data-wished="" data-wish-choose="">
            <Link href={`/games/${game.slug}#my-copies`} aria-label={`Wishlisted: ${game.title}, ${wishCount} wishes. Choose which to change or remove`}>
              <Heart aria-hidden="true" className="fill-current" />
              <span className="max-[359px]:sr-only" data-wish-label="">Wishlisted</span>
            </Link>
          </Button>
        ) : (wish.status === "saved" || wish.status === "removing") && wish.id && viewer === "ready" ? (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="h-10 text-primary-text"
            onClick={() => wish.status !== "removing" && removeWish()}
            aria-pressed="true"
            aria-disabled={wish.status === "removing" || undefined}
            aria-label={`Wishlisted: ${game.title}. Press to remove it from your wishlist`}
            data-action="wish"
            data-wished=""
          >
            {wish.status === "removing" ? <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <Heart aria-hidden="true" className="fill-current" />}
            <span className="max-[359px]:sr-only" data-wish-label="">Wishlisted</span>
          </Button>
        ) : viewer === "ready" ? (
          <Button
            type="button"
            variant="secondary"
            size="lg"
            className="h-10"
            onClick={() => wish.status !== "saving" && saveWish()}
            aria-pressed="false"
            aria-disabled={wish.status === "saving" || undefined}
            aria-label={`Wishlist: add ${game.title}`}
            data-action="wish"
          >
            {wish.status === "saving" ? <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <Heart aria-hidden="true" />}
            <span className="max-[359px]:sr-only" data-wish-label="">Wishlist</span>
          </Button>
        ) : viewer === "inactive" ? null : (
          <Button asChild variant="secondary" size="lg" className="h-10" data-action="wish">
            <Link href={viewer === "signed_out" ? back("wish") : welcome} aria-label={`Wishlist: sign in to add ${game.title}`}>
              <Heart aria-hidden="true" />
              <span className="max-[359px]:sr-only" data-wish-label="">Wishlist</span>
            </Link>
          </Button>
        )}
      </div>
      {viewer === "ready" && ownedHere && addAnother ? (
        // V5.6: a further copy, without a menu: the same quick add as Add to Collection.
        <div>
          <Button type="button" variant="ghost" size="sm" className="h-9 gap-1.5 px-2 text-primary-text" onClick={() => setAdding(true)} data-add-another="">
            <Plus aria-hidden="true" className="size-4" />
            Add another copy
          </Button>
        </div>
      ) : null}
      <p aria-live="polite" className={cn("min-h-4 text-xs", wish.status === "error" || wish.failed ? "text-destructive" : "text-muted-foreground")}>
        {wish.status === "error" || wish.failed
          ? wish.message
          : wish.status === "removed"
            ? wish.message
            : wish.status === "saved" && wish.message && wish.id ? (
                <>
                  {wish.message} Any version, for now:{" "}
                  <Link href={`/collection/wishlist/${wish.id}`} className="text-primary-text underline underline-offset-4">
                    choose a platform or region
                  </Link>
                  .
                </>
              ) : (
                ""
              )}
      </p>

      {viewer === "ready" ? (
        <QuickAddDialog open={adding} onOpenChange={setAdding} game={game} presetPlatform={presetPlatform} onAdded={onAdded} />
      ) : null}

      {confirmWish ? (
        <Dialog open onOpenChange={(open) => !open && setConfirmWish(false)}>
          <DialogContent title={`Add ${game.title} to your wishlist?`} description="Any version: you can choose a platform or region afterwards.">
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                size="lg"
                className="h-10"
                onClick={() => {
                  setConfirmWish(false);
                  saveWish();
                }}
              >
                <Check aria-hidden="true" />
                Add to wishlist
              </Button>
              <Button type="button" variant="ghost" size="lg" className="h-10" onClick={() => setConfirmWish(false)}>
                Not now
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
