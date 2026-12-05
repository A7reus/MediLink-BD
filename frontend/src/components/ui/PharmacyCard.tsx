import Link from "next/link";
import type { HTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/**
 * Figma 16:1171 "Pharmacy Card" — search result card. Availability always icon + text
 * (Full / Partial / None / Stale). Selected = 2px brand outline, synced with the map pin.
 * Presentational: pass plain props; `onSelect` makes the whole card a toggle button.
 */
export type Availability = "full" | "partial" | "none" | "stale";

const STOCK: Record<Availability, { box: string; fg: string; icon: IconName }> = {
  full: { box: "bg-(--ml-status-success-bg)", fg: "text-(--ml-status-success-fg)", icon: "check" },
  partial: { box: "bg-(--ml-status-warning-bg)", fg: "text-(--ml-status-warning-fg)", icon: "alert" },
  none: { box: "bg-(--ml-bg-muted)", fg: "text-(--ml-text-secondary)", icon: "close" },
  stale: { box: "bg-(--ml-status-warning-bg)", fg: "text-(--ml-status-warning-fg)", icon: "clock" },
};

export type PharmacyCardProps = Omit<HTMLAttributes<HTMLElement>, "onSelect"> & {
  name: string;
  verifiedLabel?: string;
  distance: string;
  price: string;
  priceUnit?: string;
  availability: Availability;
  /** e.g. "40 tablets available", "Only 8 of 20 tablets", "Out of stock", "Stock not updated in 26 h". */
  stockLabel: ReactNode;
  pickupLabel?: string;
  delivery?: string | null;
  updated: string;
  selected?: boolean;
  onSelect?: () => void;
  /** Makes the whole card a link (e.g. U03 → U04); takes precedence over `onSelect`. */
  href?: string;
  className?: string;
};

export function PharmacyCard({
  name,
  verifiedLabel = "Verified (demo)",
  distance,
  price,
  priceUnit = "per tablet",
  availability,
  stockLabel,
  pickupLabel = "Pickup",
  delivery,
  updated,
  selected = false,
  onSelect,
  href,
  className,
  ...rest
}: PharmacyCardProps) {
  const s = STOCK[availability];
  const none = availability === "none";
  const meta = none ? "text-(--ml-text-disabled)" : "text-(--ml-text-secondary)";
  const metaIcon = none ? "text-(--ml-icon-disabled)" : "text-(--ml-icon-secondary)";
  const body = (
    <>
      <span className="flex w-full items-start gap-(--ml-space-12)">
        <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
          <span className="t-m-h3 text-(--ml-text-primary)">{name}</span>
          <span className="t-m-caption flex flex-wrap items-center gap-[6px] whitespace-nowrap">
            <Icon name="shield" size={14} className="text-(--ml-icon-brand)" />
            <span className="text-(--ml-text-secondary)">{verifiedLabel}</span>
            <span aria-hidden className="text-(--ml-text-tertiary)">
              ·
            </span>
            <span className="text-(--ml-text-secondary)">{distance}</span>
          </span>
        </span>
        <span className="flex shrink-0 flex-col items-end whitespace-nowrap">
          <span className="t-m-h3 text-(--ml-text-primary)">{price}</span>
          <span className="t-m-caption text-(--ml-text-secondary)">{priceUnit}</span>
        </span>
      </span>
      <span
        className={cx(
          "flex w-full items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) px-[10px] py-(--ml-space-8)",
          s.box,
        )}
      >
        <Icon name={s.icon} size={16} className={s.fg} />
        <span className={cx("t-m-label-strong min-w-0 flex-1", s.fg)}>{stockLabel}</span>
      </span>
      <span className="t-m-caption flex w-full flex-wrap items-center gap-x-(--ml-space-8) gap-y-(--ml-space-4) whitespace-nowrap">
        <span className={cx("flex items-center gap-(--ml-space-4)", meta)}>
          <Icon name="pickup" size={16} className={metaIcon} />
          {pickupLabel}
        </span>
        {delivery && (
          <span className={cx("flex items-center gap-(--ml-space-4)", meta)}>
            <Icon name="delivery" size={16} className={metaIcon} />
            {delivery}
          </span>
        )}
        <span className="ml-auto text-(--ml-text-tertiary)">{updated}</span>
      </span>
    </>
  );
  const box = cx(
    "flex w-full flex-col items-start gap-(--ml-space-12) rounded-(--ml-radius-lg) bg-(--ml-bg-base) text-left",
    selected
      ? "border-2 border-(--ml-border-brand) p-[15px]"
      : "border border-(--ml-border-default) p-(--ml-space-16)",
    className,
  );
  if (href) {
    return (
      <Link
        href={href}
        className={cx(box, "hover:shadow-ml-1 cursor-pointer text-inherit no-underline")}
        {...rest}
      >
        {body}
      </Link>
    );
  }
  if (onSelect) {
    return (
      <button
        {...rest}
        type="button"
        aria-pressed={selected}
        onClick={onSelect}
        className={cx(box, "hover:shadow-ml-1 cursor-pointer")}
      >
        {body}
      </button>
    );
  }
  return (
    <article className={box} {...rest}>
      {body}
    </article>
  );
}
