"use client";

import { Icon } from "@/components/icons/Icon";
import { useT } from "@/i18n";
import { cx } from "@/lib/cx";

/** Figma 12:326 "Demo Tag" — marks simulated data/services. */
export function DemoTag({ label, className }: { label?: string; className?: string }) {
  const t = useT();
  return (
    <span
      className={cx(
        "t-m-caption-strong inline-flex shrink-0 items-center gap-(--ml-space-4) rounded-(--ml-radius-xs) border border-dashed border-(--ml-border-strong) px-[6px] py-(--ml-space-2) whitespace-nowrap text-(--ml-text-secondary)",
        className,
      )}
    >
      <Icon name="info" size={12} className="text-(--ml-icon-secondary)" />
      {label ?? t("shell.demoData")}
    </span>
  );
}
