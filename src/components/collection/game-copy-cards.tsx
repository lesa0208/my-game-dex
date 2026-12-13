import "server-only";

import { Eye, Library, PencilLine, Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { CSSProperties } from "react";

import { GameMedia } from "@/components/shelf/game-media";
import { mediaObject, shelfShape } from "@/components/shelf/media-shells";
import { SHELF_TEXTURES, WoodBoard } from "@/components/shelf/open-shelf";
import { getCurrentViewer } from "@/features/account/queries";
import { copyStatusLabel, ownershipEntryLine, ownershipHeadline, ownershipStatusLabel } from "@/features/collection/details";
import { collectionHref, DEFAULT_PARAMS } from "@/features/collection/list-params";
import { getMyGameOwnership } from "@/features/collection/queries";
import type { ShelfItem } from "@/features/shelf/browse";
import { getMyCopiesOfGame } from "@/features/shelf/collection";

import "./game-copy-cards.css";

/**
 * V5.5b: the game page's My Copies tab as Collector Cards (the approved V5.5 concept A). Each copy
 * is its own card: its model standing on a small wooden shelf, then its platform and region, its
 * edition (or that the edition isn't identified), completeness and condition, its standing, and its
 * own Edit and View copy. Copies are never merged; "Copy 1 of 2" only tells copies of one release
 * apart (it follows the order they were added, so it can change). Only the viewer's own copies,
 * read with their session; nothing at all for a visitor. Nothing private (purchase, price,
 * location, notes): those stay on the copy's own page.
 *
 * The model follows the production rule for a copy (copyLabel, V3.7): its own shell with its
 * release's approved label, else blank (a private game's always blank), else the neutral shape;
 * never the game's artwork. Each card says the model is an illustration, not a photo. Sizes: the
 * V3 mixed-shelf heights (shelfShape), so a HuCard stays smaller than a keep case; the display is
 * as tall as the tallest model in the grid, so smaller models don't stand under empty space while
 * every card in the grid keeps one height.
 */

const UNIDENTIFIED = copyStatusLabel("unidentified");
const NOUN: Record<string, string> = { cartridge: "cartridge", card: "card", "jewel-case": "case", "keep-case": "case", "sleeved-case": "case", disk: "disk" };

type Platform = { slug: string; name: string; shortName: string };

type Card = {
  item: ShelfItem;
  platform: string;
  region: string;
  /** The edition as recorded; "Standard" for an identified release without one; null when not identified. */
  edition: string | null;
  identified: boolean;
  copy: { number: number; total: number } | null;
  /** Another standing worth saying (awaiting approval, not approved, no longer in the catalog). */
  standing: string | null;
  drawn: string;
  name: string;
  rel: number;
  aspect: number;
};

function copyNumber(details: string) {
  const m = /Copy (\d+) of (\d+)/.exec(details);
  return m ? { number: Number(m[1]), total: Number(m[2]) } : null;
}

/** The page's platform first, then the game's platforms in their order; copies keep their order within one. */
function cards(items: ShelfItem[], platforms: readonly Platform[], current: string | null): Card[] {
  const here = platforms.find((x) => x.slug === current)?.name ?? null;
  const order = (item: ShelfItem) => {
    if (here !== null && item.platformName === here) return -1;
    const p = platforms.findIndex((x) => x.name === item.platformName);
    return p < 0 ? 999 : p;
  };
  return items
    .map((item, index) => ({ item, index }))
    .sort((a, b) => order(a.item) - order(b.item) || a.index - b.index)
    .map(({ item }) => {
      const platform = platforms.find((p) => p.name === item.platformName)?.shortName ?? item.platformName ?? "Platform unknown";
      const identified = !item.privateGame && item.note !== UNIDENTIFIED;
      const edition = item.edition ?? (identified ? "Standard" : null);
      const copy = copyNumber(item.details);
      const noun = item.media ? (NOUN[mediaObject(item.media.kind)] ?? "item") : null;
      const drawn = !item.media ? "Illustration · no model for this format yet" : item.label && !item.privateGame ? `Illustration · ${noun} with this edition's approved label` : `Illustration · ${noun}, blank label`;
      const region = item.region ?? "Region unknown";
      const name = [platform, region, item.privateGame ? "private game" : (edition ?? "edition not identified"), copy ? `copy ${copy.number} of ${copy.total}` : null].filter(Boolean).join(", ");
      const shape = shelfShape(item.media?.kind ?? null);
      return { item, platform, region, edition, identified, copy, standing: item.note && item.note !== UNIDENTIFIED ? item.note : null, drawn, name, rel: shape.height, aspect: shape.aspect };
    });
}

function Model({ card }: { card: Card }) {
  const { item } = card;
  return (
    <div className="gcc-model" style={{ "--rel": card.rel, "--aspect": card.aspect.toFixed(4) } as CSSProperties} data-copy-label={item.label && !item.privateGame ? "approved" : "blank"}>
      <span aria-hidden="true" className="gcc-contact" />
      <div className="gcc-item">
        <GameMedia media={item.media} blank={item.privateGame} label={item.label} seed={item.labelSeed} title={item.title} systemLabel="" sizes="(min-width: 640px) 220px, 150px" />
      </div>
    </div>
  );
}

function Unrecorded({ name }: { name: string }) {
  return (
    <>
      <span aria-hidden="true" className="gcc-fact-name">
        {name}{" "}
      </span>
      Not recorded
    </>
  );
}

/** The V5.3 My Copy panel's rows: completeness a quiet pill, condition a green one; "Not recorded" when it wasn't. */
function Facts({ item }: { item: ShelfItem }) {
  return (
    <dl className="gcc-facts">
      <div className="gcc-fact" data-fact="completeness" data-recorded={item.completeness ? "" : undefined}>
        <dt>Completeness</dt>
        <dd>{item.completeness?.label ?? <Unrecorded name="Completeness" />}</dd>
      </div>
      <div className="gcc-fact" data-fact="condition" data-recorded={item.condition ? "" : undefined}>
        <dt>Condition</dt>
        <dd>{item.condition?.label ?? <Unrecorded name="Condition" />}</dd>
      </div>
    </dl>
  );
}

function CopyCard({ card }: { card: Card }) {
  const { item } = card;
  return (
    <li className="gcc-card" data-my-copy="" data-copy-id={item.key} data-copy-identified={card.identified ? "" : undefined}>
      <figure className="gcc-stage open-shelf-wall" style={SHELF_TEXTURES}>
        <div aria-hidden="true" className="gcc-light" />
        <div className="gcc-display">
          <Model card={card} />
        </div>
        <div aria-hidden="true" className="gcc-board">
          <span className="gcc-pool" />
          <WoodBoard />
        </div>
        <figcaption className="gcc-drawn">{card.drawn}</figcaption>
      </figure>
      <div className="gcc-body">
        <h3 className="gcc-title">
          <span>{card.platform}</span>
          <span aria-hidden="true" className="gcc-dot">
            ·
          </span>
          <span className="sr-only">, </span>
          <span>{card.region}</span>
        </h3>
        <p className="gcc-edition">
          {item.privateGame ? (
            <span className="gcc-edition-name">Private game</span>
          ) : card.edition ? (
            <span className="gcc-edition-name" data-identified="">
              {card.edition}
            </span>
          ) : (
            <span className="gcc-unidentified">Exact edition not identified</span>
          )}
          {card.copy ? (
            <span className="gcc-copyno" data-copy-number="">
              Copy {card.copy.number} of {card.copy.total}
            </span>
          ) : null}
        </p>
        <Facts item={item} />
        {card.standing ? <p className="gcc-standing">{card.standing}</p> : null}
        <p className="gcc-actions">
          <Link href={`${item.href}?edit=1#edit`} className="gcc-btn" aria-label={`Edit, ${card.name}`}>
            <PencilLine aria-hidden="true" className="size-3.5" />
            Edit
          </Link>
          <Link href={item.href} className="gcc-btn" data-variant="quiet" aria-label={`View copy, ${card.name}`}>
            <Eye aria-hidden="true" className="size-3.5" />
            View copy
          </Link>
        </p>
      </div>
    </li>
  );
}

export async function GameCopyCards({
  gameId,
  title,
  platforms,
  current,
  addHref,
}: {
  gameId: string;
  title: string;
  /** The game's systems, for each copy's platform's short name and the cards' order. */
  platforms: readonly Platform[];
  /** The page's platform: its copies come first. */
  current: string | null;
  /** Where Add another copy and Add your copy go: the game page's add steps. */
  addHref: string;
}) {
  const viewer = await getCurrentViewer().catch(() => null);
  if (!viewer?.handle) return null;
  const [ownership, copies] = await Promise.all([getMyGameOwnership(gameId), getMyCopiesOfGame(gameId, title)]);
  if (!ownership) return null;

  if (ownership.entries.length === 0) {
    return (
      <section aria-labelledby="game-copies" className="gcc gcc-empty" data-copies-state="empty">
        <h2 id="game-copies" className="gcc-h2">
          <Library aria-hidden="true" className="size-4 text-muted-foreground" />
          My Copies
        </h2>
        <p className="gcc-summary">Not in your collection yet.</p>
        <Link href={addHref} className="gcc-add" data-add-copy="first">
          <Plus aria-hidden="true" className="size-4" />
          Add your copy
        </Link>
      </section>
    );
  }

  // Copies kept privately after their game left the catalog aren't matched to the game; say so.
  const preserved = ownership.entries.filter((e) => e.status === "invalid").reduce((sum, e) => sum + e.count, 0);
  const listedPreserved = copies?.items.filter((i) => i.note === copyStatusLabel("invalid")).length ?? 0;
  const shelves = new Map(ownership.entries.map((e) => [e.platform.slug, e.platform.short_name]));
  const list = copies ? cards(copies.items, platforms, current) : [];
  const tallest = Math.max(0.72, ...list.map((c) => c.rel));
  const releases = ownership.entries.length;

  const byRelease = (
    <ul aria-label="What you own, by release" className="gcc-byrelease-list">
      {ownership.entries.map((entry, index) => (
        <li key={index}>
          <span>
            {ownershipEntryLine(entry)} <span className="text-muted-foreground">×{entry.count}</span>
          </span>{" "}
          <span className="gcc-byrelease-status">
            {ownershipStatusLabel(entry.status)}
            {entry.release_id === null && !entry.catalog_pairing ? " · platform not in the catalog for this game" : ""}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <section aria-labelledby="game-copies" className="gcc" data-copies-state="owned">
      <header className="gcc-head">
        <div>
          <h2 id="game-copies" className="gcc-h2">
            <Library aria-hidden="true" className="size-4 text-muted-foreground" />
            My Copies
          </h2>
          <p className="gcc-summary" data-copies-summary="">
            {ownershipHeadline(ownership.copies)}
            {shelves.size > 1 ? ` · ${shelves.size} platforms` : ""}
          </p>
        </div>
        <Link href={addHref} className="gcc-add" data-add-copy="">
          <Plus aria-hidden="true" className="size-4" />
          Add another copy
        </Link>
      </header>
      {copies ? (
        <ul className="gcc-grid" aria-label="Your copies of this game" style={{ "--tallest": tallest } as CSSProperties}>
          {list.map((card) => (
            <CopyCard key={card.item.key} card={card} />
          ))}
        </ul>
      ) : (
        <p className="gcc-note">Your copies can&apos;t be listed right now. They&apos;re all in your collection.</p>
      )}
      {copies?.truncated ? <p className="gcc-note">Showing the first {copies.items.length} copies.</p> : null}
      {preserved > listedPreserved ? (
        <p className="gcc-note flex gap-2">
          <TriangleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          {preserved - listedPreserved === 1 ? "1 more copy is" : `${preserved - listedPreserved} more copies are`} kept privately after leaving the catalog.
        </p>
      ) : null}
      <footer className="gcc-foot">
        {/* M12b's summary, by release with each one's standing: under the cards, folded when there are several. */}
        {releases > 1 ? (
          <details className="gcc-byrelease" data-by-release="">
            <summary>
              <span className="gcc-h3">By release</span>
              <span className="gcc-byrelease-count">
                {releases} releases · {ownership.copies} {ownership.copies === 1 ? "copy" : "copies"}
              </span>
            </summary>
            {byRelease}
          </details>
        ) : (
          <div className="gcc-byrelease" data-by-release="">
            <h3 className="gcc-h3">By release</h3>
            {byRelease}
          </div>
        )}
        <nav aria-label="Your collection" className="gcc-links">
          <Link href={collectionHref({ ...DEFAULT_PARAMS, query: title.slice(0, 100) })}>See them in your collection</Link>
          {shelves.size ? (
            <span className="gcc-shelves">
              <span className="gcc-shelves-label">{shelves.size === 1 ? "Shelf:" : "Shelves:"}</span>
              {[...shelves].map(([slug, name]) => (
                <Link key={slug} href={`/collection/systems/${slug}`} aria-label={`Your ${name} shelf`}>
                  {name}
                </Link>
              ))}
            </span>
          ) : null}
        </nav>
      </footer>
    </section>
  );
}
