import type { ReactNode, TdHTMLAttributes, ThHTMLAttributes } from "react";
import { Icon } from "@/components/icons/Icon";
import { cx } from "@/lib/cx";
import { IconButton } from "./IconButton";

/* ----------------------------------------------------------------------------
 * Figma 17:1210 "KPI" — compact staff KPI tile. Tone only for exceptions.
 * ------------------------------------------------------------------------- */
export type KpiTone = "default" | "warning" | "critical";

export function Kpi({
  label,
  value,
  meta,
  tone = "default",
  className,
}: {
  label: ReactNode;
  value: ReactNode;
  meta?: ReactNode;
  tone?: KpiTone;
  className?: string;
}) {
  const fg =
    tone === "critical"
      ? "text-(--ml-status-critical-fg)"
      : tone === "warning"
        ? "text-(--ml-status-warning-fg)"
        : "text-(--ml-text-primary)";
  return (
    <div
      className={cx(
        "flex w-full min-w-[180px] flex-col items-start gap-[6px] rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base) px-(--ml-space-16) py-[14px]",
        className,
      )}
    >
      <div className="flex w-full items-center gap-[6px]">
        <p className="t-s-label m-0 min-w-0 flex-1 text-(--ml-text-secondary)">{label}</p>
        {tone !== "default" && (
          <Icon name="alert" size={14} label={tone === "critical" ? "Critical" : "Warning"} className={fg} />
        )}
      </div>
      <p className={cx("t-s-numeric-large m-0 whitespace-nowrap", fg)}>{value}</p>
      {meta && <p className="t-s-caption m-0 w-full text-(--ml-text-secondary)">{meta}</p>}
    </div>
  );
}

/* ----------------------------------------------------------------------------
 * Figma 17:1217 "Table/Header Cell" + 17:1230 "Table/Cell". Row height follows the
 * density token (64 comfortable · 40 compact via data-density="compact").
 * ------------------------------------------------------------------------- */
export function Table({
  caption,
  className,
  children,
}: {
  caption?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cx("w-full overflow-x-auto", className)}>
      <table className="w-full border-collapse text-left">
        {caption && <caption className="sr-only">{caption}</caption>}
        {children}
      </table>
    </div>
  );
}

export type CellAlign = "left" | "right";

export function TableHeaderCell({
  align = "left",
  className,
  children,
  ...rest
}: ThHTMLAttributes<HTMLTableCellElement> & { align?: CellAlign }) {
  return (
    <th
      scope="col"
      className={cx(
        "t-s-table-header h-[36px] border-b border-(--ml-border-staff) bg-(--ml-bg-staff) px-(--ml-space-12) whitespace-nowrap text-(--ml-text-secondary) uppercase",
        align === "right" ? "text-right" : "text-left",
        className,
      )}
      {...rest}
    >
      {children}
    </th>
  );
}

export type CellKind = "text" | "strong" | "numeric" | "muted";

const KIND: Record<CellKind, string> = {
  text: "text-(--ml-text-primary) t-s-table",
  strong: "text-(--ml-text-primary) t-s-table-strong",
  numeric: "text-(--ml-text-primary) t-s-numeric",
  muted: "text-(--ml-text-secondary) t-s-table",
};

export function TableCell({
  kind = "text",
  align,
  rowHeader,
  className,
  children,
  ...rest
}: TdHTMLAttributes<HTMLTableCellElement> & { kind?: CellKind; align?: CellAlign; rowHeader?: boolean }) {
  const right = (align ?? (kind === "numeric" ? "right" : "left")) === "right";
  const cls = cx(
    "h-(--ml-row-height) border-b border-(--ml-border-staff) px-(--ml-space-12) whitespace-nowrap",
    right ? "text-right" : "text-left",
    KIND[kind],
    className,
  );
  if (rowHeader) {
    return (
      <th
        scope="row"
        className={cx(cls, "font-[inherit]")}
        {...(rest as ThHTMLAttributes<HTMLTableCellElement>)}
      >
        {children}
      </th>
    );
  }
  return (
    <td className={cls} {...rest}>
      {children}
    </td>
  );
}

/* ----------------------------------------------------------------------------
 * Figma 17:1265 "Chart Legend Item" — Actual | Forecast (dashed, "Simulated forecast") | Comparison.
 * ------------------------------------------------------------------------- */
export type LegendKind = "actual" | "forecast" | "comparison";

const SWATCH: Record<LegendKind, string> = {
  actual: "h-[3px] bg-(--ml-bg-brand)",
  forecast: "h-[2px] bg-[repeating-linear-gradient(90deg,var(--ml-bg-brand)_0_4px,transparent_4px_6px)]",
  comparison: "h-[3px] bg-(--ml-ink-300)",
};

export function ChartLegendItem({
  kind,
  label,
  className,
}: {
  kind: LegendKind;
  label?: string;
  className?: string;
}) {
  const text =
    label ??
    (kind === "forecast" ? "Simulated forecast" : kind === "comparison" ? "Previous period" : "Sales (৳)");
  return (
    <span
      className={cx(
        "t-s-caption inline-flex items-center gap-[6px] whitespace-nowrap text-(--ml-text-secondary)",
        className,
      )}
    >
      <span aria-hidden className={cx("w-[16px] shrink-0", SWATCH[kind])} />
      {text}
    </span>
  );
}

/* ----------------------------------------------------------------------------
 * Figma 17:1252 "Pagination" — 44px bar, 32px page cells, compact outline prev/next.
 * ------------------------------------------------------------------------- */
export function pageWindow(page: number, count: number): Array<number | "gap"> {
  if (count <= 7) return Array.from({ length: count }, (_, i) => i + 1);
  const set = new Set([1, count, page - 1, page, page + 1]);
  if (page <= 3) [2, 3].forEach((p) => set.add(p));
  if (page >= count - 2) [count - 1, count - 2].forEach((p) => set.add(p));
  const pages = [...set].filter((p) => p >= 1 && p <= count).sort((a, b) => a - b);
  const out: Array<number | "gap"> = [];
  pages.forEach((p, i) => {
    if (i > 0 && p - pages[i - 1] > 1) out.push("gap");
    out.push(p);
  });
  return out;
}

export function Pagination({
  page,
  pageCount,
  onPageChange,
  summary,
  className,
}: {
  page: number;
  pageCount: number;
  onPageChange: (page: number) => void;
  /** e.g. "Showing 1–12 of 214 products" */
  summary?: ReactNode;
  className?: string;
}) {
  return (
    <nav
      aria-label="Pagination"
      className={cx(
        "flex h-[44px] w-full items-center gap-(--ml-space-12) bg-(--ml-bg-base) px-(--ml-space-12)",
        className,
      )}
    >
      {summary && <p className="t-s-caption m-0 whitespace-nowrap text-(--ml-text-secondary)">{summary}</p>}
      <span className="min-w-0 flex-1" />
      <IconButton
        icon="chevron-left"
        label="Previous page"
        size="compact"
        disabled={page <= 1}
        onClick={() => onPageChange(page - 1)}
      />
      {pageWindow(page, pageCount).map((p, i) =>
        p === "gap" ? (
          <span
            key={`gap-${i}`}
            aria-hidden
            className="t-s-table-strong flex size-[32px] items-center justify-center text-(--ml-text-secondary)"
          >
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            aria-label={`Page ${p}`}
            aria-current={p === page ? "page" : undefined}
            onClick={() => onPageChange(p)}
            className={cx(
              "t-s-table-strong flex size-[32px] cursor-pointer items-center justify-center rounded-(--ml-radius-sm)",
              p === page
                ? "bg-(--ml-bg-brand-subtle) text-(--ml-text-brand-strong)"
                : "text-(--ml-text-secondary) hover:bg-(--ml-bg-staff-subtle)",
            )}
          >
            {p}
          </button>
        ),
      )}
      <IconButton
        icon="chevron-right"
        label="Next page"
        size="compact"
        disabled={page >= pageCount}
        onClick={() => onPageChange(page + 1)}
      />
    </nav>
  );
}
