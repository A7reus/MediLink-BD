"use client";

import Link from "next/link";
import { Icon } from "@/components/icons/Icon";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";
import { patientNavItems, type PatientNavItem, type PatientNavKey } from "./patient-nav";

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
  return (
    <nav
      aria-label={t("shell.primaryNav")}
      className={cx(
        "flex items-start border-t border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-4) pt-[6px] pb-(--ml-safe-area-bottom)",
        fixed && "fixed inset-x-0 bottom-0 z-30 sm:hidden",
        className,
      )}
    >
      {list.map((item) => {
        const on = item.key === active;
        return (
          <Link
            key={item.key}
            href={item.href}
            aria-current={on ? "page" : undefined}
            className="flex h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-(--ml-space-4) no-underline"
          >
            <span aria-hidden className={cx("h-[3px] w-[28px]", on && "bg-(--ml-bg-brand)")} />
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
