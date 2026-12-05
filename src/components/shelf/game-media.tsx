import Image from "next/image";

import type { DrawnMedia, MediaKind, ShelfLabel } from "@/features/shelf/browse";
import { cn } from "@/lib/utils";

import { frameAspect, isRepresentative, type Shell, shellFor } from "./media-shells";

// A game's physical media in two layers: the system's original shell, from the owner's
// reference art (see media-shells.ts), and the label recess over it. UX-7 (product owner):
// the recess carries only the exact release's approved label (the label pilot); without one
// it is left blank, on every shell, as the SNES cartridge already was. No label art is ever
// generated. A copy whose shell the record doesn't decide gets a neutral placeholder.

/** The label recess left blank, as on a release card without approved artwork (release-card.tsx). */
function BlankLabel({ radius, style, tone = "dark" }: { radius: string; style: React.CSSProperties; tone?: "dark" | "light" }) {
  return (
    <div
      className={cn(
        "absolute",
        tone === "light" ? "bg-[linear-gradient(160deg,#dedbd4,#cfcbc3)] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.12)]" : "bg-[linear-gradient(160deg,#2a2536,#1a1722)] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.5)]",
      )}
      style={{ ...style, borderRadius: radius }}
    />
  );
}

/**
 * The release's own approved label (the label pilot), printed in the shell's recess: the scan
 * fills the recess exactly (its proportions were checked against the recess, so object-fit
 * cover crops at most a sliver and never stretches it), clipped to the recess's corners. Over
 * it, the faint sheen of a nearly matte paper sticker and the recess's shadowed edge, so it
 * reads as stuck into the plastic rather than floating on it. The shell's own highlight stays
 * underneath, as with every label.
 */
function ApprovedLabel({ label, shell, sizes, style }: { label: ShelfLabel; shell: Shell; sizes: string; style: React.CSSProperties }) {
  const { radius } = shell;
  return (
    <div data-label-image={label.id} className="absolute overflow-hidden" style={{ ...style, borderRadius: radius }}>
      <Image src={label.src} alt="" width={label.width} height={label.height} sizes={sizes} unoptimized={label.src.startsWith("data:")} draggable={false} className="absolute inset-0 size-full object-cover" />
      {shell.blank === "insert" ? (
        // V3.1: a keep case's front cover sits under its clear sleeve: a glossier sheen than a paper
        // label's, with the sleeve's bright edge along the hinge. Drawn, not taken from the case's
        // photograph, so nothing printed on the empty insert (a header band) shows through the cover.
        <div
          data-cover-sleeve=""
          className="pointer-events-none absolute inset-0 bg-[linear-gradient(90deg,rgb(255_255_255/0.14)_0%,rgb(255_255_255/0.03)_3%,transparent_6%),linear-gradient(124deg,rgb(255_255_255/0.16)_0%,rgb(255_255_255/0.05)_26%,transparent_42%,transparent_72%,rgb(255_255_255/0.06)_88%,transparent_100%)]"
        />
      ) : (
        <div className="pointer-events-none absolute inset-0 bg-[linear-gradient(118deg,rgb(255_255_255/0.1)_0%,rgb(255_255_255/0.03)_32%,transparent_50%,transparent_80%,rgb(0_0_0/0.1)_100%)]" />
      )}
      <div className="pointer-events-none absolute inset-0 rounded-[inherit] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.35),inset_0_1px_2px_rgb(0_0_0/0.35)]" />
    </div>
  );
}

/** The placeholder's shape when its system has no shelf frame: a little wider than tall. */
const PLACEHOLDER_ASPECT = 1.3;

/**
 * A copy's physical media, sized by its parent's width: the original shell `media` names, with
 * its release's approved label in the recess, else a blank recess. When `media` is null (the
 * shell isn't decided by the record) it is a plain, neutral placeholder of the shelf's shape,
 * never a guessed shell. `seed`, `title` and `systemLabel` name the item for its callers;
 * nothing of them is printed (UX-7). Decorative: callers give the accessible name. `sizes` is the rendered
 * width, for the image's responsive sources. `frame` stands it in a box shared by every
 * item on the shelf, so mixed shells line up. `interactive` gives it a soft glow on its
 * parent link's hover and focus. `blank` (M19, a private game's copy) leaves the label recess
 * blank: no title, no generated art, no words, as a release without approved artwork is drawn.
 */
export function GameMedia({
  media,
  frame = null,
  sizes = "160px",
  priority = false,
  interactive = false,
  blank = false,
  label = null,
  className,
}: {
  media: DrawnMedia | null;
  frame?: MediaKind | null;
  seed: string;
  title: string;
  systemLabel: string;
  sizes?: string;
  priority?: boolean;
  interactive?: boolean;
  blank?: boolean;
  /** The label pilot: the release's approved label, printed in the shell's recess. Never on a blank or placeholder item. */
  label?: ShelfLabel | null;
  className?: string;
}) {
  const printed = media && !blank ? label : null;
  const object = media ? (
    <ShellObject media={media} sizes={sizes} priority={priority} interactive={interactive} label={printed} />
  ) : (
    <div
      className={cn(
        "relative w-full rounded-[5%/6%] border border-white/12 bg-[linear-gradient(160deg,#3a3a42,#24242a_55%,#1b1b20)] media-shadow",
        interactive && "group-hover:media-glow group-focus-visible:media-glow",
      )}
      style={{ aspectRatio: frame ? Math.max(frameAspect(frame), 0.75) : PLACEHOLDER_ASPECT }}
    >
      <div className="pointer-events-none absolute inset-0 rounded-[inherit] bg-[linear-gradient(118deg,rgb(255_255_255/0.1)_0%,transparent_40%)]" />
      <BlankLabel radius="3%" style={{ left: "9%", top: "9%", width: "82%", height: "74%" }} />
    </div>
  );

  return (
    <div
      aria-hidden="true"
      // Which shell was drawn ("snes-cart:PAL", or "placeholder"), for the app checks.
      data-media={media ? `${media.kind}:${media.region}` : "placeholder"}
      // "approved" when the release's approved label is printed in the recess (the label pilot),
      // else "blank" (UX-7: never generated).
      data-label={printed ? "approved" : "blank"}
      // V3.1: a case's packaging variant, when its packaging is known ("blue"); and "representative" when the
      // shell is the platform's standard case rather than this release's verified packaging.
      data-media-variant={media?.variant}
      data-media-basis={media && isRepresentative(media.kind) ? "representative" : undefined}
      className={cn("relative w-full select-none", frame && "flex items-end", className)}
      style={frame ? { aspectRatio: frameAspect(frame) } : undefined}
    >
      {/* Contact shadow where the object meets the shelf. */}
      <span className="pointer-events-none absolute inset-x-[6%] bottom-0 h-[6px] translate-y-1/2 rounded-[50%] bg-black/60 blur-[3px]" />
      {object}
    </div>
  );
}

function ShellObject({
  media,
  sizes,
  priority,
  interactive,
  label: printed,
}: {
  media: DrawnMedia;
  sizes: string;
  priority: boolean;
  interactive: boolean;
  label: ShelfLabel | null;
}) {
  const shell = shellFor(media.kind, media.region, media.variant);
  const { label } = shell;
  const recess = { left: `${label.left}%`, top: `${label.top}%`, width: `${label.width}%`, height: `${label.height}%` };
  return (
    <div className={cn("relative w-full media-shadow", interactive && "group-hover:media-glow group-focus-visible:media-glow")}>
      <Image src={shell.image} alt="" sizes={sizes} priority={priority} draggable={false} className="block h-auto w-full" />
      {/* Molded plastic: one soft highlight from the shelf light, kept to the shell's own
          outline and under the label, so the print stays untouched. */}
      <div
        className="pointer-events-none absolute inset-0 bg-[linear-gradient(118deg,rgb(255_255_255/0.13)_0%,rgb(255_255_255/0.035)_30%,transparent_48%,transparent_78%,rgb(0_0_0/0.12)_100%)]"
        style={{ maskImage: `url(${shell.image.src})`, maskSize: "100% 100%", WebkitMaskImage: `url(${shell.image.src})`, WebkitMaskSize: "100% 100%" }}
      />
      {printed ? (
        <ApprovedLabel label={printed} shell={shell} sizes={sizes} style={recess} />
      ) : shell.blank === "insert" ? null : (
        <BlankLabel radius={shell.radius} tone={shell.blank} style={recess} />
      )}
    </div>
  );
}
