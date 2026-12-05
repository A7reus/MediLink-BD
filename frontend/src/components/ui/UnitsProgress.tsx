import { cx } from "@/lib/cx";

/**
 * Figma 17:1183 "Units Progress" — required vs facility-confirmed units (one 8px segment per unit).
 * Only facility confirmation advances it.
 */
export function UnitsProgress({
  confirmed,
  required,
  label = "Facility-confirmed units",
  caption,
  className,
}: {
  confirmed: number;
  required: number;
  label?: string;
  caption?: string;
  className?: string;
}) {
  const total = Math.max(1, Math.trunc(required));
  const done = Math.min(total, Math.max(0, Math.trunc(confirmed)));
  const complete = done >= total;
  const text =
    caption ??
    (complete
      ? "Request fulfilled · broadcast stopped"
      : done === 0
        ? "Donor acceptances are commitments, not units."
        : `${done} confirmed · ${total - done} more needed`);
  return (
    <div className={cx("flex w-full flex-col gap-(--ml-space-8)", className)}>
      <div className="flex justify-between whitespace-nowrap text-(--ml-text-primary)">
        <span className="t-m-label">{label}</span>
        <span className={cx("t-m-label-strong", complete && "text-(--ml-status-success-fg)")}>
          {done} / {total}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-valuetext={`${done} of ${total} units confirmed`}
        className="flex w-full gap-(--ml-space-4)"
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cx(
              "h-[8px] min-w-px flex-1 rounded-[2px]",
              i < done ? "bg-(--ml-status-success-fg)" : "bg-(--ml-border-default)",
            )}
          />
        ))}
      </div>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{text}</p>
    </div>
  );
}
