import type { ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 12:276 "Icon Button": style Outline | Ghost | Brand × size Comfortable (44) | Compact (32). */
export type IconButtonVariant = "outline" | "ghost" | "brand";
export type IconButtonSize = "comfortable" | "compact";

const VARIANT: Record<IconButtonVariant, string> = {
  outline:
    "bg-(--ml-bg-base) border border-(--ml-border-default) text-(--ml-icon-primary) hover:bg-(--ml-bg-subtle)",
  ghost: "text-(--ml-icon-secondary) hover:bg-(--ml-bg-subtle)",
  brand: "bg-(--ml-bg-brand) text-(--ml-icon-on-brand) hover:bg-(--ml-bg-brand-hover)",
};

const SIZE: Record<IconButtonSize, string> = {
  comfortable: "size-[44px] rounded-(--ml-radius-md)",
  compact: "size-[32px] rounded-(--ml-radius-sm)",
};

export type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  icon: IconName;
  /** Required accessible name (Figma: "Always pair with an accessible label"). */
  label: string;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
};

export function IconButton({
  icon,
  label,
  variant = "outline",
  size = "comfortable",
  type = "button",
  className,
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      aria-label={label}
      title={label}
      className={cx(
        "ml-press inline-flex shrink-0 cursor-pointer items-center justify-center disabled:cursor-not-allowed disabled:text-(--ml-icon-disabled)",
        SIZE[size],
        VARIANT[variant],
        className,
      )}
      {...rest}
    >
      <Icon name={icon} size={size === "comfortable" ? 24 : 18} />
    </button>
  );
}
