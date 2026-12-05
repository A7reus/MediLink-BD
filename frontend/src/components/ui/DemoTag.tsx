import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 12:326 "Demo Tag" — marks simulated data/services. */
export function DemoTag({ label = "DEMO DATA", className }: { label?: string; className?: string }) {
  return (
    <span
      className={cx(
        "t-m-caption-strong inline-flex shrink-0 items-center gap-(--ml-space-4) rounded-(--ml-radius-xs) border border-dashed border-(--ml-border-strong) px-[6px] py-(--ml-space-2) whitespace-nowrap text-(--ml-text-secondary)",
        className,
      )}
    >
      <Icon name="info" size={12} className="text-(--ml-icon-secondary)" />
      {label}
    </span>
  );
}
