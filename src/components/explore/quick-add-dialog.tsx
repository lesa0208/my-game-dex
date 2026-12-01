"use client";

import { Check, CircleAlert, Gamepad2, Library, Loader2, Plus, Search } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { startTransition, useActionState, useEffect, useId, useState } from "react";

import { AddCopyFields } from "@/components/collection/add-copy-fields";
import { selectClassName } from "@/components/collection/copy-fields";
import { ConsoleArt } from "@/components/shelf/console-art";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { coverFitsPlatform } from "@/features/catalog/provider-images";
import { addCopy, type AddCopyState } from "@/features/collection/actions";
import { addClaim } from "@/features/collection/claim-actions";
import { EDITION_KIND_OPTIONS, EDITION_NAME_SUGGESTIONS, NOT_RECORDED } from "@/features/collection/details";
import { loadQuickAdd, type QuickAddOptions } from "@/features/collection/quick-add";
import { keepingIdOnFailure } from "@/features/collection/retry";
import { uuidv7 } from "@/features/collection/uuid";
import { consoleFor } from "@/features/shelf/copies";
import { cn } from "@/lib/utils";

const UNSURE = "";
const NO_RELEASE = "";

/** A verified release when the collector picked one, otherwise an unidentified copy (M12a). */
const submit = keepingIdOnFailure(async (state: AddCopyState, formData: FormData) =>
  formData.get("release_id") ? addCopy(state, formData) : addClaim(state, formData),
);

type Ready = Extract<QuickAddOptions, { status: "ready" }>;

/**
 * M17a: adding a copy straight from an Explore result or the game page. UX-3: the game's
 * platforms only (preset from the page's platform, or the only one), then region and edition
 * only where the catalog's published releases offer a choice, completeness and overall
 * condition, and the rest under "Additional details". A platform or region the catalog doesn't
 * list is added step by step. Nothing is added until they press Add.
 *
 * The options are read when it opens (loadQuickAdd); the addition goes through the
 * existing addCopy and addClaim actions, with a UUIDv7 made here as their idempotency
 * key, so a double click or retry can't add two copies.
 */
export function QuickAddDialog({
  open,
  onOpenChange,
  game,
  presetPlatform,
  onAdded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  game: { slug: string; title: string };
  presetPlatform: string | null;
  onAdded: (copies: number | null, platform: string | null) => void;
}) {
  const [options, setOptions] = useState<QuickAddOptions | null>(null);

  useEffect(() => {
    if (!open || options) return;
    let live = true;
    loadQuickAdd(game.slug)
      .then((loaded) => live && setOptions(loaded))
      .catch(() => live && setOptions({ status: "unavailable" }));
    return () => {
      live = false;
    };
  }, [open, options, game.slug]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={`Add ${game.title}`} description="Add your physical copy to your collection." data-quick-add="">
        {!options ? (
          <p className="flex items-center gap-2 py-6 text-sm text-muted-foreground" role="status">
            <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
            Loading…
          </p>
        ) : options.status === "ready" ? (
          <QuickAddForm options={options} presetPlatform={presetPlatform} onAdded={onAdded} onDone={() => onOpenChange(false)} />
        ) : (
          <p className="flex gap-2 py-4 text-sm">
            <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
            {options.status === "signed_out"
              ? "Sign in to add copies to your collection."
              : options.status === "needs_handle"
                ? "Choose your handle to start your collection."
                : options.status === "inactive"
                  ? "Your account can't add copies right now."
                  : "Adding isn't available right now. Try again later."}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Chip({ name, value, checked, onChange, children }: { name: string; value: string; checked: boolean; onChange: (value: string) => void; children: React.ReactNode }) {
  return (
    <label
      className={cn(
        "relative flex min-h-10 cursor-pointer items-center rounded-lg border px-3 text-sm transition-colors has-focus-visible:ring-3 has-focus-visible:ring-ring motion-reduce:transition-none",
        checked ? "border-primary bg-primary/15 font-medium text-foreground" : "border-white/12 text-muted-foreground hover:border-white/25 hover:text-foreground",
      )}
    >
      <input type="radio" name={name} value={value} checked={checked} onChange={() => onChange(value)} className="sr-only" />
      {checked ? <Check aria-hidden="true" className="mr-1.5 size-4 text-primary-text" /> : null}
      {children}
    </label>
  );
}

function QuickAddForm({ options, presetPlatform, onAdded, onDone }: { options: Ready; presetPlatform: string | null; onAdded: (copies: number | null, platform: string | null) => void; onDone: () => void }) {
  const id = useId();
  // The page's platform (a platform page, a filtered search, the game page's own platform), or
  // the game's only one. Otherwise the collector chooses.
  const firstPlatform = options.platforms.find((p) => p.slug === presetPlatform)?.slug ?? (options.platforms.length === 1 ? options.platforms[0].slug : null);
  const [platform, setPlatform] = useState<string | null>(firstPlatform);
  const [regionChoice, setRegionChoice] = useState<string | null>(null);
  const [editionChoice, setEditionChoice] = useState<string | null>(null);
  const [ownRegion, setOwnRegion] = useState<string>(UNSURE);
  const [coverFailed, setCoverFailed] = useState(false);
  const [state, action, pending] = useActionState(submit, { status: "idle", message: null, itemId: uuidv7(), count: options.copies });
  const platformInfo = options.platforms.find((p) => p.slug === platform) ?? null;

  // UX-3: regions and editions come only from the catalog's published releases for the platform,
  // never from where the console was sold. One region is chosen for the collector; none, and the
  // copy is added without one. Editions are the releases that can take an exact copy now
  // (4B-1c); one is chosen when it's the only one where the region is known, and "Not sure, or
  // not listed" always adds the copy without a release (M12a).
  const onPlatform = options.releases.filter((r) => r.platform === platform);
  const regions = [...new Map(onPlatform.filter((r) => r.region.code !== "unknown").map((r) => [r.region.code, r.region])).values()];
  const region = regions.length === 1 ? regions[0].code : regions.some((r) => r.code === regionChoice) ? (regionChoice ?? UNSURE) : UNSURE;
  const editions = onPlatform.filter((r) => r.exactCopy && (region === UNSURE || r.region.code === region || r.region.code === "unknown"));
  const onlyEdition = editions.length === 1 && (regions.length <= 1 || region !== UNSURE) ? editions[0].id : NO_RELEASE;
  const chosenId = editionChoice === NO_RELEASE || editions.some((r) => r.id === editionChoice) ? (editionChoice ?? NO_RELEASE) : onlyEdition;
  const chosen = editions.find((r) => r.id === chosenId) ?? null;
  // No release on the platform: the region is the collector's own record, in Additional details.
  const ownRegionAsked = regions.length === 0;
  const copyRegion = ownRegionAsked ? ownRegion : region;
  const regionLabel = (ownRegionAsked ? options.regions : regions).find((r) => r.code === copyRegion)?.label ?? null;
  const added = state.status === "added" || state.status === "already_added";
  const cover = options.cover && !coverFailed && coverFitsPlatform(options.cover.platformIds, platform) ? options.cover.url : null;
  const shell = platform ? consoleFor(platform) : null;

  useEffect(() => {
    if (added) onAdded(state.count, platform);
  }, [added, state, onAdded, platform]);

  if (added) {
    const where = [platformInfo?.shortName, regionLabel ?? "region not recorded"].filter(Boolean).join(" · ");
    return (
      <div className="flex flex-col gap-4" data-quick-add-done="">
        <div role="status" className="flex gap-3 rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5">
          <Check aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-emerald-400" />
          <div className="text-sm">
            <p className="font-medium">{state.status === "added" ? "Added to your collection" : "This copy was already added"}</p>
            <p className="mt-0.5 text-muted-foreground">
              {options.game.title}
              {where ? ` · ${where}` : ""}
              {chosen ? " · linked to the edition you chose" : " · not linked to a specific edition"}
            </p>
            {typeof state.count === "number" && state.count > 0 && !chosen ? (
              <p className="mt-1 text-muted-foreground">
                You have {state.count} {state.count === 1 ? "copy" : "copies"} of this game.
              </p>
            ) : null}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {platformInfo ? (
            <Button asChild variant="secondary" size="lg" className="h-10">
              <Link href={`/collection/systems/${platformInfo.slug}`}>
                <Library aria-hidden="true" />
                See it on your {platformInfo.shortName} shelf
              </Link>
            </Button>
          ) : null}
          <Button
            type="button"
            size="lg"
            className="h-10"
            onClick={() => {
              onDone();
              // Back to finding the next game: the page's search field.
              requestAnimationFrame(() => document.querySelector<HTMLInputElement>("[data-explore-search] input")?.focus());
            }}
          >
            <Search aria-hidden="true" />
            Add another game
          </Button>
        </div>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (pending || !platformInfo) return;
        const data = new FormData(event.currentTarget);
        startTransition(() => action(data));
      }}
    >
      <input type="hidden" name="item_id" value={state.itemId} />
      {chosen ? (
        <>
          <input type="hidden" name="release_id" value={chosen.id} />
          <input type="hidden" name="components" value={JSON.stringify(chosen.components)} />
        </>
      ) : (
        <>
          <input type="hidden" name="game_id" value={options.game.id} />
          <input type="hidden" name="platform_id" value={platformInfo?.id ?? ""} />
          <input type="hidden" name="region" value={copyRegion} />
        </>
      )}

      {/* The game, as the page shows it: its cover where it fits the platform, else the platform's plain shell. */}
      <div className="flex items-center gap-3" data-quick-add-game="">
        {cover ? (
          <span className="relative aspect-[264/374] w-14 shrink-0 overflow-hidden rounded-md bg-black/40 ring-1 ring-white/10" data-cover="igdb">
            <Image src={cover} unoptimized alt="" fill sizes="56px" className="object-cover" onError={() => setCoverFailed(true)} />
          </span>
        ) : (
          <span aria-hidden="true" className="flex aspect-[264/374] w-14 shrink-0 items-center justify-center rounded-md bg-white/[0.04] ring-1 ring-white/[0.06]" data-cover="none">
            {shell ? <ConsoleArt kind={shell} sizes="56px" className="h-10 w-12" /> : <Gamepad2 className="size-6 text-white/25" />}
          </span>
        )}
        <div className="min-w-0 text-sm">
          <p className="font-medium text-foreground">{options.game.title}</p>
          {platformInfo ? <p className="text-muted-foreground">{platformInfo.name}</p> : null}
          {options.copies ? (
            <p className="text-muted-foreground" data-quick-add-copies="">
              You have {options.copies} {options.copies === 1 ? "copy" : "copies"}: this adds another.
            </p>
          ) : null}
          {cover ? <p className="mt-0.5 text-[0.7rem] text-muted-foreground">Cover art: IGDB.com. General game artwork, not a specific edition.</p> : null}
        </div>
      </div>

      {options.platforms.length > 1 ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-semibold">Platform</legend>
          <div className="flex flex-wrap gap-2">
            {options.platforms.map((p) => (
              <Chip
                key={p.slug}
                name={`${id}-platform`}
                value={p.slug}
                checked={platform === p.slug}
                onChange={(value) => {
                  setPlatform(value);
                  setRegionChoice(null);
                  setEditionChoice(null);
                  setOwnRegion(UNSURE);
                }}
              >
                {p.name}
              </Chip>
            ))}
          </div>
        </fieldset>
      ) : null}

      {platform && regions.length > 1 ? (
        <fieldset className="flex flex-col gap-2" data-quick-add-regions="">
          <legend className="mb-2 text-sm font-semibold">Region</legend>
          <div className="flex flex-wrap gap-2">
            {regions.map((r) => (
              <Chip
                key={r.code}
                name={`${id}-region`}
                value={r.code}
                checked={region === r.code}
                onChange={(value) => {
                  setRegionChoice(value);
                  setEditionChoice(null);
                }}
              >
                {r.label}
              </Chip>
            ))}
            <Chip
              name={`${id}-region`}
              value={UNSURE}
              checked={region === UNSURE}
              onChange={() => {
                setRegionChoice(UNSURE);
                setEditionChoice(null);
              }}
            >
              Not sure
            </Chip>
          </div>
        </fieldset>
      ) : platform && regions.length === 1 ? (
        <p className="text-sm" data-quick-add-region="">
          <span className="font-semibold">Region</span> {regions[0].label} <span className="text-muted-foreground">· the only region in the catalog for this platform</span>
        </p>
      ) : null}

      {platform && editions.length ? (
        <fieldset className="flex flex-col gap-2" data-quick-add-editions="">
          <legend className="mb-1 text-sm font-semibold">Edition</legend>
          <p className="mb-1 text-xs text-muted-foreground">Choose one only if it matches your copy.</p>
          <div className="flex flex-col gap-2">
            {editions.map((r) => (
              <Chip key={r.id} name={`${id}-edition`} value={r.id} checked={chosenId === r.id} onChange={setEditionChoice}>
                <span>
                  {region === UNSURE && regions.length > 1 ? `${r.region.label} · ` : ""}
                  {r.label}
                </span>
              </Chip>
            ))}
            <Chip name={`${id}-edition`} value={NO_RELEASE} checked={chosenId === NO_RELEASE} onChange={setEditionChoice}>
              Not sure, or not listed
            </Chip>
          </div>
        </fieldset>
      ) : null}

      {platform ? (
        <AddCopyFields
          key={chosen?.id ?? "unlinked"}
          mediumLabel={chosen?.mediumLabel ?? "Game"}
          pieces={chosen?.components ?? []}
          currencies={options.currencies}
          defaultCurrency={options.defaultCurrency}
          maxDate={options.maxDate}
          before={
            chosen ? null : (
              <OwnRecord id={id} listed={editions.length > 0} regions={ownRegionAsked ? options.regions : null} region={ownRegion} onRegion={setOwnRegion} />
            )
          }
        />
      ) : null}

      {state.status === "error" || state.status === "signed_out" ? (
        <p role="alert" className="flex gap-2 text-sm text-destructive">
          <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          {state.message}
        </p>
      ) : null}

      <div className="sticky bottom-0 -mx-5 -mb-4 flex items-center gap-3 border-t border-white/[0.07] bg-[#16151c] px-5 py-3">
        <Button type="submit" size="lg" className="h-11 flex-1 sm:flex-none" aria-disabled={pending || !platform || undefined} disabled={!platform}>
          {pending ? <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <Plus aria-hidden="true" />}
          {pending ? "Adding…" : "Add to collection"}
        </Button>
        {!platform ? <p className="text-xs text-muted-foreground">Choose a platform first.</p> : null}
        <Link
          href={`/games/${options.game.slug}/add${platform ? `?platform=${encodeURIComponent(platform)}` : ""}`}
          className="ml-auto text-xs font-medium text-primary-text underline-offset-4 hover:underline"
          data-step-by-step=""
        >
          Step by step
        </Link>
      </div>
    </form>
  );
}

/**
 * The collector's own record of a copy that isn't one of the listed editions: its edition name
 * and type, and its region when the catalog has no release on the platform to offer one. All
 * optional, starting at not recorded.
 */
function OwnRecord({
  id,
  listed,
  regions,
  region,
  onRegion,
}: {
  id: string;
  listed: boolean;
  /** Every region, when the region is the collector's to record here; else null. */
  regions: { code: string; label: string }[] | null;
  region: string;
  onRegion: (code: string) => void;
}) {
  return (
    <fieldset className="flex flex-col gap-3" data-own-record="">
      <legend className="mb-1 text-sm font-semibold">{listed ? "Edition, if yours isn't listed" : regions ? "Region and edition" : "Edition"}</legend>
      {regions ? (
        <label className="flex flex-col gap-1.5 text-sm font-medium" data-own-region="">
          Region
          <select value={region} onChange={(event) => onRegion(event.target.value)} className={selectClassName}>
            <option value="">{NOT_RECORDED}</option>
            {regions.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
          <span className="text-xs font-normal text-muted-foreground">As printed on your copy. The catalog has no edition on this platform yet.</span>
        </label>
      ) : null}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Edition name
          <Input name="edition_name" maxLength={80} list={`${id}-edition-names`} placeholder="Platinum, Greatest Hits…" autoComplete="off" className="h-10" />
          <datalist id={`${id}-edition-names`}>
            {EDITION_NAME_SUGGESTIONS.map((name) => (
              <option key={name} value={name} />
            ))}
          </datalist>
        </label>
        <label className="flex flex-col gap-1.5 text-sm font-medium">
          Edition type
          <select name="edition_kind" defaultValue="" className={selectClassName}>
            <option value="">Not sure</option>
            {EDITION_KIND_OPTIONS.map((k) => (
              <option key={k.value} value={k.value}>
                {k.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </fieldset>
  );
}
