import { cx } from "@/lib/cx";

/** Figma 12:402 "Avatar" — 36px circle. `masked` hides identity for donor privacy ("D•"). */
export type AvatarProps = {
  type?: "initials" | "masked";
  initials: string;
  /** Accessible name; defaults to the initials. Pass "" when a parent already names it. */
  label?: string;
  className?: string;
};

export function Avatar({ type = "initials", initials, label, className }: AvatarProps) {
  const masked = type === "masked";
  const text = masked ? `${initials.slice(0, 1)}•` : initials;
  return (
    <span
      role={label === "" ? undefined : "img"}
      aria-hidden={label === "" ? true : undefined}
      aria-label={label === "" ? undefined : (label ?? (masked ? "Masked donor" : initials))}
      className={cx(
        "t-m-label-strong inline-flex size-[36px] shrink-0 items-center justify-center rounded-(--ml-radius-full)",
        masked
          ? "bg-(--ml-bg-muted) text-(--ml-text-secondary)"
          : "bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)",
        className,
      )}
    >
      <span aria-hidden>{text}</span>
    </span>
  );
}
