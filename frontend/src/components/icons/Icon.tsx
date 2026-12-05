import { ICONS, type IconName } from "./icon-data";

export type { IconName };

type IconProps = {
  name: IconName;
  /** Rendered square size in px (Figma uses 12/14/16/18/20/22/24/26). */
  size?: number;
  className?: string;
  /** Accessible label. Omit for decorative icons (aria-hidden). */
  label?: string;
};

/**
 * MediLink BD sharp icon set (74 hand-built Figma vectors, 24px grid,
 * 1.8px square-capped mitered strokes). Colour follows `currentColor`.
 */
export function Icon({ name, size = 24, className, label }: IconProps) {
  const icon = ICONS[name];
  return (
    <svg
      width={size}
      height={size}
      viewBox={icon.viewBox}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={["shrink-0", className].filter(Boolean).join(" ")}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
      dangerouslySetInnerHTML={{ __html: icon.body }}
    />
  );
}

export const ICON_NAMES = Object.keys(ICONS) as IconName[];
