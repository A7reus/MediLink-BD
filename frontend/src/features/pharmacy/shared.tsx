"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { localizeDigits, type Locale } from "@/i18n";
import { cx } from "@/lib/cx";

/** "11:31 am" in the demo's local time (Figma staff frames). */
export function timeLabel(ts: number, locale: Locale): string {
  const d = new Date(ts);
  const h = d.getHours();
  const m = String(d.getMinutes()).padStart(2, "0");
  return localizeDigits(`${h % 12 || 12}:${m} ${h < 12 ? "am" : "pm"}`, locale);
}

/** "12:00–12:30 pm" (shared meridiem collapses like Figma). */
export function slotLabel([a, b]: [number, number], locale: Locale): string {
  const [ta, tb] = [timeLabel(a, locale), timeLabel(b, locale)];
  const [sa, ma] = ta.split(" ");
  const [sb, mb] = tb.split(" ");
  return ma === mb ? `${sa}–${sb} ${mb}` : `${ta}–${tb}`;
}

/**
 * Figma "Button/Filter" — outline 36px control that reads "Status: all". A transparent native
 * `<select>` covers it, so keyboard and screen readers get the platform listbox.
 */
export function FilterSelect<V extends string>({
  label,
  display,
  icon = "filter",
  value,
  options,
  onChange,
  active = false,
  className,
}: {
  label: string;
  display: ReactNode;
  /** Non-default value: brand outline so the active filter is visible at a glance. */
  active?: boolean;
  icon?: IconName;
  value: V;
  options: Array<{ value: V; label: string }>;
  onChange: (v: V) => void;
  className?: string;
}) {
  return (
    <span
      className={cx(
        "relative inline-flex h-[36px] shrink-0 items-center gap-(--ml-space-8) rounded-(--ml-radius-md) border px-(--ml-space-12) whitespace-nowrap text-(--ml-text-primary) focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-(--ml-border-focus) hover:bg-(--ml-bg-staff-subtle)",
        active
          ? "border-(--ml-border-brand) bg-(--ml-bg-brand-faint)"
          : "border-(--ml-border-strong) bg-(--ml-bg-base)",
        className,
      )}
    >
      <Icon name={icon} size={16} className="text-(--ml-icon-secondary)" />
      <span aria-hidden className="t-d-label" data-active={active || undefined}>
        {display}
      </span>
      <select
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value as V)}
        className="absolute inset-0 cursor-pointer opacity-0"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </span>
  );
}

/** Light status note with a leading icon (Figma brand-subtle hint rows in P04 / P03 drawer). */
export function HintRow({
  icon = "inventory",
  tone = "brand",
  children,
  className,
}: {
  icon?: IconName;
  tone?: "brand" | "muted";
  children: ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cx(
        "t-s-caption m-0 flex items-start gap-(--ml-space-8) rounded-(--ml-radius-md) px-(--ml-space-12) py-(--ml-space-8)",
        tone === "brand"
          ? "bg-(--ml-bg-brand-subtle) text-(--ml-text-primary)"
          : "bg-(--ml-bg-muted) text-(--ml-text-secondary)",
        className,
      )}
    >
      <Icon
        name={icon}
        size={14}
        className={cx("mt-[1px]", tone === "brand" ? "text-(--ml-icon-brand)" : "text-(--ml-icon-secondary)")}
      />
      <span className="min-w-0 flex-1">{children}</span>
    </p>
  );
}

/** Transient confirmation toast state that clears itself after `ms`. */
export function useFlash(ms = 4000) {
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), ms);
    return () => clearTimeout(id);
  }, [msg, ms]);
  return [msg, setMsg] as const;
}
