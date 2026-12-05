import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 12:342 "Chip" — 36px filter / radius chip with a 44px hit area. Toggle via aria-pressed. */
export type ChipProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  selected?: boolean;
  icon?: IconName;
  children: ReactNode;
};

export function Chip({ selected = false, icon, type = "button", className, children, ...rest }: ChipProps) {
  return (
    <button
      type={type}
      aria-pressed={selected}
      className={cx(
        "t-m-label ml-press relative inline-flex h-[36px] shrink-0 cursor-pointer items-center gap-[6px] rounded-(--ml-radius-md) border px-(--ml-space-12) whitespace-nowrap",
        "after:absolute after:inset-x-0 after:-inset-y-1 after:content-['']",
        "disabled:cursor-not-allowed disabled:text-(--ml-text-disabled)",
        selected
          ? "border-(--ml-border-brand) bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)"
          : "border-(--ml-border-default) bg-(--ml-bg-base) text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)",
        className,
      )}
      {...rest}
    >
      {icon && (
        <Icon
          name={icon}
          size={16}
          className={selected ? "text-(--ml-icon-brand)" : "text-(--ml-icon-secondary)"}
        />
      )}
      {children}
    </button>
  );
}
