import "server-only";

import { Library, PencilLine, Plus, TriangleAlert } from "lucide-react";
import Link from "next/link";
import type { CSSProperties, ReactNode } from "react";

import { GameMedia } from "@/components/shelf/game-media";
import { mediaObject, shelfShape } from "@/components/shelf/media-shells";
import { SHELF_TEXTURES, WoodBoard } from "@/components/shelf/open-shelf";
import { getCurrentViewer } from "@/features/account/queries";
import { copyStatusLabel, ownershipEntryLine, ownershipHeadline, ownershipStatusLabel } from "@/features/collection/details";
import { collectionHref, DEFAULT_PARAMS } from "@/features/collection/list-params";
import { getMyGameOwnership } from "@/features/collection/queries";
import type { ShelfItem } from "@/features/shelf/browse";
import { getMyCopiesOfGame } from "@/features/shelf/collection";

/**
 * V5.5 (prototype only): the My Copies tab as a collector's showcase, in two concepts, on the
 * viewer's own copies read through the production functions with their own session (nothing for a
 * visitor, never another collector's copies). A, Collector Cards: each copy a card with its model
 * standing on a small board. B, Collector Shelf: every copy on one continuous board, each with its
 * own plate under it. Both keep each copy separate, with what the production tab shows (platform,
 * region, edition, completeness, condition, standing, Copy n of m) and its Edit and View copy.
 *
 * The models follow the production rule for a copy (copyLabel, V3.7): its own shell with its
 * release's approved label, else blank, else the neutral shape; never the game's artwork. Each
 * says it is an illustration, not a photo of the collector's item. Sizes: the V3 mixed-shelf
 * heights (shelfShape), so a HuCard stays smaller than a keep case.
 */

export type CopiesConcept = "a" | "b";

const UNIDENTIFIED = copyStatusLabel("unidentified");

type Platform = { slug: string; name: string; shortName: string };

export type CopyModel = {
  item: ShelfItem;
  platform: string;
  region: string;
  /** The edition as recorded; "Standard" for an identified release without one; null when not identified. */
  edition: string | null;
  identified: boolean;
  copy: { number: number; total: number } | null;
  /** Another standing worth saying (awaiting approval, not approved, no longer in the catalog). */
  standing: string | null;
  /** What the drawing is. */
  drawn: string;
  name: string;
};

function copyNumber(details: string) {
  const m = /Copy (\d+) of (\d+)/.exec(details);
  return m ? { number: Number(m[1]), total: Number(m[2]) } : null;
}

const NOUN: Record<string, string> = { cartridge: "cartridge", card: "card", "jewel-case": "case", "keep-case": "case", "sleeved-case": "case", disk: "disk" };

export function copyModels(items: ShelfItem[], platforms: Platform[], current: string | null): CopyModel[] {
  const order = (item: ShelfItem) => {
    const p = platforms.findIndex((x) => x.name === item.platformName);
    const here = platforms.find((x) => x.slug === current)?.name === item.platformName;
    return here ? -1 : p < 0 ? 999 : p;
  };
  return [...items]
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
      const name = [platform, region, edition ?? "edition not identified", copy ? `copy ${copy.number} of ${copy.total}` : null].filter(Boolean).join(", ");
      return { item, platform, region, edition, identified, copy, standing: item.note && item.note !== UNIDENTIFIED ? item.note : null, drawn, name };
    });
}

/** The model at its relative real size: --rel is its mixed-shelf height, --aspect its width over height. */
function Model({ model, sizes }: { model: CopyModel; sizes: string }) {
  const { item } = model;
  const shape = shelfShape(item.media?.kind ?? null);
  return (
    <div className="mcp-model" style={{ "--rel": shape.height, "--aspect": shape.aspect.toFixed(4) } as CSSProperties} data-media={item.media ? `${item.media.kind}:${item.media.region}` : "placeholder"} data-label={item.label && !item.privateGame ? "approved" : "blank"}>
      <span aria-hidden="true" className="mcp-contact" />
      <div className="mcp-item">
        <GameMedia media={item.media} blank={item.privateGame} label={item.label} seed={item.labelSeed} title={item.title} systemLabel="" sizes={sizes} />
      </div>
    </div>
  );
}

function Facts({ model }: { model: CopyModel }) {
  const { item } = model;
  if (!item.completeness && !item.condition) return <p className="mcp-missing">No condition or completeness recorded yet.</p>;
  return (
    <dl className="mcp-facts">
      <div data-fact="completeness">
        <dt>Completeness</dt>
        <dd>{item.completeness?.label ?? "Not recorded"}</dd>
      </div>
      <div data-fact="condition">
        <dt>Condition</dt>
        <dd>{item.condition?.label ?? "Not recorded"}</dd>
      </div>
    </dl>
  );
}

function Actions({ model }: { model: CopyModel }) {
  return (
    <p className="mcp-actions">
      <Link href={`${model.item.href}?edit=1#edit`} className="mcp-btn" aria-label={`Edit, ${model.name}`}>
        <PencilLine aria-hidden="true" className="size-3.5" />
        Edit
      </Link>
      <Link href={model.item.href} className="mcp-btn" data-variant="quiet" aria-label={`View copy, ${model.name}`}>
        View copy
      </Link>
    </p>
  );
}

/** What every copy says, in both concepts: the identity first, the edition, then the copy's own facts. */
function Identity({ model, heading: Heading }: { model: CopyModel; heading: "h3" | "h4" }) {
  return (
    <>
      <Heading className="mcp-title">
        <span>{model.platform}</span>
        <span aria-hidden="true" className="mcp-dot">
          ·
        </span>
        <span className="sr-only">, </span>
        <span>{model.region}</span>
      </Heading>
      <p className="mcp-edition" data-identified={model.identified ? "" : undefined}>
        {model.item.privateGame ? "Private game" : model.edition ? model.edition : "Exact edition not identified"}
        {model.copy ? <span className="mcp-copyno"> · Copy {model.copy.number} of {model.copy.total}</span> : null}
      </p>
    </>
  );
}

function Standing({ model }: { model: CopyModel }) {
  return model.standing ? <p className="mcp-standing">{model.standing}</p> : null;
}

/** A: each copy a small display cabinet: its model on a board in a piece of the wall, then its card. */
function CollectorCards({ models }: { models: CopyModel[] }) {
  return (
    <ul className="mca-grid" aria-label="Your copies of this game" data-count={models.length}>
      {models.map((m) => (
        <li key={m.item.key} className="mca-card" data-my-copy="" data-copy-identified={m.identified ? "" : undefined}>
          <figure className="mca-stage open-shelf-wall" style={SHELF_TEXTURES}>
            <div aria-hidden="true" className="mca-light" />
            <div className="mca-display">
              <Model model={m} sizes="(min-width: 640px) 200px, 140px" />
            </div>
            <div aria-hidden="true" className="mca-board">
              <span className="mca-pool" />
              <WoodBoard />
            </div>
            <figcaption className="mcp-drawn">{m.drawn}</figcaption>
          </figure>
          <div className="mca-body">
            <Identity model={m} heading="h3" />
            <Facts model={m} />
            <Standing model={m} />
            <Actions model={m} />
          </div>
        </li>
      ))}
    </ul>
  );
}

/** B: every copy on one continuous board; each copy's plate stands under it, in its own bay. */
function CollectorShelf({ models }: { models: CopyModel[] }) {
  return (
    <div className="mcb-wall open-shelf-wall" style={SHELF_TEXTURES} data-count={models.length}>
      <div aria-hidden="true" className="decor-wall" />
      <ul className="mcb-list" aria-label="Your copies of this game">
        {models.map((m) => (
          <li key={m.item.key} className="mcb-bay" data-my-copy="" data-copy-identified={m.identified ? "" : undefined}>
            <div className="mcb-stage">
              <Model model={m} sizes="(min-width: 640px) 180px, 120px" />
            </div>
            <div aria-hidden="true" className="mcb-board">
              <span className="mcb-pool" />
              <WoodBoard />
            </div>
            <div className="mcb-plate">
              <Identity model={m} heading="h3" />
              <Facts model={m} />
              <Standing model={m} />
              <p className="mcp-drawn">{m.drawn}</p>
              <Actions model={m} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Header({ children, count, platforms, addHref }: { children?: ReactNode; count: number; platforms: number; addHref: string }) {
  return (
    <header className="mcp-head">
      <div>
        <h2 id="game-copies" className="mcp-h2">
          <Library aria-hidden="true" className="size-4 text-muted-foreground" />
          My Copies
        </h2>
        <p className="mcp-summary" data-copies-summary="">
          {ownershipHeadline(count)}
          {platforms > 1 ? ` · ${platforms} platforms` : ""}
        </p>
        {children}
      </div>
      <Link href={addHref} className="mcp-add" data-add-copy="">
        <Plus aria-hidden="true" className="size-4" />
        Add another copy
      </Link>
    </header>
  );
}

export async function MyCopiesPrototype({
  gameId,
  title,
  concept,
  platforms,
  current,
  addHref,
}: {
  gameId: string;
  title: string;
  concept: CopiesConcept;
  platforms: Platform[];
  current: string | null;
  addHref: string;
}) {
  const viewer = await getCurrentViewer().catch(() => null);
  if (!viewer?.handle) return null;
  const [ownership, copies] = await Promise.all([getMyGameOwnership(gameId), getMyCopiesOfGame(gameId, title)]);
  if (!ownership) return null;

  if (ownership.entries.length === 0) {
    return (
      <section aria-labelledby="game-copies" className="mcp" data-mcp={concept} data-state="empty">
        <div className={concept === "a" ? "mca-empty" : "mcb-wall mcb-empty open-shelf-wall"} style={concept === "b" ? SHELF_TEXTURES : undefined}>
          {concept === "b" ? <div aria-hidden="true" className="decor-wall" /> : null}
          <div className="mcp-empty-body">
            <h2 id="game-copies" className="mcp-h2">
              <Library aria-hidden="true" className="size-4 text-muted-foreground" />
              My Copies
            </h2>
            <p className="mcp-summary">Not in your collection yet.</p>
            <Link href={addHref} className="mcp-add" data-add-copy="first">
              <Plus aria-hidden="true" className="size-4" />
              Add your copy
            </Link>
          </div>
          <div aria-hidden="true" className="mcp-empty-board">
            <WoodBoard />
          </div>
        </div>
      </section>
    );
  }

  const preserved = ownership.entries.filter((e) => e.status === "invalid").reduce((sum, e) => sum + e.count, 0);
  const listedPreserved = copies?.items.filter((i) => i.note === copyStatusLabel("invalid")).length ?? 0;
  const shelves = new Map(ownership.entries.map((e) => [e.platform.slug, e.platform.short_name]));
  const models = copies ? copyModels(copies.items, platforms, current) : [];

  return (
    <section aria-labelledby="game-copies" className="mcp" data-mcp={concept} data-state="owned">
      <Header count={ownership.copies} platforms={shelves.size} addHref={addHref} />
      {copies ? (
        concept === "a" ? (
          <CollectorCards models={models} />
        ) : (
          <CollectorShelf models={models} />
        )
      ) : (
        <p className="mcp-missing">Your copies can&apos;t be listed right now. They&apos;re all in your collection.</p>
      )}
      {copies?.truncated ? <p className="mcp-missing">Showing the first {copies.items.length} copies.</p> : null}
      {preserved > listedPreserved ? (
        <p className="mcp-missing flex gap-2">
          <TriangleAlert aria-hidden="true" className="mt-px size-3.5 shrink-0" />
          {preserved - listedPreserved === 1 ? "1 more copy is" : `${preserved - listedPreserved} more copies are`} kept privately after leaving the catalog.
        </p>
      ) : null}
      <footer className="mcp-foot">
        {/* M12b's summary, by release with each one's standing: secondary, under the copies. */}
        <div className="mcp-byrelease">
          <h3 className="mcp-h3">By release</h3>
          <ul aria-label="What you own, by release">
            {ownership.entries.map((entry, index) => (
              <li key={index}>
                <span>
                  {ownershipEntryLine(entry)} <span className="text-muted-foreground">×{entry.count}</span>
                </span>{" "}
                <span className="mcp-byrelease-status">
                  {ownershipStatusLabel(entry.status)}
                  {entry.release_id === null && !entry.catalog_pairing ? " · platform not in the catalog for this game" : ""}
                </span>
              </li>
            ))}
          </ul>
        </div>
        <nav aria-label="Your collection" className="mcp-links">
          <Link href={collectionHref({ ...DEFAULT_PARAMS, query: title.slice(0, 100) })}>See them in your collection</Link>
          {[...shelves].map(([slug, name]) => (
            <Link key={slug} href={`/collection/systems/${slug}`}>
              Your {name} shelf
            </Link>
          ))}
        </nav>
      </footer>
    </section>
  );
}
