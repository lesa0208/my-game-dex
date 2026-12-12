import { ChevronDown, Flag, Heart, LogIn, UserRoundX } from "lucide-react";
import Link from "next/link";

import { editionText } from "@/components/catalog/release-picker";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentViewer } from "@/features/account/queries";
import { signInHref, welcomeHref } from "@/features/auth/redirect";
import { regionLabel } from "@/features/catalog/format";
import type { PickerRelease } from "@/features/catalog/types";
import { uuidv7 } from "@/features/collection/uuid";
import { getSubmissionOptions } from "@/features/submissions/queries";
import { levelOf, minimumLabel, priorityLabel, targetLine, wishCovers, WISHLIST_PATH } from "@/features/wishlist/format";
import { wishHref } from "@/features/wishlist/params";
import { getGameWishPlatforms, getMyWishlistForGame } from "@/features/wishlist/queries";

import { Disclosure } from "./disclosure";
import type { ReleaseChoice } from "./wish-fields";
import { AddWishForm, WantReleaseForm } from "./wish-forms";
import { LevelChip } from "./wish-parts";

/** A release as a choice in a form: "PAL · Collector's Edition · Red · SNS-XXXX-EUR". */
export function releaseChoices(releases: PickerRelease[]): ReleaseChoice[] {
  return releases.map((r) => ({
    id: r.id,
    group: r.platform.name,
    label: [regionLabel(r.region), editionText(r.edition), r.variantName, r.identifiers.productCode].filter(Boolean).join(" · "),
  }));
}

/** The catalog's regions a wish can name: all of them but "unknown". */
export async function wishRegions() {
  return ((await getSubmissionOptions())?.regions ?? []).filter((r) => r.code !== "unknown");
}

const SECTION = "rounded-2xl border border-white/10 bg-card p-4 sm:p-5";

/**
 * The collector's wishes for this game, on its page, and adding another: any version, a platform, a
 * platform and region, or one exact edition. Reads the session, so it streams in on its own beside the
 * public catalog. Visitors see only a way to sign in: nothing of anyone's wishlist is ever shown to them.
 *
 * V5.6: compact. Each wish is one row: its kind, what it wants, its priority and minimum completeness,
 * and View or edit (where it is changed or removed, each entry on its own). The add form, the one
 * existing AddWishForm, is folded until asked for ("Add to wishlist", or "Want another version"), also
 * from the hero (More → Wishlist options). With an edition chosen on the page, the section says whether
 * that edition is wanted: exactly, through a broader wish (named), or not at all; another edition being
 * wanted never makes it so.
 */
export async function GameWishlist({
  gameId,
  title,
  releases,
  returnPath,
  shown,
}: {
  gameId: string;
  title: string;
  releases: PickerRelease[];
  returnPath: string;
  /** The page's platform, and the edition it shows when one is chosen. */
  shown?: { platform: string | null; release: PickerRelease | null };
}) {
  const viewer = await getCurrentViewer().catch(() => null);
  const heading = (
    <h2 id="game-wishlist" tabIndex={-1} className="flex items-center gap-2 font-semibold outline-none">
      <Heart aria-hidden="true" className="size-4 text-primary-text" />
      Your wishlist
    </h2>
  );
  if (!viewer) {
    return (
      <section aria-labelledby="game-wishlist" className={SECTION} data-wishlist-state="visitor">
        {heading}
        <p className="mt-1.5 text-sm text-muted-foreground">Keep track of the games and editions you&apos;re looking for.</p>
        <Button asChild variant="outline" size="lg" className="mt-3 h-10">
          <Link href={signInHref(returnPath)}>
            <LogIn aria-hidden="true" />
            Sign in to add to your wishlist
          </Link>
        </Button>
      </section>
    );
  }
  if (!viewer.handle) {
    return (
      <section aria-labelledby="game-wishlist" className={SECTION} data-wishlist-state="no-handle">
        {heading}
        <p className="mt-1.5 text-sm">
          <Link href={welcomeHref(returnPath)} className="font-medium text-primary-text underline underline-offset-4">
            Choose your handle
          </Link>{" "}
          to start your wishlist.
        </p>
      </section>
    );
  }

  const [wishes, platforms, regions] = await Promise.all([getMyWishlistForGame(gameId), getGameWishPlatforms(gameId), wishRegions()]);
  const edition = shown?.release ?? null;
  const shownFor = { platform: shown?.platform ?? null, release: edition ? { id: edition.id, regionCode: edition.region.code } : null };
  const exact = edition ? (wishes ?? []).find((w) => w.kind === "release" && w.state === "available" && w.release?.id === edition.id) : undefined;
  const broader = edition && !exact ? (wishes ?? []).find((w) => wishCovers(w, shownFor)) : undefined;
  const state = wishes === null ? "unavailable" : wishes.length ? "entries" : "empty";
  return (
    <section aria-labelledby="game-wishlist" className={SECTION} data-wishlist-state={state}>
      {heading}
      {wishes === null ? (
        <p className="mt-1.5 text-sm text-muted-foreground">Your wishlist can&apos;t be read right now. Try again later.</p>
      ) : wishes.length === 0 ? (
        <p className="mt-1.5 text-sm text-muted-foreground">This game isn&apos;t on your wishlist.</p>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground" data-wishlist-count={wishes.length}>
          {wishes.length === 1 ? "1 wish for this game" : `${wishes.length.toLocaleString("en")} wishes for this game`}, each kept on its own.
        </p>
      )}
      {edition && wishes !== null ? (
        <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-0.5 rounded-lg border border-white/[0.07] bg-white/[0.02] px-3 py-2 text-sm" data-wishlist-shown-edition={exact ? "wanted" : broader ? "covered" : "not-wanted"}>
          <span className="text-xs text-muted-foreground">Edition on this page</span>
          <span className="font-medium">{[edition.platform.shortName, regionLabel(edition.region), editionText(edition.edition), edition.variantName].filter(Boolean).join(" · ")}</span>
          <span className={exact ? "text-primary-text" : "text-muted-foreground"}>
            {exact ? "On your wishlist" : broader ? `Wanted through your wish: ${targetLine(broader)}` : "Not on your wishlist"}
          </span>
        </p>
      ) : null}
      {wishes?.length ? (
        <ul aria-label="Your wishes for this game" className="mt-3 flex flex-col gap-2">
          {wishes.map((wish) => {
            const level = levelOf(wish);
            const target = targetLine(wish);
            return (
              <li
                key={wish.id}
                className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-3 rounded-xl border border-white/[0.07] bg-white/[0.02] py-2 pr-1 pl-3"
                data-wish={wish.id}
                data-wish-level={level}
                data-wish-shown={exact?.id === wish.id ? "" : undefined}
              >
                <div className="min-w-0 py-0.5">
                  <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <LevelChip item={wish} />
                    <span className="text-sm font-medium text-pretty" data-wish-target="">
                      {target}
                    </span>
                  </p>
                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-muted-foreground" data-wish-details="">
                    {wish.priority === 1 ? (
                      <span className="inline-flex items-center gap-1 font-medium text-foreground">
                        <Flag aria-hidden="true" className="size-3 text-primary-text" />
                        High priority
                      </span>
                    ) : (
                      <span>{priorityLabel(wish.priority)} priority</span>
                    )}
                    {/* Each separator starts the item after it, so a wrapped line never ends on one. */}
                    <span className="whitespace-nowrap">
                      <span aria-hidden="true">· </span>
                      <span className="sr-only">Minimum completeness: </span>
                      {minimumLabel(wish.completeness)}
                    </span>
                    {wish.note ? (
                      <span className="whitespace-nowrap">
                        <span aria-hidden="true">· </span>
                        With a note
                      </span>
                    ) : null}
                  </p>
                  {wish.state !== "available" ? <p className="mt-1 text-xs text-amber-200">Needs attention: the catalog changed.</p> : null}
                </div>
                <Link
                  href={wishHref(wish.id)}
                  className="inline-flex min-h-9 items-center rounded-lg px-2 text-xs font-medium text-primary-text underline-offset-4 outline-none hover:underline focus-visible:ring-3 focus-visible:ring-ring"
                  aria-label={`View or edit your wish: ${target}`}
                >
                  View or edit
                </Link>
              </li>
            );
          })}
        </ul>
      ) : null}
      {!viewer.isActive ? (
        <p className="mt-3 flex gap-2 text-sm text-muted-foreground">
          <UserRoundX aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Your account can&apos;t add wishes right now.
        </p>
      ) : (
        <Disclosure
          id="wishlist-add"
          initialOpen={false}
          className="group/wl mt-3 rounded-xl border border-transparent open:border-white/10"
          summaryClassName="inline-flex min-h-10 cursor-pointer list-none items-center gap-2 rounded-lg border border-primary/40 bg-primary/10 px-3 text-sm font-medium text-primary-text outline-none select-none hover:bg-primary/15 focus-visible:ring-3 focus-visible:ring-ring group-open/wl:m-1.5 [&::-webkit-details-marker]:hidden"
          summary={
            <>
              <Heart aria-hidden="true" className="size-4" />
              {wishes?.length ? "Want another version" : "Add to wishlist"}
              <ChevronDown aria-hidden="true" className="size-4 transition-transform group-open/wl:rotate-180 motion-reduce:transition-none" />
            </>
          }
        >
          <div className="border-t border-white/10 p-3">
            <AddWishForm
              gameId={gameId}
              platforms={(platforms ?? []).map((p) => ({ id: p.id, name: p.name }))}
              regions={regions}
              releases={releaseChoices(releases)}
              initialItemId={uuidv7()}
            />
            <p className="mt-3 text-xs text-muted-foreground">
              Wanting {title} doesn&apos;t change your collection, and owning it doesn&apos;t remove it from your wishlist.
            </p>
          </div>
        </Disclosure>
      )}
      <Link href={WISHLIST_PATH} className="mt-3 inline-flex min-h-6 items-center text-sm text-primary-text underline underline-offset-4">
        See your whole wishlist
      </Link>
    </section>
  );
}

export function GameWishlistSkeleton() {
  return <Skeleton aria-hidden="true" className="h-32 w-full rounded-2xl" />;
}

/**
 * "Want this release" for one published release, beside the release in the list. Every
 * one on the page shares one read of the collector's wishes for the game. Nothing for a
 * visitor, an account without a handle, or one that can't add.
 */
export async function WantRelease({ gameId, release, title }: { gameId: string; release: PickerRelease; title: string }) {
  const viewer = await getCurrentViewer().catch(() => null);
  if (!viewer?.handle || !viewer.isActive) return null;
  const wishes = await getMyWishlistForGame(gameId);
  if (wishes === null) return null;
  const wish = wishes.find((w) => w.kind === "release" && w.state === "available" && w.release?.id === release.id);
  const label = [title, release.platform.shortName, regionLabel(release.region), editionText(release.edition), release.variantName].filter(Boolean).join(", ");
  return <WantReleaseForm releaseId={release.id} label={label} initialItemId={uuidv7()} wishId={wish?.id ?? null} />;
}
