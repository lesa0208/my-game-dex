import { Eye, Library, Pencil } from "lucide-react";
import Link from "next/link";

import { ResultActions } from "@/components/explore/result-actions";
import { GameMedia } from "@/components/shelf/game-media";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentViewer } from "@/features/account/queries";
import { signInHref } from "@/features/auth/redirect";
import { getMyGameOwnership } from "@/features/collection/queries";
import { getExploreContext } from "@/features/explore/context";
import type { ShelfItem } from "@/features/shelf/browse";
import { getMyCopiesOfGame } from "@/features/shelf/collection";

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
  returnPath,
  autoOpen,
}: {
  game: { id: string; slug: string; title: string };
  platform: string | null;
  returnPath: string;
  autoOpen: "add" | "wish" | null;
}) {
  const { viewer, owned, wished, wishCounts } = await getExploreContext([game.id]);
  const copies = owned.get(game.id) ?? 0;
  // The page's platform decides: copies on it, by the game's ownership by platform.
  const ownership = platform && copies ? await getMyGameOwnership(game.id).catch(() => null) : null;
  const onPlatform = ownership ? ownership.entries.filter((e) => e.platform.slug === platform) : [];
  const here = !platform ? copies : ownership ? onPlatform.reduce((sum, e) => sum + e.count, 0) : copies;
  const elsewhere = platform && ownership && !here ? [...new Set(ownership.entries.map((e) => e.platform.short_name))] : [];
  const ownedHref = `/collection?q=${encodeURIComponent(game.title)}${platform && here ? `&platform=${encodeURIComponent(platform)}` : ""}`;
  return (
    <div className="flex flex-col gap-3">
      <div className="flex max-w-lg items-start gap-2">
        <div className="min-w-0 flex-1">
          <ResultActions
            game={game}
            viewer={viewer}
            presetPlatform={platform}
            owned={here}
            wishId={wished.get(game.id) ?? null}
            wishCount={wishCounts.get(game.id) ?? 0}
            ownedHref={ownedHref}
            returnPath={returnPath}
            autoOpen={autoOpen}
          />
        </div>
        <HeroMore stepByStepHref={here ? null : `/games/${game.slug}/add${platform ? `?platform=${encodeURIComponent(platform)}` : ""}`} title={game.title} />
      </div>
      {elsewhere.length ? (
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground" data-owned-elsewhere="">
          <Library aria-hidden="true" className="size-3.5" />
          In your collection on {elsewhere.join(", ")}.
        </p>
      ) : null}
    </div>
  );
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
