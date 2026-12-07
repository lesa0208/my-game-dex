import Image, { type StaticImageData } from "next/image";
import type { CSSProperties } from "react";

/**
 * V4.1d: the platform's neon sign on the wall, after the owner's neon reference: a slightly
 * slanted shape with rounded corners, outlined by one thin glass tube. The tube is drawn in SVG
 * layers from the outside in: its soft violet light on the wall, the intense violet glow right
 * around it, the tube's lilac glass, and its nearly white core. Inside, a dark violet backing
 * board; behind it, a hint of its depth and its shadow on the wall. The approved logo sits on the
 * board as it is; any light on it is a render-time effect (variant C), the file is never changed.
 *
 *   A  the tube on its dark board: the most restrained light, a gentle slant
 *   B  the reference's slant and a stronger violet light on the wall and the board
 *   C  as B, and the tube's light falling on the logo, so the logo reads as part of the sign
 *
 * One shape for every platform: only the logo (or, without one, the platform's name) changes.
 */
export type NeonVariant = "a" | "b" | "c";

/** The sign's drawing size, in SVG units; it scales with the header. */
export const NEON_W = 300;
export const NEON_H = 116;
/** The room around the shape for its light, in SVG units. */
const MARGIN = 44;

const SLANT: Record<NeonVariant, number> = { a: 12, b: 22, c: 18 };

/** A parallelogram (its top shifted right by `slant`) with rounded corners, inset by `inset`. */
function slantedPath(slant: number, inset: number, radius: number) {
  const k = slant * (1 - (2 * inset) / NEON_H);
  const x0 = inset;
  const y0 = inset;
  const w = NEON_W - 2 * inset;
  const h = NEON_H - 2 * inset;
  const corners: [number, number][] = [
    [x0 + k, y0],
    [x0 + w, y0],
    [x0 + w - k, y0 + h],
    [x0, y0 + h],
  ];
  const r = Math.max(2, radius - inset * 0.6);
  const toward = (from: [number, number], to: [number, number]): [number, number] => {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const len = Math.hypot(dx, dy);
    return [from[0] + (dx / len) * r, from[1] + (dy / len) * r];
  };
  const f = (n: number) => n.toFixed(2);
  let d = "";
  corners.forEach((c, i) => {
    const prev = corners[(i + 3) % 4]!;
    const next = corners[(i + 1) % 4]!;
    const a = toward(c, prev);
    const b = toward(c, next);
    d += `${i === 0 ? "M" : "L"}${f(a[0])},${f(a[1])} Q${f(c[0])},${f(c[1])} ${f(b[0])},${f(b[1])} `;
  });
  return `${d}Z`;
}

const box = `${-MARGIN} ${-MARGIN} ${NEON_W + 2 * MARGIN} ${NEON_H + 2 * MARGIN}`;

/** One layer of the sign: the same drawing box, stacked; blurred layers are blurred as a whole. */
function Layer({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <svg className={`decor-neon-layer ${className}`} viewBox={box} aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export function NeonSign({ logo, text, variant = "b" }: { logo: { src: StaticImageData } | null; text: string; variant?: NeonVariant }) {
  const slant = SLANT[variant];
  const edge = slantedPath(slant, 6, 20);
  const style = { "--neon-margin-x": MARGIN / NEON_W, "--neon-margin-y": MARGIN / NEON_H, "--neon-slant": slant / NEON_W, ...(logo ? { "--logo": `url(${logo.src.src})` } : {}) } as CSSProperties;

  return (
    <div className="decor-neon" data-variant={variant} style={style}>
      <span className="decor-neon-ambient" />
      <span className="decor-neon-pool" />
      <Layer className="decor-neon-shadow">
        <path d={edge} />
      </Layer>
      <Layer className="decor-neon-depth">
        <path d={edge} />
      </Layer>
      <Layer className="decor-neon-board">
        <path d={edge} />
      </Layer>
      <Layer className="decor-neon-wallglow">
        <path d={edge} />
      </Layer>
      <Layer className="decor-neon-glow">
        <path d={edge} />
      </Layer>
      <Layer className="decor-neon-tube">
        <path className="decor-neon-glass" d={edge} />
        <path className="decor-neon-core" d={edge} />
      </Layer>
      <span className="decor-neon-content">
        {logo ? (
          <span className="decor-neon-logo-wrap">
            <Image src={logo.src} alt="" sizes="260px" draggable={false} className="decor-neon-logo" />
            {variant === "c" ? <span className="decor-neon-logo-light" /> : null}
          </span>
        ) : (
          <span className="decor-neon-text">{text}</span>
        )}
      </span>
    </div>
  );
}
