"use client";

import { CircleAlert, Plus } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useRef } from "react";

import { AddedConfirmation, addedMessage, type AddedPlatform, NextGameSearch } from "@/components/collection/added-next";
import { AddCopyFields } from "@/components/collection/add-copy-fields";
import { Button } from "@/components/ui/button";
import { addCopy, addCopyFromForm, type AddCopyState } from "@/features/collection/actions";
import { keepingIdOnFailure } from "@/features/collection/retry";

type Component = { kind: string; label: string; quantity: number };

function countText(count: number | null) {
  if (count === null) return null;
  if (count === 0) return "Not in your collection yet";
  return `You have ${count} ${count === 1 ? "copy" : "copies"} of this release`;
}

const addCopyFromPage = keepingIdOnFailure(addCopy);

/**
 * The add action for one release: completeness and overall condition, the rest collapsed (UX-3).
 *
 * The copy's id comes from the server render and is reused for any repeat of the same
 * submission, so a double click or retry can't add two copies. With JavaScript the
 * submit handler runs the action itself: a second submit while one is in flight is
 * ignored, and a refusal keeps what was typed (React's automatic form reset is only
 * for native submissions). The form is cleared after an addition.
 *
 * Without JavaScript (or before it loads) the form posts to the same server action and
 * the copy is added, but the page rendered afterwards shows no message: Next.js
 * renders it by resuming the prerendered shell, and React's resume can't carry an
 * action's result. JavaScript is required for the form's feedback.
 */
export function AddCopyForm({
  releaseId,
  initialItemId,
  initialCount,
  defaultCurrency,
  currencies,
  maxDate,
  mediumLabel,
  components,
  platform = null,
}: {
  /** The release's platform, for the shelf link and the next game's search after an addition. */
  platform?: AddedPlatform;
  releaseId: string;
  initialItemId: string;
  initialCount: number | null;
  defaultCurrency: string | null;
  currencies: { code: string; name: string }[];
  maxDate: string;
  mediumLabel: string;
  components: Component[];
}) {
  const initial: AddCopyState = { status: "idle", message: null, itemId: initialItemId, count: initialCount };
  const [state, action, pending] = useActionState(addCopyFromPage, initial);
  const form = useRef<HTMLFormElement>(null);

  const added = state.status === "added" || state.status === "already_added";
  useEffect(() => {
    if (added) form.current?.reset();
  }, [added, state]);

  const message = added ? addedMessage(state.message, state.count, "release") : null;
  return (
    <div className="flex flex-col gap-3">
      <form
        ref={form}
        action={addCopyFromForm}
        onSubmit={(event) => {
          event.preventDefault();
          if (pending) return;
          const data = new FormData(event.currentTarget);
          startTransition(() => action(data));
        }}
        className="flex flex-col gap-4"
        aria-describedby="add-copy-count"
      >
        <input type="hidden" name="item_id" value={state.itemId} />
        <input type="hidden" name="release_id" value={releaseId} />
        <input type="hidden" name="components" value={JSON.stringify(components.map(({ kind, label }) => ({ kind, label })))} />

        <AddCopyFields mediumLabel={mediumLabel} pieces={components} currencies={currencies} defaultCurrency={defaultCurrency} maxDate={maxDate} />

        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <Button type="submit" size="lg" className="h-10" aria-disabled={pending || undefined}>
            <Plus aria-hidden="true" />
            {pending ? "Adding…" : added ? "Add another copy" : "Add to collection"}
          </Button>
          <p id="add-copy-count" className="text-sm text-muted-foreground">
            {countText(state.count)}
          </p>
        </div>

        <div role="status" aria-live="polite" aria-atomic="true">
          {message ? <AddedConfirmation message={message} platform={platform} /> : null}
        </div>
        <div role="alert" aria-live="assertive">
          {state.status === "error" || state.status === "signed_out" ? (
            <p className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
              <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
              <span>
                {state.message}
                {state.status === "signed_out" ? (
                  <>
                    {" "}
                    <Link href="/sign-in" className="underline underline-offset-4">
                      Sign in
                    </Link>
                  </>
                ) : null}
              </span>
            </p>
          ) : null}
        </div>
      </form>
      {added ? <NextGameSearch platform={platform} /> : null}
    </div>
  );
}
