"use client";

import { CircleAlert, CircleCheck, Heart, Loader2, Trash2 } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useCallback, useEffect, useRef, useState, useTransition } from "react";

import { Button } from "@/components/ui/button";
import { uuidv7 } from "@/features/collection/uuid";
import { addWish, addWishFromForm, type AddWishState, type EditWishState, removeWish, removeWishNow, updateWish } from "@/features/wishlist/actions";
import { type WishlistParams, wishHref, wishlistQuery } from "@/features/wishlist/params";
import type { WishlistLevel } from "@/features/wishlist/types";

import { type PlatformChoice, type RegionChoice, type ReleaseChoice, WishDetailFields, WishTargetFields } from "./wish-fields";

const UNCONFIRMED = "We couldn't confirm the wish was added. Try again: it won't be added twice.";

/** If the request fails on the way, the form keeps the id it sent, so a retry can't add twice. */
async function addKeepingId(state: AddWishState, formData: FormData): Promise<AddWishState> {
  try {
    return await addWish(state, formData);
  } catch {
    return { ...state, status: "error", message: UNCONFIRMED };
  }
}

function ErrorMessage({ message, signedOut }: { message: string | null; signedOut?: boolean }) {
  return (
    <p className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
      <span>
        {message}
        {signedOut ? (
          <>
            {" "}
            <Link href="/sign-in" className="underline underline-offset-4">
              Sign in
            </Link>
          </>
        ) : null}
      </span>
    </p>
  );
}

/**
 * Adds the game to the wishlist at the level the collector chooses. The entry's id comes
 * from the server render and is reused for any repeat of the same submission. With
 * JavaScript a second submit while one is in flight is ignored; without it the form
 * posts to the same action (the entry is added, but the page shows no message).
 */
export function AddWishForm({
  gameId,
  platforms,
  regions,
  releases,
  initialItemId,
  initialLevel = "game",
}: {
  gameId: string;
  platforms: PlatformChoice[];
  regions: RegionChoice[];
  releases: ReleaseChoice[];
  initialItemId: string;
  initialLevel?: WishlistLevel;
}) {
  const [state, action, pending] = useActionState(addKeepingId, { status: "idle", message: null, itemId: initialItemId, wishId: null });
  const done = state.status === "added" || state.status === "already";
  return (
    <form
      id="add-wish"
      action={addWishFromForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="item_id" value={state.itemId} />
      <WishTargetFields gameId={gameId} platforms={platforms} regions={regions} releases={releases} initial={{ level: initialLevel, platformId: null, regionCode: null, releaseId: null }} />
      <details className="rounded-lg border">
        <summary className="flex min-h-10 cursor-pointer items-center rounded-lg px-3 text-sm font-medium outline-none select-none focus-visible:ring-3 focus-visible:ring-ring">
          Priority, completeness and note <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
        </summary>
        <div className="flex flex-col gap-3 border-t p-3">
          <WishDetailFields initial={{ priority: 2, completeness: null, note: null }} />
        </div>
      </details>
      <div>
        <Button type="submit" size="lg" className="h-10" aria-disabled={pending || undefined}>
          <Heart aria-hidden="true" />
          {pending ? "Adding…" : "Add to wishlist"}
        </Button>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        {done && state.message ? (
          <p className="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2.5 text-sm">
            <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-primary-text" />
            <span className="font-medium">{state.message}</span>
            {state.wishId ? (
              <Link href={wishHref(state.wishId)} className="text-primary-text underline underline-offset-4">
                {state.status === "already" ? "View or edit it" : "Edit it"}
              </Link>
            ) : null}
          </p>
        ) : null}
      </div>
      <div role="alert" aria-live="assertive">
        {state.status === "error" || state.status === "signed_out" ? <ErrorMessage message={state.message} signedOut={state.status === "signed_out"} /> : null}
      </div>
    </form>
  );
}

/**
 * "Want this edition": one exact catalog release, kept apart from adding a copy to the
 * collection. UX-7: a toggle. Once wanted, it shows the filled heart, and pressing it removes
 * exactly that edition's wish (no other wish for the game); its entry stays a link away (Edit).
 * Each removal starts a fresh form, so wanting it again makes a new entry.
 */
export function WantReleaseForm({ releaseId, label, initialItemId, wishId }: { releaseId: string; label: string; initialItemId: string; wishId: string | null }) {
  const [round, setRound] = useState({ key: 0, itemId: initialItemId, wishId, removed: false });
  // V5.6: the wish the toggle shows now, reported by the toggle after each commit. When the page's own read
  // says otherwise (the edition was wanted or removed elsewhere on the page: the hero, the wishlist form), the
  // toggle starts again from the page's read, so it is never stale. A change made here already matches it and
  // keeps its message: the toggle's effect runs before this one, so the comparison sees its new state even
  // when the action's answer and the refreshed page arrive together.
  const known = useRef(wishId);
  const report = useCallback((id: string | null) => {
    known.current = id;
  }, []);
  useEffect(() => {
    if (wishId === known.current) return;
    known.current = wishId;
    setRound((r) => ({ key: r.key + 1, itemId: uuidv7(), wishId, removed: false }));
  }, [wishId]);
  return (
    <WantReleaseToggle
      key={round.key}
      releaseId={releaseId}
      label={label}
      initialItemId={round.itemId}
      wishId={round.wishId}
      removed={round.removed}
      onShown={report}
      onRemoved={() => {
        known.current = null;
        setRound((r) => ({ key: r.key + 1, itemId: uuidv7(), wishId: null, removed: true }));
      }}
    />
  );
}

function WantReleaseToggle({
  releaseId,
  label,
  initialItemId,
  wishId,
  removed,
  onShown,
  onRemoved,
}: {
  releaseId: string;
  label: string;
  initialItemId: string;
  wishId: string | null;
  removed: boolean;
  onShown: (wishId: string | null) => void;
  onRemoved: () => void;
}) {
  const [state, action, pending] = useActionState(addKeepingId, { status: "idle", message: null, itemId: initialItemId, wishId });
  const [removing, startRemoving] = useTransition();
  const [failure, setFailure] = useState<string | null>(null);
  const wanted = state.wishId;
  useEffect(() => onShown(wanted), [wanted, onShown]);
  if (wanted) {
    return (
      <div className="flex flex-col items-end gap-1">
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-primary-text"
            aria-pressed="true"
            aria-disabled={removing || undefined}
            aria-label={`On your wishlist: ${label}. Press to remove it`}
            data-want-edition="wanted"
            onClick={() => {
              if (removing) return;
              setFailure(null);
              startRemoving(async () => {
                try {
                  const result = await removeWishNow(wanted);
                  if (result.status === "removed" || result.status === "already") onRemoved();
                  else setFailure(result.message);
                } catch {
                  setFailure("We couldn't confirm the wish was removed. Try again.");
                }
              });
            }}
          >
            {removing ? <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <Heart aria-hidden="true" className="fill-current" />}
            {removing ? "Removing…" : "On your wishlist"}
          </Button>
          <Link href={wishHref(wanted)} className="inline-flex min-h-6 min-w-6 items-center px-1 text-xs text-primary-text underline underline-offset-4" aria-label={`View or edit your wish for ${label}`}>
            Edit
          </Link>
        </div>
        <span role="status" aria-live="polite" className="text-right text-xs text-muted-foreground">
          {state.status === "added" ? "Added to your wishlist" : null}
        </span>
        <span role="alert" aria-live="assertive" className="text-right text-xs text-destructive">
          {failure}
        </span>
      </div>
    );
  }
  return (
    <form
      action={addWishFromForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col items-end gap-1"
    >
      <input type="hidden" name="item_id" value={state.itemId} />
      <input type="hidden" name="level" value="release" />
      <input type="hidden" name="release_id" value={releaseId} />
      <Button type="submit" variant="outline" size="sm" aria-pressed="false" aria-disabled={pending || undefined} aria-label={`Want this edition: ${label}`} data-want-edition="">
        <Heart aria-hidden="true" />
        {pending ? "Adding…" : "Want this edition"}
      </Button>
      <span role="status" aria-live="polite" className="text-right text-xs text-muted-foreground">
        {removed ? "Removed from your wishlist" : null}
      </span>
      <span role="alert" aria-live="assertive" className="text-right text-xs text-destructive">
        {state.status === "error" || state.status === "signed_out" ? state.message : null}
      </span>
    </form>
  );
}

/** Edits an entry's target, priority, minimum and note. W1 checks every change again. */
export function EditWishForm({
  wishId,
  gameId,
  platforms,
  regions,
  releases,
  initial,
  canChangeTarget,
}: {
  wishId: string;
  gameId: string;
  platforms: PlatformChoice[];
  regions: RegionChoice[];
  releases: ReleaseChoice[];
  initial: { level: WishlistLevel; platformId: string | null; regionCode: string | null; releaseId: string | null; priority: number; completeness: string | null; note: string | null };
  canChangeTarget: boolean;
}) {
  const [state, action, pending] = useActionState<EditWishState, FormData>(updateWish, { status: "idle", message: null });
  return (
    <form
      id="edit-wish"
      action={action}
      onSubmit={(event) => {
        if (pending) event.preventDefault();
      }}
      className="flex flex-col gap-4"
    >
      <input type="hidden" name="wish_id" value={wishId} />
      {canChangeTarget ? (
        <WishTargetFields gameId={gameId} platforms={platforms} regions={regions} releases={releases} initial={initial} />
      ) : (
        <>
          {/* The game left the catalog: its target can't change, only the details. */}
          <input type="hidden" name="game_id" value={gameId} />
          <input type="hidden" name="level" value={initial.level} />
          {initial.platformId ? <input type="hidden" name="platform_id" value={initial.platformId} /> : null}
          {initial.regionCode ? <input type="hidden" name="region_code" value={initial.regionCode} /> : null}
          {initial.releaseId ? <input type="hidden" name="release_id" value={initial.releaseId} /> : null}
        </>
      )}
      <WishDetailFields initial={initial} />
      <div>
        <Button type="submit" size="lg" className="h-10 px-4" aria-disabled={pending || undefined}>
          {pending ? "Saving…" : "Save changes"}
        </Button>
      </div>
      <div role="status" aria-live="polite" aria-atomic="true">
        {state.status === "saved" || state.status === "unchanged" ? (
          <p className="flex items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2.5 text-sm font-medium">
            <CircleCheck aria-hidden="true" className="size-4 shrink-0 text-primary-text" />
            {state.message}
          </p>
        ) : null}
      </div>
      <div role="alert" aria-live="assertive">
        {state.status === "error" || state.status === "signed_out" ? <ErrorMessage message={state.message} signedOut={state.status === "signed_out"} /> : null}
      </div>
    </form>
  );
}

/**
 * Removes one entry, after a confirmation that names it: a disclosure, so opening it is
 * the first step and the button inside the second. Works without JavaScript: success is
 * a redirect back to the wishlist as the collector left it.
 */
export function RemoveWishForm({ wishId, name, back, compact = false }: { wishId: string; name: string; back: WishlistParams; compact?: boolean }) {
  const [state, action, pending] = useActionState(removeWish, { status: "idle", message: null });
  const backFields = [...new URLSearchParams(wishlistQuery(back)).entries()];
  const descriptionId = `remove-wish-${wishId}`;
  return (
    <details className={compact ? "group" : "rounded-lg border"}>
      <summary
        className={
          compact
            ? "inline-flex min-h-9 cursor-pointer items-center gap-1.5 rounded-lg px-2 text-sm font-medium text-destructive outline-none select-none hover:bg-destructive/10 focus-visible:ring-3 focus-visible:ring-ring"
            : "flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium text-destructive outline-none select-none focus-visible:ring-3 focus-visible:ring-ring"
        }
      >
        <Trash2 aria-hidden="true" className="size-4" />
        Remove<span className="sr-only"> {name} from your wishlist</span>
      </summary>
      <form
        action={action}
        onSubmit={(event) => {
          if (pending) event.preventDefault();
        }}
        className={compact ? "mt-2 flex flex-col gap-2 rounded-lg border p-3" : "flex flex-col gap-3 border-t p-3"}
      >
        <input type="hidden" name="wish_id" value={wishId} />
        {backFields.map(([field, value]) => (
          <input key={field} type="hidden" name={field} value={value} />
        ))}
        <p id={descriptionId} className="text-sm">
          This removes <strong className="font-semibold">{name}</strong> from your wishlist, with its note. Your collection isn&apos;t changed.
        </p>
        <div>
          <Button type="submit" variant="destructive" size="lg" className="h-9 px-3" aria-describedby={descriptionId} aria-disabled={pending || undefined}>
            {pending ? "Removing…" : "Remove from wishlist"}
          </Button>
        </div>
        <div role="alert" aria-live="assertive">
          {state.status === "error" ? <ErrorMessage message={state.message} /> : null}
        </div>
      </form>
    </details>
  );
}
