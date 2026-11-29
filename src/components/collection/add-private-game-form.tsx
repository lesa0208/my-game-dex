"use client";

import { CircleAlert, Globe, Lock, Plus } from "lucide-react";
import Link from "next/link";
import { startTransition, useActionState, useId, useState } from "react";

import { CopyFields, EMPTY_COPY, Field, selectClassName } from "@/components/collection/copy-fields";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { EDITION_KIND_OPTIONS, EDITION_NAME_SUGGESTIONS } from "@/features/collection/details";
import { addPrivateGameFromForm, type AddPrivateGameState } from "@/features/collection/private-game-actions";

/**
 * M19 Phase 1: "Add a Private Game", for a game the catalog doesn't have. The title and the
 * physical platform are required; region, edition and the copy's details are optional, as on
 * every copy. It's added to the collector's own collection at once and only they can see it:
 * nothing goes to the catalog or to anyone for review.
 *
 * The copy's id comes from the server render and is reused for a repeat of the same
 * submission, so a double click or retry can't add two copies. If the collector already has a
 * private game with this title on this platform, nothing is added and they can add another
 * copy of it instead.
 */
export function AddPrivateGameForm({
  initialItemId,
  initialTitle,
  initialPlatform,
  platforms,
  regions,
  defaultCurrency,
  currencies,
  maxDate,
  wikidata = null,
}: {
  /**
   * M19 Phase 2: the Wikidata item chosen in "Search other sources", whose title filled in the
   * form; recorded with the game when it's added. `clearHref` drops it, keeping the title.
   */
  wikidata?: { id: string; clearHref: string } | null;
  initialItemId: string;
  initialTitle: string;
  /** A platform's id to start with (from the search that found nothing), or "". */
  initialPlatform: string;
  platforms: { id: string; name: string }[];
  regions: { code: string; label: string }[];
  defaultCurrency: string | null;
  currencies: { code: string; name: string }[];
  maxDate: string;
}) {
  const initial: AddPrivateGameState = { status: "idle", message: null, itemId: initialItemId, existingId: null };
  const [state, action, pending] = useActionState(addPrivateGameFromForm, initial);
  const [title, setTitle] = useState(initialTitle);
  const [platform, setPlatform] = useState(initialPlatform);
  const id = useId();
  const platformName = platforms.find((p) => p.id === platform)?.name ?? "this platform";
  // The "already have it" answer belongs to the title and platform it was given for.
  const [answered, setAnswered] = useState<{ title: string; platform: string } | null>(null);
  const existing = state.status === "existing" && answered && answered.title === title && answered.platform === platform ? state.existingId : null;

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        if (pending) return;
        const submitter = (event.nativeEvent as SubmitEvent).submitter;
        const data = new FormData(event.currentTarget, submitter instanceof HTMLButtonElement ? submitter : null);
        setAnswered({ title, platform });
        startTransition(() => action(data));
      }}
      id="add-private-game"
      aria-label="Add a Private Game"
      className="flex scroll-mt-20 flex-col gap-5"
    >
      <input type="hidden" name="item_id" value={state.itemId} />
      {wikidata ? (
        <div className="flex flex-col gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 py-2.5 text-sm sm:flex-row sm:items-center sm:justify-between" data-wikidata-prefill={wikidata.id}>
          <input type="hidden" name="wikidata_id" value={wikidata.id} />
          <p className="flex gap-2">
            <Globe aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            <span>
              <span className="font-medium">Filled in from Wikidata</span> (
              <a href={`https://www.wikidata.org/wiki/${wikidata.id}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">
                {wikidata.id}
                <span className="sr-only"> (opens in a new tab)</span>
              </a>
              ). Change anything you like. Only the item&apos;s id is kept with your game, to match it to the catalog later.
            </span>
          </p>
          <Link href={wikidata.clearHref} className="inline-flex min-h-10 shrink-0 items-center rounded-lg text-primary-text underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring">
            Don&apos;t use Wikidata
          </Link>
        </div>
      ) : null}

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-semibold">The game</legend>
        <Field id={`${id}-title`} label="Game title" hint="As it's printed on your copy.">
          <Input
            id={`${id}-title`}
            name="title"
            required
            maxLength={200}
            autoComplete="off"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            className="h-10"
            aria-describedby={`${id}-title-hint`}
          />
        </Field>
        <Field id={`${id}-platform`} label="Physical platform">
          <select
            id={`${id}-platform`}
            name="platform_id"
            required
            value={platform}
            onChange={(event) => setPlatform(event.target.value)}
            className={selectClassName}
          >
            <option value="" disabled>
              Choose a platform
            </option>
            {platforms.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-sm font-semibold">
          Your copy <span className="font-normal text-muted-foreground">(optional)</span>
        </legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <Field id={`${id}-region`} label="Region">
            <select id={`${id}-region`} name="region" defaultValue="" className={selectClassName}>
              <option value="">Not sure</option>
              {regions.map((r) => (
                <option key={r.code} value={r.code}>
                  {r.label}
                </option>
              ))}
            </select>
          </Field>
          <Field id={`${id}-edition-name`} label="Edition name">
            <Input id={`${id}-edition-name`} name="edition_name" maxLength={80} list={`${id}-edition-names`} placeholder="Platinum, Greatest Hits…" autoComplete="off" className="h-10" />
          </Field>
          <Field id={`${id}-edition-kind`} label="Edition type">
            <select id={`${id}-edition-kind`} name="edition_kind" defaultValue="" className={selectClassName}>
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
      </fieldset>

      <details className="rounded-lg border">
        <summary className="flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-sm font-medium outline-none select-none focus-visible:ring-3 focus-visible:ring-ring">
          Condition, purchase and notes <span className="ml-1 font-normal text-muted-foreground">(optional)</span>
        </summary>
        <div className="flex flex-col gap-5 border-t p-3">
          <CopyFields values={{ ...EMPTY_COPY, currency: defaultCurrency }} mediumLabel="Game" pieces={[]} currencies={currencies} maxDate={maxDate} />
        </div>
      </details>

      <p className="flex gap-2 rounded-lg border bg-card px-3 py-2.5 text-sm text-muted-foreground">
        <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        <span>
          <span className="font-medium text-foreground">Only you can see this game.</span> It isn&apos;t added to the catalog and nobody reviews it. It goes on your shelf with a plain
          cartridge, disc or case for its platform, never artwork.
        </span>
      </p>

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

      <div role="status" aria-live="polite">
        {existing ? (
          <div className="flex flex-col gap-3 rounded-lg border border-primary/40 bg-primary/10 p-3 text-sm" data-private-game-exists="">
            <p>
              <span className="font-medium">You already have “{title.trim()}” on {platformName}</span> as a private game. Nothing was added.
            </p>
            <input type="hidden" name="private_game_id" value={existing} />
            <div className="flex flex-wrap gap-2">
              <Button type="submit" name="mode" value="copy" size="lg" className="h-10" aria-disabled={pending || undefined}>
                <Plus aria-hidden="true" />
                {pending ? "Adding…" : "Add another copy of it"}
              </Button>
              <Button asChild variant="ghost" size="lg" className="h-10">
                <Link href={`/collection?status=private&q=${encodeURIComponent(title.trim().slice(0, 100))}`}>See it in your collection</Link>
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {existing ? null : (
        <div>
          <Button type="submit" size="lg" className="h-10" aria-disabled={pending || undefined}>
            <Plus aria-hidden="true" />
            {pending ? "Adding…" : "Add a Private Game"}
          </Button>
        </div>
      )}
    </form>
  );
}
