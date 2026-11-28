"use client";

import { CircleAlert, Plus, Trash2, TriangleAlert } from "lucide-react";
import { useActionState, useId, useState } from "react";

import { Field, selectClassName } from "@/components/collection/copy-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EDITION_KIND_OPTIONS, EDITION_NAME_SUGGESTIONS } from "@/features/collection/details";
import {
  addAnotherPrivateCopy,
  changePrivateCopyClaim,
  changePrivateGame,
  type PrivateGameFormState,
  removePrivateGameFromForm,
} from "@/features/collection/private-game-actions";

// M19 Phase 1: the forms on a private game's copy page. Each works without JavaScript (success
// is a redirect), and ignores a second submission while the first is on its way.

const IDLE: PrivateGameFormState = { status: "idle", message: null };

function Problem({ state }: { state: PrivateGameFormState }) {
  return (
    <div role="alert" aria-live="assertive">
      {state.status === "error" ? (
        <p className="flex gap-2 rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm text-destructive">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {state.message}
        </p>
      ) : null}
    </div>
  );
}

function Back({ back }: { back: [string, string][] }) {
  return back.map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />);
}

/**
 * The game's title and platform. Choosing another platform shows how many copies move with
 * it and asks the owner to confirm, ticking a box that sends that number; the database moves
 * them only if it is still exactly how many there are, so a request without the confirmation
 * (or with a stale count) moves nothing. A rename alone needs none.
 */
export function PrivateGameForm({
  itemId,
  privateGameId,
  title,
  platformId,
  platforms,
  copies,
  back,
}: {
  itemId: string;
  privateGameId: string;
  title: string;
  platformId: string;
  platforms: { id: string; name: string }[];
  copies: number;
  back: [string, string][];
}) {
  const [state, action, pending] = useActionState(changePrivateGame, IDLE);
  const [platform, setPlatform] = useState(state.sent?.platformId ?? platformId);
  const id = useId();
  const moving = platform !== platformId;
  const destination = platforms.find((p) => p.id === platform)?.name ?? "the new platform";
  const which = copies === 1 ? "your only copy" : `all ${copies} of your copies`;
  return (
    <form action={action} onSubmit={(event) => pending && event.preventDefault()} className="flex flex-col gap-3">
      <input type="hidden" name="item_id" value={itemId} />
      <input type="hidden" name="private_game_id" value={privateGameId} />
      <Back back={back} />
      <div className="grid gap-3 sm:grid-cols-2">
        <Field id={`${id}-title`} label="Game title">
          <Input id={`${id}-title`} name="title" required maxLength={200} autoComplete="off" defaultValue={state.sent?.title ?? title} className="h-10" />
        </Field>
        <Field id={`${id}-platform`} label="Physical platform">
          <select
            id={`${id}-platform`}
            name="platform_id"
            required
            value={platform}
            onChange={(event) => setPlatform(event.target.value)}
            aria-describedby={moving ? `${id}-move` : undefined}
            className={selectClassName}
          >
            {platforms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {moving ? (
        <div id={`${id}-move`} data-platform-move className="flex flex-col gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-sm">
          <p className="flex gap-2 font-medium">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            <span>
              Moving this game to {destination} moves {which} of it to the {destination} shelf.
            </span>
          </p>
          <p className="text-muted-foreground">
            {copies === 1 ? "It keeps" : "Each keeps"} its condition, completeness, region, edition, purchase details and notes, and {copies === 1 ? "its" : "each copy's"} private history records the move.
          </p>
          {/* Keyed by the count: if the page comes back with another number, the box starts unticked. */}
          <label key={copies} className="flex min-h-10 items-center gap-2 font-medium">
            <input type="checkbox" name="confirm_copies" value={copies} required className="size-4" />
            {copies === 1 ? `Move the copy to ${destination}` : `Move all ${copies} copies to ${destination}`}
          </label>
        </div>
      ) : null}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" size="lg" className="h-10" aria-disabled={pending || undefined}>
          {pending ? "Saving…" : moving ? "Save and move" : "Save"}
        </Button>
        {moving ? null : (
          <p className="text-xs text-muted-foreground">
            {copies > 1 ? `A new title applies to all ${copies} of your copies of this game.` : "A new title applies to this game and any copies you add of it."}
          </p>
        )}
      </div>
      <Problem state={state} />
    </form>
  );
}

/** What the owner knows about this one copy: its region and edition, each "not sure" if unknown. */
export function PrivateCopyClaimForm({
  itemId,
  regions,
  values,
  back,
}: {
  itemId: string;
  regions: { code: string; label: string }[];
  values: { region: string | null; editionKind: string | null; editionName: string | null };
  back: [string, string][];
}) {
  const [state, action, pending] = useActionState(changePrivateCopyClaim, IDLE);
  const id = useId();
  return (
    <form action={action} onSubmit={(event) => pending && event.preventDefault()} className="flex flex-col gap-3">
      <input type="hidden" name="item_id" value={itemId} />
      <Back back={back} />
      <div className="grid gap-3 sm:grid-cols-3">
        <Field id={`${id}-region`} label="Region">
          <select id={`${id}-region`} name="region" defaultValue={values.region ?? ""} className={selectClassName}>
            <option value="">Not sure</option>
            {regions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </Field>
        <Field id={`${id}-edition-name`} label="Edition name">
          <Input
            id={`${id}-edition-name`}
            name="edition_name"
            maxLength={80}
            defaultValue={values.editionName ?? ""}
            list={`${id}-edition-names`}
            placeholder="Not sure"
            autoComplete="off"
            className="h-10"
          />
        </Field>
        <Field id={`${id}-edition-kind`} label="Edition type">
          <select id={`${id}-edition-kind`} name="edition_kind" defaultValue={values.editionKind ?? ""} className={selectClassName}>
            <option value="">Not sure</option>
            {EDITION_KIND_OPTIONS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <datalist id={`${id}-edition-names`}>
        {EDITION_NAME_SUGGESTIONS.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <Button type="submit" size="lg" className="h-10" aria-disabled={pending || undefined}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <p className="text-xs text-muted-foreground">Only this copy changes. The change is kept in its private history.</p>
      </div>
      <Problem state={state} />
    </form>
  );
}

/** Adds another copy of the game, then opens it to fill in. */
export function AddAnotherPrivateCopyForm({ itemId, fromItem, privateGameId, back }: { itemId: string; fromItem: string; privateGameId: string; back: [string, string][] }) {
  const [state, action, pending] = useActionState(addAnotherPrivateCopy, IDLE);
  return (
    <form action={action} onSubmit={(event) => pending && event.preventDefault()} className="flex flex-col gap-2">
      <input type="hidden" name="item_id" value={itemId} />
      <input type="hidden" name="from_item" value={fromItem} />
      <input type="hidden" name="private_game_id" value={privateGameId} />
      <Back back={back} />
      <div>
        <Button type="submit" variant="secondary" size="lg" className="h-10" aria-disabled={pending || undefined}>
          <Plus aria-hidden="true" />
          {pending ? "Adding…" : "Add another copy of this game"}
        </Button>
      </div>
      <Problem state={state} />
    </form>
  );
}

/** Removes the game and every copy of it, after an explicit confirmation. */
export function RemovePrivateGameForm({ privateGameId, title, copies, back }: { privateGameId: string; title: string; copies: number; back: [string, string][] }) {
  const [state, action, pending] = useActionState(removePrivateGameFromForm, IDLE);
  const id = useId();
  return (
    <details className="rounded-lg border">
      <summary className="flex min-h-10 cursor-pointer items-center gap-2 rounded-lg px-3 text-sm font-medium text-destructive outline-none select-none focus-visible:ring-3 focus-visible:ring-ring">
        <Trash2 aria-hidden="true" className="size-4" />
        Remove this game and all {copies} copies
      </summary>
      <form action={action} onSubmit={(event) => pending && event.preventDefault()} className="flex flex-col gap-3 border-t p-3">
        <input type="hidden" name="private_game_id" value={privateGameId} />
        <Back back={back} />
        <p id={`${id}-description`} className="text-sm">
          This removes the private game <strong className="font-semibold">{title}</strong> and all {copies} of your copies of it, with everything you recorded for them. You
          can&apos;t undo this.
        </p>
        <label className="flex min-h-10 items-center gap-2 text-sm">
          <input type="checkbox" name="confirm" value="yes" required className="size-4" />
          Remove the game and every copy of it
        </label>
        <div>
          <Button type="submit" variant="destructive" size="lg" className="h-10 px-4" aria-describedby={`${id}-description`} aria-disabled={pending || undefined}>
            {pending ? "Removing…" : "Remove the game"}
          </Button>
        </div>
        <Problem state={state} />
      </form>
    </details>
  );
}
