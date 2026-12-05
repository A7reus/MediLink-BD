import Link from "next/link";
import type { ButtonHTMLAttributes, ComponentProps, ReactNode, Ref } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/**
 * Figma 12:226 "Button" (comfortable, 48px) and 12:247 "Button/Compact" (staff, 34px).
 * Figma `style` → `variant`; Figma `state` Hover/Pressed/Focus are CSS states, Disabled and
 * Loading are the real `disabled` / `loading` props. Compact is `size="compact"`.
 */
export type ButtonVariant = "primary" | "secondary" | "quiet" | "danger";
export type ButtonSize = "comfortable" | "compact";

type StyleOptions = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  className?: string;
};

const SIZE: Record<ButtonSize, string> = {
  comfortable: "h-[48px] px-(--ml-space-20) rounded-(--ml-radius-md) t-m-button",
  compact: "h-[34px] px-(--ml-space-12) rounded-(--ml-radius-sm) t-s-button",
};

const ICON_SIZE: Record<ButtonSize, number> = { comfortable: 20, compact: 16 };

/* Default (rest) fill + text per variant. */
const REST: Record<ButtonVariant, string> = {
  primary: "bg-(--ml-bg-brand) text-(--ml-text-on-brand)",
  secondary: "bg-(--ml-bg-base) border border-(--ml-border-strong) text-(--ml-text-primary)",
  quiet: "text-(--ml-text-brand)",
  danger: "bg-(--ml-status-critical-fg) text-(--ml-text-on-brand)",
};

const HOVER: Record<ButtonVariant, string> = {
  primary: "hover:bg-(--ml-bg-brand-hover)",
  secondary: "hover:bg-(--ml-bg-subtle)",
  quiet: "hover:bg-(--ml-bg-brand-faint)",
  danger: "hover:bg-(--ml-status-critical-strong)",
};

/* Figma "Pressed" exists only on the comfortable set. */
const PRESSED: Record<ButtonVariant, string> = {
  primary: "active:bg-(--ml-bg-brand-strong)",
  secondary: "active:bg-(--ml-bg-muted)",
  quiet: "active:bg-(--ml-bg-brand-subtle)",
  danger: "active:bg-(--ml-status-critical-strong)",
};

/* Compact has no Pressed variant in Figma: pressing keeps the Hover fill. */
const PRESSED_COMPACT: Record<ButtonVariant, string> = {
  primary: "active:bg-(--ml-bg-brand-hover)",
  secondary: "active:bg-(--ml-bg-subtle)",
  quiet: "active:bg-(--ml-bg-brand-faint)",
  danger: "active:bg-(--ml-status-critical-strong)",
};

const ICON_COLOR: Record<ButtonVariant, string> = {
  primary: "text-(--ml-icon-on-brand)",
  secondary: "text-(--ml-icon-primary)",
  quiet: "text-(--ml-icon-brand)",
  danger: "text-(--ml-icon-on-brand)",
};

/** Class string for anything that should look like a Button (e.g. a `<Link>`). */
export function buttonClasses({
  variant = "primary",
  size = "comfortable",
  disabled,
  loading,
  fullWidth,
  className,
}: StyleOptions = {}) {
  return cx(
    "ml-press inline-flex shrink-0 cursor-pointer items-center justify-center gap-(--ml-space-8) whitespace-nowrap no-underline select-none",
    // Figma Focus: 2px border/focus stroke inside the edge + global focus ring.
    "focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-(--ml-border-focus)",
    SIZE[size],
    fullWidth && "w-full [--ml-press-scale:0.985]",
    disabled
      ? cx("cursor-not-allowed text-(--ml-text-disabled)", variant !== "quiet" && "bg-(--ml-bg-muted)")
      : cx(
          REST[variant],
          loading
            ? "cursor-progress opacity-85"
            : cx(HOVER[variant], size === "comfortable" ? PRESSED[variant] : PRESSED_COMPACT[variant]),
        ),
    className,
  );
}

function ButtonContent({
  variant,
  size,
  icon,
  disabled,
  loading,
  children,
}: {
  variant: ButtonVariant;
  size: ButtonSize;
  icon?: IconName;
  disabled?: boolean;
  loading?: boolean;
  children?: ReactNode;
}) {
  const iconName: IconName | undefined = loading ? "refresh" : icon;
  return (
    <>
      {iconName && (
        <Icon
          name={iconName}
          size={ICON_SIZE[size]}
          className={cx(
            disabled ? "text-(--ml-icon-disabled)" : ICON_COLOR[variant],
            loading && "animate-spin",
          )}
        />
      )}
      {children}
    </>
  );
}

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Leading icon (Figma instance-swap `icon/*`). Replaced by the spinner while loading. */
  icon?: IconName;
  /** Figma state "Loading": shows the refresh spinner, sets aria-busy and blocks clicks. */
  loading?: boolean;
  fullWidth?: boolean;
  ref?: Ref<HTMLButtonElement>;
  children?: ReactNode;
};

export function Button({
  variant = "primary",
  size = "comfortable",
  icon,
  loading = false,
  disabled = false,
  fullWidth,
  type = "button",
  className,
  onClick,
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-disabled={loading || undefined}
      onClick={(e) => {
        if (loading) {
          e.preventDefault();
          return;
        }
        onClick?.(e);
      }}
      className={buttonClasses({ variant, size, disabled, loading, fullWidth, className })}
      {...rest}
    >
      <ButtonContent variant={variant} size={size} icon={icon} disabled={disabled} loading={loading}>
        {children}
      </ButtonContent>
    </button>
  );
}

export type ButtonLinkProps = Omit<ComponentProps<typeof Link>, "children"> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  icon?: IconName;
  fullWidth?: boolean;
  children?: ReactNode;
};

/** Navigation that looks like a Button. Uses `next/link`. */
export function ButtonLink({
  variant = "primary",
  size = "comfortable",
  icon,
  fullWidth,
  className,
  children,
  ...rest
}: ButtonLinkProps) {
  return (
    <Link className={buttonClasses({ variant, size, fullWidth, className })} {...rest}>
      <ButtonContent variant={variant} size={size} icon={icon}>
        {children}
      </ButtonContent>
    </Link>
  );
}
