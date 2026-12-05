import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 17:1323 "Alert Banner" — inline alert / verification banner: icon + title + body. */
export type AlertTone = "info" | "warning" | "critical" | "success";

const TONE: Record<AlertTone, { box: string; icon: IconName; fg: string }> = {
  info: {
    box: "bg-(--ml-status-info-bg) border-(--ml-status-info-border)",
    icon: "info",
    fg: "text-(--ml-status-info-fg)",
  },
  warning: {
    box: "bg-(--ml-status-warning-bg) border-(--ml-status-warning-border)",
    icon: "alert",
    fg: "text-(--ml-status-warning-fg)",
  },
  critical: {
    box: "bg-(--ml-status-critical-bg) border-(--ml-status-critical-border)",
    icon: "alert",
    fg: "text-(--ml-status-critical-fg)",
  },
  success: {
    box: "bg-(--ml-status-success-bg) border-(--ml-status-success-border)",
    icon: "check",
    fg: "text-(--ml-status-success-fg)",
  },
};

export type AlertBannerProps = {
  tone?: AlertTone;
  title: ReactNode;
  children?: ReactNode;
  icon?: IconName;
  /** Optional trailing action (e.g. a quiet compact Button). */
  action?: ReactNode;
  className?: string;
};

export function AlertBanner({ tone = "info", title, children, icon, action, className }: AlertBannerProps) {
  const t = TONE[tone];
  return (
    <div
      role={tone === "critical" ? "alert" : "status"}
      className={cx(
        "flex w-full items-start gap-(--ml-space-12) rounded-(--ml-radius-md) border px-[14px] py-(--ml-space-12)",
        t.box,
        className,
      )}
    >
      <Icon name={icon ?? t.icon} size={20} className={t.fg} />
      <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
        <p className="t-m-body-strong m-0 text-(--ml-text-primary)">{title}</p>
        {children && <div className="t-m-caption text-(--ml-text-secondary)">{children}</div>}
      </div>
      {action}
    </div>
  );
}
