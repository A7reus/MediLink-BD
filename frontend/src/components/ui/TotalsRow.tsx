import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

/** Figma 16:1369 "Totals Row" — itemised totals (Normal / Total). Use inside a `<dl>`. */
export function TotalsRow({
  label,
  value,
  emphasis = "normal",
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  emphasis?: "normal" | "total";
  className?: string;
}) {
  const total = emphasis === "total";
  return (
    <div
      className={cx(
        "flex w-full items-start justify-between gap-(--ml-space-12)",
        total
          ? "t-m-h3 border-t border-(--ml-border-default) pt-(--ml-space-12) pb-(--ml-space-4) text-(--ml-text-primary)"
          : "t-m-body py-(--ml-space-4)",
        className,
      )}
    >
      <dt className={total ? undefined : "text-(--ml-text-secondary)"}>{label}</dt>
      <dd className={cx("m-0 text-right", !total && "text-(--ml-text-primary)")}>{value}</dd>
    </div>
  );
}
