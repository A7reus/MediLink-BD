"use client";

import type { ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { formatNumber, useLocale, useT, type MessageKey } from "@/i18n";
import { cx } from "@/lib/cx";
import { formatBDT } from "@/domain/core";
import type { OrderStatus } from "@/domain/types";

/** Staff card surface (Figma: white, 1px staff border, radius 8, 16px padding). */
export function Panel({
  children,
  className,
  dashed,
  ...rest
}: {
  children: ReactNode;
  className?: string;
  dashed?: boolean;
} & React.HTMLAttributes<HTMLElement>) {
  return (
    <section
      className={cx(
        "flex min-w-0 flex-col rounded-(--ml-radius-md) border p-(--ml-space-16)",
        dashed
          ? "border-dashed border-(--ml-border-strong) bg-(--ml-bg-staff)"
          : "border-(--ml-border-staff) bg-(--ml-bg-base)",
        className,
      )}
      {...rest}
    >
      {children}
    </section>
  );
}

export function PanelTitle({
  title,
  sub,
  action,
  id,
}: {
  title: ReactNode;
  sub?: ReactNode;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <div className="flex items-start gap-(--ml-space-12)">
      <div className="min-w-0 flex-1">
        <h2 id={id} className="t-s-section m-0 text-(--ml-text-primary)">
          {title}
        </h2>
        {sub && <p className="t-s-caption m-0 mt-[2px] text-(--ml-text-secondary)">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

const PILL = {
  brand: "bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)",
  info: "bg-(--ml-status-info-bg) text-(--ml-status-info-fg)",
  warning: "bg-(--ml-status-warning-bg) text-(--ml-status-warning-fg)",
  success: "bg-(--ml-status-success-bg) text-(--ml-status-success-fg)",
  critical: "bg-(--ml-status-critical-bg) text-(--ml-status-critical-fg)",
  neutral: "bg-(--ml-bg-muted) text-(--ml-text-secondary)",
} as const;
export type PillTone = keyof typeof PILL;

/** Small flat status label (Figma "Reserved", "Rx", "Simulated", "Authorized (demo)"). */
export function Pill({
  tone = "neutral",
  icon,
  children,
  className,
}: {
  tone?: PillTone;
  icon?: IconName;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "t-s-caption inline-flex shrink-0 items-center gap-(--ml-space-4) rounded-(--ml-radius-xs) px-(--ml-space-8) py-[3px] whitespace-nowrap",
        PILL[tone],
        className,
      )}
    >
      {icon && <Icon name={icon} size={12} />}
      {children}
    </span>
  );
}

export const ORDER_TONE: Record<OrderStatus, PillTone> = {
  rx_review: "warning",
  reserved: "info",
  accepted: "neutral",
  ready: "success",
  dispatched: "brand",
  completed: "success",
  rejected: "critical",
  cancelled: "neutral",
  expired: "neutral",
};

export function useMoney() {
  const locale = useLocale();
  return (paisa: number) => formatNumberish(formatBDT(paisa), locale);
}

const formatNumberish = (s: string, locale: "en" | "bn") =>
  locale === "bn" ? s.replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[Number(d)]) : s;

export function useNum() {
  const locale = useLocale();
  return (n: number) => formatNumber(n, locale);
}

/** Visually hidden data table that mirrors a chart for screen readers. */
export function ChartTable({
  rows,
  caption,
  headers,
}: {
  rows: Array<[string, string]>;
  caption: string;
  headers: [string, string];
}) {
  return (
    <div className="sr-only">
      <table>
        <caption>{caption}</caption>
        <thead>
          <tr>
            <th scope="col">{headers[0]}</th>
            <th scope="col">{headers[1]}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([a, b]) => (
            <tr key={a}>
              <th scope="row">{a}</th>
              <td>{b}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** "৳8k" style axis label. */
export const kTaka = (paisa: number, locale: "en" | "bn") =>
  formatNumberish(
    `৳${paisa >= 100_000 ? `${Math.round(paisa / 100_000)}k` : Math.round(paisa / 100)}`,
    locale,
  );

export function Kbd({ children }: { children: ReactNode }) {
  return (
    <kbd className="t-s-caption inline-flex h-[20px] items-center rounded-(--ml-radius-xs) border border-(--ml-border-default) bg-(--ml-bg-base) px-[6px] font-[inherit] text-(--ml-text-secondary)">
      {children}
    </kbd>
  );
}

export type TKey = MessageKey;
export { useT };
