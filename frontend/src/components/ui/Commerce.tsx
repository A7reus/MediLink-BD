import type { ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";

/** Figma 16:1360 "Line Item" — order/cart line with explicit unit and BDT. */
export function LineItem({
  item,
  detail,
  amount,
  className,
}: {
  item: ReactNode;
  /** e.g. "20 tablets × ৳2" */
  detail: ReactNode;
  /** e.g. "৳40" */
  amount: ReactNode;
  className?: string;
}) {
  return (
    <div className={cx("flex w-full items-center gap-(--ml-space-12) py-(--ml-space-12)", className)}>
      <span className="flex size-[44px] shrink-0 items-center justify-center rounded-(--ml-radius-md) bg-(--ml-bg-subtle)">
        <Icon name="medicine" size={22} className="text-(--ml-icon-brand)" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-m-body-strong text-(--ml-text-primary)">{item}</span>
        <span className="t-m-caption text-(--ml-text-secondary)">{detail}</span>
      </span>
      <span className="t-m-body-strong shrink-0 whitespace-nowrap text-(--ml-text-primary)">{amount}</span>
    </div>
  );
}

/** Figma 16:1275 "Selected Medicine Summary" — variant + quantity + area; Edit returns to search. */
export function SelectedMedicineSummary({
  medicine,
  query,
  onEdit,
  editLabel = "Edit",
  className,
}: {
  medicine: ReactNode;
  query: ReactNode;
  onEdit?: () => void;
  editLabel?: string;
  className?: string;
}) {
  return (
    <div
      className={cx(
        "flex w-full items-center gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) px-[14px] py-(--ml-space-12)",
        className,
      )}
    >
      <span className="flex size-[40px] shrink-0 items-center justify-center rounded-(--ml-radius-md) bg-(--ml-bg-brand-subtle)">
        <Icon name="medicine" size={22} className="text-(--ml-icon-brand)" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-m-body-strong text-(--ml-text-primary)">{medicine}</span>
        <span className="t-m-caption text-(--ml-text-secondary)">{query}</span>
      </span>
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="t-m-label-strong relative flex shrink-0 cursor-pointer items-center gap-(--ml-space-4) rounded-(--ml-radius-sm) border border-(--ml-border-default) px-[10px] py-[6px] text-(--ml-text-brand) after:absolute after:inset-x-0 after:-inset-y-[7px] after:content-[''] hover:bg-(--ml-bg-subtle)"
        >
          <Icon name="edit" size={14} className="text-(--ml-icon-brand)" />
          {editLabel}
        </button>
      )}
    </div>
  );
}
