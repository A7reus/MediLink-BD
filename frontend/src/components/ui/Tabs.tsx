"use client";

import { useRef, type ReactNode } from "react";
import { cx } from "@/lib/cx";
import { nextRovingIndex } from "./roving";

/**
 * Figma 12:366 "Tab" — underline tab with optional count. `Tabs` renders a WAI-ARIA tablist:
 * Left/Right/Home/End move focus and activate (automatic activation).
 */
export type TabItem<V extends string = string> = {
  value: V;
  label: string;
  count?: number | string;
  disabled?: boolean;
};

export type TabsProps<V extends string> = {
  items: TabItem<V>[];
  value: V;
  onChange: (value: V) => void;
  /** Accessible name of the tablist. */
  "aria-label": string;
  /** Prefix for tab / panel ids so `TabPanel` can be associated. */
  idBase?: string;
  className?: string;
};

export const tabId = (idBase: string, value: string) => `${idBase}-tab-${value}`;
export const tabPanelId = (idBase: string, value: string) => `${idBase}-panel-${value}`;

export function Tabs<V extends string>({
  items,
  value,
  onChange,
  idBase = "tabs",
  className,
  ...aria
}: TabsProps<V>) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  return (
    <div
      role="tablist"
      aria-label={aria["aria-label"]}
      className={cx("flex items-end gap-(--ml-space-20) overflow-x-auto", className)}
    >
      {items.map((t, i) => {
        const selected = t.value === value;
        return (
          <button
            key={t.value}
            ref={(el) => {
              refs.current[i] = el;
            }}
            type="button"
            role="tab"
            id={tabId(idBase, t.value)}
            aria-selected={selected}
            aria-controls={tabPanelId(idBase, t.value)}
            tabIndex={selected ? 0 : -1}
            disabled={t.disabled}
            onClick={() => onChange(t.value)}
            onKeyDown={(e) => {
              const next = nextRovingIndex(e, i, items.length, (j) => !!items[j].disabled);
              if (next === null) return;
              refs.current[next]?.focus();
              onChange(items[next].value);
            }}
            className={cx(
              "t-d-label-strong inline-flex shrink-0 cursor-pointer items-center gap-[6px] border-b-2 px-(--ml-space-4) py-(--ml-space-12) whitespace-nowrap",
              "disabled:cursor-not-allowed disabled:text-(--ml-text-disabled)",
              selected
                ? "border-(--ml-border-brand) text-(--ml-text-primary)"
                : "border-transparent text-(--ml-text-secondary) hover:text-(--ml-text-primary)",
            )}
          >
            {t.label}
            {t.count !== undefined && (
              <span
                className={cx(
                  "t-m-caption-strong rounded-(--ml-radius-xs) px-[6px]",
                  selected
                    ? "bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)"
                    : "bg-(--ml-bg-muted) text-(--ml-text-secondary)",
                )}
              >
                {t.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function TabPanel({
  idBase = "tabs",
  value,
  hidden,
  className,
  children,
}: {
  idBase?: string;
  value: string;
  hidden?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      role="tabpanel"
      id={tabPanelId(idBase, value)}
      aria-labelledby={tabId(idBase, value)}
      hidden={hidden}
      tabIndex={0}
      className={className}
    >
      {children}
    </div>
  );
}
