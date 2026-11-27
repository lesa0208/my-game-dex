"use client";

import { ArrowRightLeft, CircleAlert, Link2 } from "lucide-react";
import { startTransition, useActionState, useId } from "react";

import { Button } from "@/components/ui/button";
import { moveCopy, moveCopyFromForm } from "@/features/collection/actions";
import { type CollectionParams, collectionQuery } from "@/features/collection/list-params";
import type { ExpectedCopy } from "@/features/collection/types";

/**
 * The last step of moving or identifying a copy: confirms it, naming both. Works without
 * JavaScript: success redirects to the copy's page.
 *
 * 4B-1c: the database decided what this is (get_my_move_target): identifying an unidentified
 * copy within its game ("link"), or a move ("move"), which needs the owner's explicit
 * confirmation when it changes the game. The copy and release as shown are sent back, and the
 * database refuses either if it changed meanwhile. A recorded region or edition the release
 * contradicts is never replaced: the form says so and offers no button.
 */
export function MoveCopyForm({
  itemId,
  releaseId,
  from,
  to,
  back,
  op,
  expectedCopy,
  expectedRevision,
  otherGame,
  conflicts,
}: {
  itemId: string;
  releaseId: string;
  from: string;
  to: string;
  back: CollectionParams;
  op: "link" | "move";
  expectedCopy: ExpectedCopy;
  expectedRevision: number;
  otherGame: boolean;
  conflicts: ("region" | "edition")[];
}) {
  const [state, action, pending] = useActionState(moveCopy, { status: "idle", message: null });
  const backFields = [...new URLSearchParams(collectionQuery(back)).entries()];
  const confirmId = useId();
  const identify = op === "link";
  const conflictText = conflicts.length === 2 ? "region and edition" : conflicts[0];
  return (
    <form
      id="move-copy"
      action={moveCopyFromForm}
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
      className="flex flex-col gap-3 rounded-lg border border-primary/40 bg-primary/5 p-3"
      data-move-op={op}
    >
      <input type="hidden" name="item_id" value={itemId} />
      <input type="hidden" name="release_id" value={releaseId} />
      <input type="hidden" name="op" value={op} />
      <input type="hidden" name="expected_copy" value={JSON.stringify(expectedCopy)} />
      <input type="hidden" name="expected_revision" value={String(expectedRevision)} />
      {backFields.map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <h3 className="text-sm font-semibold">{identify ? "Confirm the release" : "Confirm the move"}</h3>
      <dl id="move-copy-description" className="grid gap-x-4 gap-y-2 text-sm sm:grid-cols-[minmax(0,6rem)_minmax(0,1fr)]">
        <dt className="text-muted-foreground">{identify ? "Your copy" : "From"}</dt>
        <dd className="break-words">{from}</dd>
        <dt className="text-muted-foreground">{identify ? "Is" : "To"}</dt>
        <dd className="font-medium break-words">{to}</dd>
      </dl>
      {conflicts.length ? (
        <p className="flex gap-2 rounded-lg border border-amber-300/30 bg-amber-300/10 px-3 py-2.5 text-sm" data-move-conflict={conflicts.join(",")}>
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          <span>
            The {conflictText} you recorded for this copy doesn&apos;t match this release, so it can&apos;t be {identify ? "linked" : "moved"} to it. If your record is wrong, fix it under
            &ldquo;Change the region or edition&rdquo; first.
          </span>
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Your copy keeps its conditions, private details and every piece you recorded. Pieces the new release doesn&apos;t list are kept as no longer listed, until you remove them.
          </p>
          {otherGame ? (
            <label htmlFor={confirmId} className="flex min-h-11 items-start gap-2 text-sm">
              <input id={confirmId} type="checkbox" name="confirm_other_game" required className="mt-1 size-4" data-move-confirm-other-game="" />
              <span>Yes, my copy is this other game. Move it there.</span>
            </label>
          ) : null}
          <div>
            <Button type="submit" size="lg" className="h-10 px-4" aria-describedby="move-copy-description" aria-disabled={pending || undefined}>
              {identify ? <Link2 aria-hidden="true" /> : <ArrowRightLeft aria-hidden="true" />}
              {pending ? (identify ? "Linking…" : "Moving…") : identify ? "Link to this release" : "Move this copy"}
            </Button>
          </div>
        </>
      )}
      <div role="alert" aria-live="assertive">
        {state.status === "error" ? (
          <p className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {state.message}
          </p>
        ) : null}
      </div>
    </form>
  );
}
