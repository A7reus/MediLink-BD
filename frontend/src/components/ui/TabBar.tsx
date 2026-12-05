"use client";

import Link from "next/link";
import { useRef } from "react";
import { Icon } from "@/components/icons/Icon";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";
import { patientNavItems, type PatientNavItem, type PatientNavKey } from "./patient-nav";
import { useSlidingIndicator } from "./useSlidingIndicator";

/**
 * Figma 15:486 "Tab Bar" — PWA bottom navigation (5 tabs, 56px targets + safe-area inset).
 * Active tab = filled glyph + 3px bar + brand text. Shown only below 600px (`sm:hidden`);
 * 600–1023 uses the navigation drawer, ≥1024 the WebHeader.
 */
export type TabBarProps = {
  active: PatientNavKey | null;
  items?: PatientNavItem[];
  /** Fixed to the viewport bottom (default). Set false to render in flow (showcase). */
  fixed?: boolean;
  className?: string;
};

export function TabBar({ active, items, fixed = true, className }: TabBarProps) {
  const t = useT();
  const list = items ?? patientNavItems(t);
  const navRef = useRef<HTMLElement>(null);
  const indicatorRef = useRef<HTMLSpanElement>(null);
  // The 3px active bar slides between tabs; each tab keeps its own bar until this is placed.
  useSlidingIndicator(navRef, indicatorRef, active ? `[data-tab="${active}"] [data-tab-bar]` : null);
  return (
    <nav
      ref={navRef}
      aria-label={t("shell.primaryNav")}
      className={cx(
        "group/tabbar flex items-start border-t border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-4) pt-[6px] pb-(--ml-safe-area-bottom)",
        fixed ? "fixed inset-x-0 bottom-0 z-30 sm:hidden" : "relative",
        className,
      )}
    >
      <span
        ref={indicatorRef}
        aria-hidden
        className="ml-indicator pointer-events-none absolute top-0 left-0 bg-(--ml-bg-brand) opacity-0"
      />
      {list.map((item) => {
        const on = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={on ? "page" : undefined}
            data-tab={item.key}
            className="ml-press flex h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-(--ml-space-4) no-underline"
          >
            <span
              aria-hidden
              data-tab-bar
              className={cx(
                "h-[3px] w-[28px]",
                on && "bg-(--ml-bg-brand) group-data-[indicator=ready]/tabbar:bg-transparent",
              )}
            />
            <Icon
              name={on ? item.activeIcon : item.icon}
              size={24}
              className={on ? "text-(--ml-icon-brand)" : "text-(--ml-icon-secondary)"}
            />
            <span
              className={cx(
                "whitespace-nowrap",
                on
                  ? "t-m-caption-strong text-(--ml-text-brand-strong)"
                  : "t-m-caption text-(--ml-text-secondary)",
              )}
            >
              {item.label}
            </span>
          </Link>
        );
      })}
    </nav>
  );
}
