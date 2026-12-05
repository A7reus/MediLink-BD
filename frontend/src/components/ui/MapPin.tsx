import type { ButtonHTMLAttributes } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/**
 * Figma 16:1220 "Map Pin" — distinct silhouettes + text, never colour alone:
 * Full (teal tag, check, qty), Partial (white tag, amber 2px, alert, qty), Unavailable (grey dashed, ×),
 * Selected (ink tag with name), Hospital (square ink marker), User (blue halo).
 * Position it absolutely on the map; the tail tip is the anchor (bottom centre).
 */
export type MapPinType = "full" | "partial" | "unavailable" | "selected" | "hospital" | "user";

const TAG: Record<
  "full" | "partial" | "unavailable" | "selected",
  { box: string; tail: string; icon: IconName; text: string }
> = {
  full: {
    box: "bg-(--ml-bg-brand)",
    tail: "bg-(--ml-bg-brand)",
    icon: "check",
    text: "text-(--ml-text-on-brand)",
  },
  partial: {
    box: "bg-(--ml-bg-base) border-2 border-(--ml-status-warning-fg)",
    tail: "bg-(--ml-status-warning-fg)",
    icon: "alert",
    text: "text-(--ml-status-warning-fg)",
  },
  unavailable: {
    box: "bg-(--ml-bg-muted) border border-dashed border-(--ml-border-strong)",
    tail: "bg-(--ml-border-strong)",
    icon: "close",
    text: "text-(--ml-text-secondary)",
  },
  selected: {
    box: "bg-(--ml-bg-inverse)",
    tail: "bg-(--ml-bg-inverse)",
    icon: "store",
    text: "text-(--ml-text-on-brand)",
  },
};

export type MapPinProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type" | "children"> & {
  type: MapPinType;
  /** Tag text: quantity ("40") or "Riverside · 40" for selected. */
  label?: string;
  /** Accessible name, e.g. "Riverside Pharmacy, 40 tablets in stock". */
  accessibleName: string;
};

export function MapPin({ type, label, accessibleName, className, onClick, style, ...rest }: MapPinProps) {
  const interactive = Boolean(onClick);
  const Tag = interactive ? "button" : "span";
  const common = {
    "aria-label": accessibleName,
    role: interactive ? undefined : "img",
    style,
    className: cx("inline-flex", interactive && "cursor-pointer", className),
    ...(interactive ? { type: "button" as const, onClick, ...rest } : {}),
  };

  if (type === "hospital") {
    return (
      <Tag
        {...common}
        className={cx(
          common.className,
          "shadow-ml-2 size-[40px] items-center justify-center rounded-(--ml-radius-xs) border-2 border-(--ml-bg-base) bg-(--ml-bg-inverse) text-(--ml-icon-on-brand)",
        )}
      >
        <Icon name="hospital" size={22} />
      </Tag>
    );
  }
  if (type === "user") {
    return (
      <Tag
        {...common}
        className={cx(
          common.className,
          "size-[44px] items-center justify-center rounded-(--ml-radius-full) bg-(--ml-status-info-fg)/16",
        )}
      >
        <span className="flex size-[22px] items-center justify-center rounded-(--ml-radius-full) border-2 border-(--ml-bg-base) bg-(--ml-status-info-fg) text-(--ml-icon-on-brand)">
          <Icon name="user-location" size={12} />
        </span>
      </Tag>
    );
  }
  const t = TAG[type];
  return (
    <Tag {...common} className={cx(common.className, "flex-col items-center")}>
      <span
        className={cx(
          "shadow-ml-2 t-m-caption-strong relative z-[1] -mb-[6px] flex items-center gap-(--ml-space-4) rounded-(--ml-radius-sm) px-(--ml-space-8) py-[5px] whitespace-nowrap",
          t.box,
          t.text,
        )}
      >
        <Icon name={t.icon} size={14} />
        {label}
      </span>
      <span aria-hidden className="flex h-[8px] w-[12px] items-end justify-center overflow-hidden">
        <span className={cx("size-[10px] -translate-y-[1px] rotate-45", t.tail)} />
      </span>
    </Tag>
  );
}
