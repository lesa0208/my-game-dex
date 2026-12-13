import { Plus } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";

import { editionText } from "@/components/catalog/release-picker";
import { ConsoleArt } from "@/components/shelf/console-art";
import { ApprovedLabel, BlankLabel } from "@/components/shelf/game-media";
import { shellFor } from "@/components/shelf/media-shells";
import { regionLabel } from "@/features/catalog/format";
import { releaseMoreFacts, releaseSummaryFacts } from "@/features/catalog/release-details";
import type { PickerRelease } from "@/features/catalog/types";
import type { ShelfLabel } from "@/features/shelf/browse";
import { type GameImage, LICENSE_LABELS } from "@/features/media/game-images";
import { consoleFor, releaseMedia } from "@/features/shelf/copies";
import { cn } from "@/lib/utils";

// Physical Releases 2.0 (Phase 4A), compact since V5.4: one physical edition as a card. What's on
// it is what the catalog records, and nothing else. The physical object leads: an approved photo
// of exactly this release, credited; else the system's shell with exactly this release's approved
// label (D15), else blank (no title, no generated label art, no words); else, for a format with no
// drawn shell, a plain neutral shape. Then what identifies the release, then the rest of its facts.

/** The stage the object stands in: every card's is the same shape, so a grid lines up. */
const STAGE = { width: 5, height: 4 };

/**
 * The object's width as a share of the stage, so it fits the stage at its own proportions
 * (a wide SNES cartridge fills the width, a tall NES one the height). Never stretched.
 */
function fitWidth(aspect: number) {
  return `${Math.min(1, (aspect * STAGE.height) / STAGE.width) * 100}%`;
}

/**
 * The release's physical object, on its stage. Decorative when it's a shell or plain shape
 * (the card's text says what it is); a photo has its alt text.
 */
export function ReleaseMedia({ release, image, label = null, sizes = "(min-width: 640px) 13rem, 60vw" }: { release: PickerRelease; image: GameImage | null; label?: ShelfLabel | null; sizes?: string }) {
  const stage = "relative flex aspect-[5/4] w-full items-center justify-center";
  if (image) {
    return (
      <div className={stage} data-release-media={`photo:${image.id}`}>
        <Image
          src={`/${image.file}`}
          alt={image.alt}
          width={image.width}
          height={image.height}
          sizes={sizes}
          className="h-auto drop-shadow-[0_14px_18px_rgb(0_0_0/0.55)]"
          style={{ width: fitWidth(image.width / image.height) }}
        />
      </div>
    );
  }
  const media = releaseMedia(release);
  if (media) {
    const shell = shellFor(media.kind, media.region);
    return (
      <div aria-hidden="true" className={stage} data-release-media={`shell:${media.kind}:${media.region}`} data-label={label ? "approved" : "blank"}>
        <span className="absolute inset-x-[18%] bottom-[6%] h-3 rounded-[50%] bg-black/60 blur-md" />
        <div className="relative drop-shadow-[0_14px_18px_rgb(0_0_0/0.55)]" style={{ width: fitWidth(shell.image.width / shell.image.height) }}>
          <Image src={shell.image} alt="" sizes={sizes} draggable={false} className={cn("block h-auto w-full", !label && "opacity-90 grayscale-[30%]")} />
          {/* V5.4 (D15): exactly this release's approved label, printed in the recess; else the recess blank: no
              title, no generated art, no words. A keep case shows its own empty insert. */}
          {label ? (
            <ApprovedLabel label={label} shell={shell} sizes="96px" style={{ left: `${shell.label.left}%`, top: `${shell.label.top}%`, width: `${shell.label.width}%`, height: `${shell.label.height}%` }} />
          ) : shell.blank === "insert" ? null : (
            <BlankLabel radius={shell.radius} tone={shell.blank} style={{ left: `${shell.label.left}%`, top: `${shell.label.top}%`, width: `${shell.label.width}%`, height: `${shell.label.height}%` }} />
          )}
        </div>
      </div>
    );
  }
  // No drawn shell for this release (a Japanese Master System cartridge, a Sega Card, a format the shelves don't
  // draw): a plain shape of the format's kind, never a guessed shell.
  const disc = release.format?.category === "optical_disc";
  return (
    <div aria-hidden="true" className={stage} data-release-media="placeholder">
      <span className="absolute inset-x-[22%] bottom-[6%] h-3 rounded-[50%] bg-black/60 blur-md" />
      <div
        className="relative rounded-lg border border-white/12 bg-[linear-gradient(160deg,#2f2a3c,#17141f)] shadow-[0_14px_18px_rgb(0_0_0/0.5)]"
        style={{ width: fitWidth(disc ? 5 / 7 : 5 / 4), aspectRatio: disc ? "5 / 7" : "5 / 4" }}
      />
    </div>
  );
}

/** The photo's credit, under the facts: what it shows, its source and its terms. */
function PhotoCredit({ image }: { image: GameImage }) {
  return (
    <p className="mt-3 text-xs leading-relaxed text-muted-foreground" data-release-photo-credit="">
      Photo: this release, not necessarily your copy. {image.attribution ? `${image.attribution}. ` : ""}
      {image.source.url ? (
        <a href={image.source.url} className="underline underline-offset-2 hover:text-foreground" rel="noopener noreferrer" target="_blank">
          {image.source.name}
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      ) : (
        image.source.name
      )}
      {" · "}
      {LICENSE_LABELS[image.license]}: {image.licenseDetail}
    </p>
  );
}

/** The edition to show: none for the standard edition; any other, or a standard one with its own name. */
function shownEdition(edition: PickerRelease["edition"]) {
  if (!edition || (edition.kind === "standard" && (!edition.name || edition.name === "Standard"))) return null;
  return editionText(edition);
}

/** A short name for the release, for its actions' accessible names: "SNES, PAL, UKV". */
export function releaseName(release: PickerRelease) {
  return [release.platform.shortName, regionLabel(release.region), shownEdition(release.edition), release.variantName].filter(Boolean).join(", ");
}

/** What the card's surroundings already say, so the card doesn't repeat it visibly (it stays in its name). */
export type EditionContext = {
  /** Show the platform on the card (the shared "Other platforms" group): its own group names it otherwise. */
  platform: boolean;
  /** Show the region on the card: a region row, or a platform with one region, names it otherwise. */
  region: boolean;
};

/**
 * V5.4 Editions: one physical edition as a compact card (the approved V5.2b design). The object
 * leads, small, on its stage: this exact edition's approved label on its own shell (D15), else the
 * shell blank, else the neutral shape (ReleaseMedia). Then its name: the edition, or for the
 * standard edition the region (a "Standard" label is never invented); the platform and region
 * are shown only where the group around it doesn't already say them, and are always in the
 * heading's accessible name. Then the product code, the facts as recorded (format, packaging,
 * barcode, date, publisher) on one quiet line, the title on the box, More details, the
 * collector's copies of exactly this edition, and the actions: Want this edition and Add to
 * collection, unchanged.
 */
export function EditionCard({
  release,
  image,
  label,
  addHref,
  heading,
  show,
  current,
  owned,
  action,
}: {
  release: PickerRelease;
  image: GameImage | null;
  /** This exact edition's approved label (editionLabel), or null. */
  label: ShelfLabel | null;
  /** The step-by-step add of a copy, with this release already chosen. */
  addHref: string;
  heading: "h4" | "h5";
  show: EditionContext;
  /** The hero's platform and edition, so the card can be marked as theirs. */
  current: { platform: string | null; release: string | null };
  /** The signed-in collector's copies of this release (streamed on its own; empty otherwise). */
  owned?: ReactNode;
  /** Want this release (streamed on its own; empty when signed out). */
  action?: ReactNode;
}) {
  const edition = shownEdition(release.edition);
  const region = regionLabel(release.region);
  const productCode = release.identifiers.productCode;
  // The product code has its own place under the name; the other facts make one line.
  const facts = releaseSummaryFacts(release).filter((fact) => fact.key !== "product_code");
  const more = releaseMoreFacts(release);
  const consoleKind = consoleFor(release.platform.slug);
  const headingId = `release-${release.id}`;
  const Heading = heading;
  // Without a named edition the region is the card's name, so it isn't repeated above it.
  const regionShown = show.region && Boolean(edition);
  return (
    <article
      aria-labelledby={headingId}
      className="ged-card"
      data-release-card={release.id}
      data-release-platform={release.platform.slug}
      data-release-region={release.region.code}
      data-label={label ? "approved" : "blank"}
      data-current-platform={release.platform.slug === current.platform ? "" : undefined}
      data-current-release={release.id === current.release ? "" : undefined}
    >
      <div className="ged-card-media">
        <ReleaseMedia release={release} image={image} label={label} sizes="96px" />
      </div>
      <div className="ged-card-body">
        <Heading id={headingId} className="ged-card-title">
          <span className={cn("ged-card-id", !show.platform && !regionShown && "sr-only")}>
            {show.platform && consoleKind ? <ConsoleArt kind={consoleKind} sizes="24px" className="ged-card-console" /> : null}
            <span className={cn(!show.platform && "sr-only")}>{release.platform.shortName}</span>
            {edition ? <span className={cn("ged-card-region", !regionShown && "sr-only")}>{region}</span> : null}
          </span>
          {edition ? (
            <span className="ged-card-name" data-release-edition="">
              {edition}
            </span>
          ) : (
            <span className="ged-card-name">{region}</span>
          )}
        </Heading>
        {release.id === current.release ? <p className="sr-only">The edition shown at the top of this page.</p> : null}
        {release.variantName ? (
          <p className="ged-card-variant" data-release-variant="">
            Variant: {release.variantName}
          </p>
        ) : null}
        {productCode ? (
          <p className="ged-card-code" data-release-product-code="">
            <span className="sr-only">Product code</span>
            <span>{productCode}</span>
          </p>
        ) : null}
        {facts.length ? (
          <dl className="ged-card-facts" data-release-facts="">
            {facts.map((fact) => (
              <div key={fact.key} data-fact={fact.key}>
                <dt className="sr-only">{fact.label}</dt>
                <dd className={cn(fact.key === "barcode" && "ged-card-mono")}>{fact.value}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="ged-card-facts" data-release-facts="none">
            No further details recorded.
          </p>
        )}
        {release.localTitle ? (
          <p className="ged-card-local" data-release-local-title="">
            Title on the box: <span>{release.localTitle}</span>
          </p>
        ) : null}
        {label ? <p className="ged-card-art">Approved label of this edition</p> : null}
        {image ? <PhotoCredit image={image} /> : null}
        {owned ? <div className="ged-card-owned empty:hidden">{owned}</div> : null}
        {more.length ? (
          <details className="ged-card-more" data-release-more="">
            <summary>
              More details
              <Plus aria-hidden="true" className="ged-card-more-icon" />
            </summary>
            <dl>
              {more.map((fact) => (
                <div key={fact.key} className="contents" data-fact={fact.key}>
                  <dt>{fact.label}</dt>
                  <dd>{fact.value}</dd>
                </div>
              ))}
            </dl>
          </details>
        ) : null}
      </div>

      {/* The collector's actions: a wish for this edition, or a copy of it for their collection (unchanged flows). */}
      <div className="ged-card-actions" data-release-actions="">
        {action ? <div className="ged-card-want empty:hidden">{action}</div> : null}
        {release.exactCopy ? (
          <Link href={addHref} scroll={false} className="ged-card-add" data-release-add="" data-exact="">
            <Plus aria-hidden="true" className="size-4" />
            {/* V5.6: "Add another copy" once the collector owns this edition (its streamed ownership note is in the
                card); the same exact-release add either way. Only one of the two is ever displayed, or named. */}
            <span className="ged-card-add-first">Add to collection</span>
            <span className="ged-card-add-more">Add another copy</span>
            <span className="sr-only">, a copy of this release: {releaseName(release)}</span>
          </Link>
        ) : (
          // 4B-1c: not confirmed by accepted evidence now, so never presented as one a copy can be.
          <Link href={addHref} scroll={false} className="ged-card-add" data-release-add="unavailable">
            <Plus aria-hidden="true" className="size-4" />
            Add your copy
            <span className="sr-only">, without this release as its exact release: {releaseName(release)}</span>
          </Link>
        )}
      </div>
      {!release.exactCopy ? (
        <p className="ged-card-unconfirmed" data-release-exact-copy="unavailable">
          Not yet confirmed for exact-copy tracking
        </p>
      ) : null}
    </article>
  );
}
