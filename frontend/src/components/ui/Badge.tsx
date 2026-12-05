import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 12:317 "Badge" — status is always text + icon, never colour alone. 4px radius. */
export type BadgeTone = "success" | "warning" | "critical" | "info" | "neutral" | "brand";

const TONE: Record<BadgeTone, string> = {
  success: "bg-(--ml-status-success-bg) text-(--ml-status-success-fg)",
  warning: "bg-(--ml-status-warning-bg) text-(--ml-status-warning-fg)",
  critical: "bg-(--ml-status-critical-bg) text-(--ml-status-critical-fg)",
  info: "bg-(--ml-status-info-bg) text-(--ml-status-info-fg)",
  neutral: "bg-(--ml-bg-muted) text-(--ml-text-secondary)",
  brand: "bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)",
};

export const BADGE_ICON: Record<BadgeTone, IconName> = {
  success: "check",
  warning: "alert",
  critical: "alert",
  info: "info",
  neutral: "clock",
  brand: "shield",
};

export type BadgeProps = {
  tone?: BadgeTone;
  /** Override the tone's default icon. */
  icon?: IconName;
  showIcon?: boolean;
  className?: string;
  children: ReactNode;
};

export function Badge({ tone = "success", icon, showIcon = true, className, children }: BadgeProps) {
  return (
    <span
      className={cx(
        "t-m-caption-strong inline-flex shrink-0 items-center gap-(--ml-space-4) rounded-(--ml-radius-xs) px-(--ml-space-8) py-[3px] whitespace-nowrap",
        TONE[tone],
        className,
      )}
    >
      {showIcon && <Icon name={icon ?? BADGE_ICON[tone]} size={14} />}
      {children}
    </span>
  );
}
