/* eslint-disable @next/next/no-img-element -- static exported SVG masters, no optimisation needed */

type BrandVariant = "lockup" | "lockup-inverse" | "symbol" | "symbol-mono" | "symbol-small";

const RATIO: Record<BrandVariant, number> = {
  lockup: 177 / 36,
  "lockup-inverse": 177 / 36,
  symbol: 1,
  "symbol-mono": 1,
  "symbol-small": 1,
};

type BrandProps = {
  variant?: BrandVariant;
  /** Rendered height in px. */
  height?: number;
  className?: string;
  /** Lockups carry the wordmark; symbols need an explicit label when not decorative. */
  label?: string;
};

/**
 * MediLink BD angular split-capsule mark, exported from the Figma brand
 * masters (page 02, 10:2–10:18). Use `symbol-small` at 16–24px.
 */
export function Brand({ variant = "lockup", height = 36, className, label }: BrandProps) {
  const width = Math.round(height * RATIO[variant]);
  const alt = label ?? (variant.startsWith("lockup") ? "MediLink BD" : "");
  return (
    <img
      src={`/brand/${variant}.svg`}
      width={width}
      height={height}
      alt={alt}
      className={className}
      draggable={false}
    />
  );
}
