import { Eye, Heart, Library, Pencil } from "lucide-react";
import Link from "next/link";

import { type ExploreViewer, ResultActions } from "@/components/explore/result-actions";
import { GameMedia } from "@/components/shelf/game-media";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentViewer } from "@/features/account/queries";
import { signInHref } from "@/features/auth/redirect";
import { getMyGameOwnership } from "@/features/collection/queries";
import type { GameOwnership } from "@/features/collection/types";
import type { ShelfItem } from "@/features/shelf/browse";
import { getMyCopiesOfGame } from "@/features/shelf/collection";
import { levelOf, targetLine, wishCovers } from "@/features/wishlist/format";
import { getMyWishlistForGame } from "@/features/wishlist/queries";
import type { WishlistItem } from "@/features/wishlist/types";

import { HeroMore } from "./hero-more";

// M17b: the game page's dashboard parts. The catalog's facts are public; everything about
// the collector reads their session and streams in on its own. Only what the catalog or
// the collector recorded is shown: nothing is filled in.

/**
 * The hero's actions: Add to Collection and Wishlist (the controls on an Explore result: a quick
 * add with the page's platform chosen, a game-level wish), and a "More" menu leading to the
 * wishlist's options (the My Copies tab) and the step-by-step add.
 *
 * UX-7 (product owner): owned on the page's platform, the main action says "In your collection"
 * and opens those copies in My Collection (more copies are added there); owned only on another
 * platform, it still offers to add this one and says where the game is owned. The Wishlist
 * button toggles (removing the one entry, or opening the panel when there are several).
 */
export async function HeroActions({
  game,
  platform,
  release,
  stepByStep,
  returnPath,
  autoOpen,
}: {
  game: { id: string; slug: string; title: string };
  platform: { slug: string; shortName: string } | null;
  /** V5.6: the edition the page shows (`?release=`), when one is chosen. */
  release: { id: string; regionCode: string } | null;
  /** The step-by-step add: the page's platform, and its edition when one is chosen. */
  stepByStep: { href: string; label: string };
  returnPath: string;
  autoOpen: "add" | "wish" | null;
}) {
  const who = await getCurrentViewer().catch(() => null);
  const viewer: ExploreViewer = !who ? "signed_out" : !who.handle ? "needs_handle" : !who.isActive ? "inactive" : "ready";
  const ready = viewer === "ready" || viewer === "inactive";
  const [ownership, wishes] = ready ? await Promise.all([getMyGameOwnership(game.id).catch(() => null), getMyWishlistForGame(game.id)]) : [null, null];
  const scope = heroScope(ownership, wishes ?? [], platform, release);
  const ownedHref = `/collection?q=${encodeURIComponent(game.title)}${platform && scope.onPlatform ? `&platform=${encodeURIComponent(platform.slug)}` : ""}`;
  // The toggle speaks only for one "any version" wish; anything else opens the page's list of wishes.
  const single = wishes?.length === 1 && levelOf(wishes[0]) === "game" && wishes[0].state === "available" ? wishes[0].id : null;
  return (
    <div className="flex flex-col gap-2">
      <div className="flex max-w-lg items-start gap-2">
        <div className="min-w-0 flex-1">
          <ResultActions
            game={game}
            viewer={viewer}
            presetPlatform={platform?.slug ?? null}
            owned={scope.here}
            wishId={single}
            wishCount={wishes?.length ?? 0}
            ownedHref={ownedHref}
            returnPath={returnPath}
            autoOpen={autoOpen}
            addAnother
            optimisticOwned={!release}
            wishPanel={wishes ? { count: wishes.length, covers: scope.covered.length > 0 } : undefined}
          />
        </div>
        <HeroMore stepByStepHref={stepByStep.href} stepByStepLabel={stepByStep.label} title={game.title} />
      </div>
      {scope.lines.length ? (
        <p className="flex max-w-lg flex-col gap-1 text-xs text-muted-foreground" data-hero-status="">
          {scope.lines.map((line) => (
            <span key={line.key} className="flex items-start gap-1.5" data-hero-line={line.key} {...(line.key === "elsewhere" ? { "data-owned-elsewhere": "" } : {})}>
              {line.icon === "heart" ? <Heart aria-hidden="true" className="mt-px size-3.5 shrink-0" /> : <Library aria-hidden="true" className="mt-px size-3.5 shrink-0" />}
              <span>{line.text}</span>
            </span>
          ))}
        </p>
      ) : null}
    </div>
  );
}

const copiesText = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "copy" : "copies"}`;

/**
 * V5.6: what the hero says the collector owns and wants, for what the page shows: the platform, or one
 * exact edition when one is chosen. Owning another edition (or platform) is never said as owning this
 * one, and a wish for another edition never makes this one "wishlisted". A wish covers the page when
 * it wants any version, or this platform (with this region, or this exact edition, when an edition is
 * chosen); with no edition chosen, a wish for one edition on this platform covers the platform page.
 */
export function heroScope(
  ownership: Pick<GameOwnership, "copies" | "entries"> | null,
  wishes: readonly WishlistItem[],
  platform: { slug: string; shortName: string } | null,
  release: { id: string; regionCode: string } | null,
) {
  const entries = ownership?.entries ?? [];
  const total = ownership?.copies ?? 0;
  const onPlatform = platform ? entries.filter((e) => e.platform.slug === platform.slug).reduce((sum, e) => sum + e.count, 0) : total;
  const ofRelease = release ? entries.filter((e) => e.release_id === release.id).reduce((sum, e) => sum + e.count, 0) : 0;
  const here = release ? ofRelease : onPlatform;
  const lines: { key: string; icon: "library" | "heart"; text: string }[] = [];
  // A copy whose exact edition isn't identified may be this one: said as such, never as "none of this edition".
  const unidentified = platform ? entries.filter((e) => e.platform.slug === platform.slug && e.release_id === null).reduce((sum, e) => sum + e.count, 0) : 0;
  if (release && ofRelease) lines.push({ key: "edition-owned", icon: "library", text: `You own ${copiesText(ofRelease)} of this edition.` });
  else if (release && onPlatform && platform) {
    const others = onPlatform - unidentified;
    const text = !unidentified
      ? `You own ${copiesText(onPlatform)} on ${platform.shortName}, none of this edition.`
      : !others
        ? `You own ${copiesText(onPlatform)} on ${platform.shortName} whose exact edition isn't identified.`
        : `You own ${copiesText(onPlatform)} on ${platform.shortName}: none of this edition, ${unidentified.toLocaleString("en")} not identified.`;
    lines.push({ key: "edition-not-owned", icon: "library", text });
  }
  else if (platform && !onPlatform && total) lines.push({ key: "elsewhere", icon: "library", text: `In your collection on ${[...new Set(entries.map((e) => e.platform.short_name))].join(", ")}.` });

  const covered = wishes.filter((w) => wishCovers(w, { platform: platform?.slug ?? null, release }));
  // One "any version" wish: the Wishlisted toggle already says it all.
  const onlyAny = wishes.length === 1 && levelOf(wishes[0]) === "game";
  if (wishes.length && !onlyAny) {
    const exact = release ? covered.find((w) => levelOf(w) === "release") : null;
    const other = wishes.length - covered.length;
    const count = (n: number) => `${n.toLocaleString("en")} ${n === 1 ? "wish" : "wishes"}`;
    let text: string;
    if (release) {
      text = exact
        ? "This edition is on your wishlist."
        : covered.length
          ? `This edition matches your wish: ${targetLine(covered[0])}.`
          : `This edition isn't on your wishlist. You want ${other === 1 ? "another version" : `${other} other versions`}.`;
    } else if (covered.length) {
      text = covered.length === 1 ? `On your wishlist: ${targetLine(covered[0])}.` : `On your wishlist: ${count(covered.length)} for this ${platform ? "platform" : "game"}.`;
      if (other) text += ` ${count(other)} for other versions.`;
    } else {
      text = `Not wanted on ${platform?.shortName ?? "this platform"}. You want ${other === 1 ? "another version" : `${other} other versions`}.`;
    }
    lines.push({ key: "wish", icon: "heart", text });
  }
  return { here, onPlatform, lines, covered };
}

export function HeroActionsSkeleton() {
  return <Skeleton aria-hidden="true" className="h-10 w-full max-w-lg rounded-lg" />;
}

function copyRows(item: ShelfItem, short: string | null) {
  return [
    short ? { key: "platform", label: "Platform", value: short } : null,
    item.region ? { key: "region", label: "Region", value: item.region } : null,
    item.edition ? { key: "edition", label: "Edition", value: item.edition } : null,
    item.completeness ? { key: "completeness", label: "Completeness", value: item.completeness.label } : null,
    item.condition ? { key: "condition", label: "Condition", value: item.condition.label } : null,
  ].filter((r) => r !== null);
}

/**
 * V5.3 (the approved V5.2b A2 panel): My Copy, in the hero, for a collector who owns the game, and
 * for no one else; no column is reserved otherwise. The copy shown is the first on the page's
 * platform, else the first: drawn in its own shell with its release's approved label (the V3 rule,
 * copyLabel), else blank; a private game's copy always blank. Its platform, region, edition,
 * completeness and condition as recorded, said in words, never implied by the model; Edit and
 * View; the other copies one line each (a row of small models on a phone) and all of them in the
 * My Copies tab. Nothing private (purchase, price, location, notes), never another collector's.
 */
export async function MyCopyPanel({
  game,
  platform,
  platforms,
}: {
  game: { id: string; slug: string; title: string };
  /** The page's platform: its copy is the one shown. */
  platform: string | null;
  /** The game's systems, for each copy's platform's short name. */
  platforms: readonly { slug: string; name: string; shortName: string }[];
}) {
  const viewer = await getCurrentViewer().catch(() => null);
  if (!viewer?.handle) return null;
  const [ownership, copies] = await Promise.all([getMyGameOwnership(game.id), getMyCopiesOfGame(game.id, game.title)]);
  const items = copies?.items ?? [];
  if (!ownership || ownership.copies === 0 || !items.length) return null;

  const short = (item: ShelfItem) => platforms.find((p) => p.name === item.platformName)?.shortName ?? item.platformName ?? null;
  const here = platforms.find((p) => p.slug === platform)?.name ?? null;
  const first = items.find((i) => here !== null && i.platformName === here) ?? items[0];
  const rest = items.filter((i) => i !== first);
  const rows = copyRows(first, short(first));
  const count = ownership.copies;
  const name = first.details || first.title;
  const listed = rest.slice(0, 3);
  return (
    <section aria-labelledby="my-copy" className="gs-own" data-my-copy-panel="owned" data-copies={count}>
      <div className="gs-own-inner">
        <div className="gs-own-head">
          <h2 id="my-copy" className="gs-own-title">
            {count === 1 ? "My Copy" : "My Copies"}
            {/* The tab's section is "My Copies" too: the two headings (and regions) have names of their own. */}
            {count === 1 ? null : <span className="sr-only">, summary</span>}
          </h2>
          <span className="gs-own-count" data-owned="">
            {count === 1 ? "Owned: Yes" : `Owned: ${count.toLocaleString("en")} copies`}
          </span>
        </div>
        <div className="gs-own-main" data-my-copy="">
          <div className="gs-own-media" data-label={first.label && !first.privateGame ? "approved" : "blank"}>
            <GameMedia media={first.media} blank={first.privateGame} label={first.label} seed={first.labelSeed} title={first.title} systemLabel={short(first) ?? ""} sizes="(min-width: 768px) 112px, 56px" />
          </div>
          <div className="gs-own-body">
            <dl className="gs-own-rows">
              {rows.map((r) => (
                <div key={r.key} className="gs-own-row" data-row={r.key}>
                  <dt>{r.label}</dt>
                  <dd>{r.value}</dd>
                </div>
              ))}
              {!first.condition && !first.completeness ? (
                <div className="gs-own-row" data-row="unrecorded">
                  <dt>Condition</dt>
                  <dd>Not recorded</dd>
                </div>
              ) : null}
            </dl>
            {first.note ? <p className="gs-own-note">{first.note}</p> : null}
            <div className="gs-own-actions">
              <Button asChild size="sm" className="h-9 gap-1.5">
                <Link href={`${first.href}?edit=1#edit`} aria-label={`Edit, ${name}`}>
                  <Pencil aria-hidden="true" className="size-3.5" />
                  Edit
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm" className="h-9 gap-1.5">
                <Link href={first.href} aria-label={`View copy, ${name}`}>
                  <Eye aria-hidden="true" className="size-3.5" />
                  View copy
                </Link>
              </Button>
            </div>
          </div>
        </div>
        {rest.length ? (
          <div className="gs-own-rest">
            <ul aria-label="Your other copies" className="gs-own-list">
              {listed.map((item) => (
                <li key={item.key}>
                  <Link href={item.href} className="gs-own-other">
                    <span className="gs-own-thumb">
                      <GameMedia media={item.media} blank={item.privateGame} label={item.label} seed={item.labelSeed} title={item.title} systemLabel="" sizes="36px" />
                    </span>
                    <span className="gs-own-other-text">{[short(item), item.region, item.edition].filter(Boolean).join(" · ") || item.details || item.title}</span>
                    <span className="gs-own-other-meta">{item.completeness?.short ?? ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {/* A phone: the other copies as a row of small models, then the link to all of them. */}
            {/* A div, not a p: each model is drawn in divs (a p would be closed early, and not hydrate). */}
            <div className="gs-own-more" aria-hidden="true">
              {rest.slice(0, 5).map((item) => (
                <span key={item.key} className="gs-own-thumb">
                  <GameMedia media={item.media} blank={item.privateGame} label={item.label} seed={item.labelSeed} title={item.title} systemLabel="" sizes="28px" />
                </span>
              ))}
            </div>
            <a href="#my-copies" className="gs-own-all">
              <span className="gs-own-phone-more">{rest.length} more · </span>
              {rest.length > listed.length ? <span className="gs-own-wide-more">+{rest.length - listed.length} more · </span> : null}
              Manage all copies
            </a>
          </div>
        ) : null}
        {copies?.truncated ? <p className="gs-own-truncated">Showing the first {items.length} copies.</p> : null}
      </div>
    </section>
  );
}

/** My Copies for a visitor: what an account adds. A signed-in collector sees their copies instead. */
export async function MyCopiesVisitor({ returnPath }: { returnPath: string }) {
  const viewer = await getCurrentViewer().catch(() => null);
  if (viewer) return null;
  return (
    <p className="flex items-center gap-2 text-sm text-muted-foreground">
      <Library aria-hidden="true" className="size-4" />
      <span>
        <Link href={signInHref(returnPath)} className="font-medium text-primary-text underline underline-offset-4">
          Sign in
        </Link>{" "}
        to see your copies of this game.
      </span>
    </p>
  );
}
