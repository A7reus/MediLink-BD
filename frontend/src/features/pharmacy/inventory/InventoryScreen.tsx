"use client";

import { useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { StaffPage } from "@/components/shell/Page";
import { Icon } from "@/components/icons/Icon";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Pagination, Table, TableCell, TableHeaderCell } from "@/components/ui/DataDisplay";
import { Field } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { Skeleton } from "@/components/ui/Skeleton";
import { useFlashOnChange } from "@/components/ui/motion";
import { Toast, ToastRegion } from "@/components/ui/Toast";
import { formatBDT } from "@/domain/core";
import type { StockStatus } from "@/domain/medicine/stock";
import { MY_PHARMACY_ID } from "@/mock/seed";
import { formatNumber, type MessageKey, useLocale, useT } from "@/i18n";
import { descriptorLabel, medicineName, quantityLabel, unitLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { FilterSelect, useFlash } from "../shared";
import { AdjustStockDrawer } from "./AdjustStockDrawer";
import {
  activeHolds,
  filterRows,
  type InventoryRow,
  inventoryRows,
  recentSale,
  type SortKey,
  type StatusFilter,
  summaryCounts,
} from "./inventory-model";

const PAGE_SIZE = 12;
const STATUS_TONE: Record<StockStatus, BadgeTone | null> = {
  in_stock: null,
  low: "warning",
  near_expiry: "warning",
  expired: "critical",
  out: "neutral",
};
const STATUS_FILTERS: StatusFilter[] = [
  "all",
  "low",
  "near_expiry",
  "expired",
  "reserved",
  "out",
  "in_stock",
];
const SORTS: SortKey[] = ["expiry", "name", "available", "on_hand"];
const CHIPS = ["in_stock", "low", "near_expiry", "expired", "out"] as const;

const expiryText = (e: string | null) => (e ? `${e.slice(5)}/${e.slice(0, 4)}` : "—");

/** P03 Inventory — 30:1643 default · 30:2185 after POS sale · 30:2731 adjust stock drawer. */
export function InventoryScreen() {
  const t = useT();
  const locale = useLocale();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow(15_000);
  const params = useSearchParams();

  const [q, setQ] = useState(() => params.get("q") ?? "");
  const [status, setStatus] = useState<StatusFilter>(
    () => (STATUS_FILTERS.find((s) => s === params.get("status")) ?? "all") as StatusFilter,
  );
  const [category, setCategory] = useState("all");
  const [sort, setSort] = useState<SortKey>("expiry");
  const [page, setPage] = useState(1);
  const [batchId, setBatchId] = useState<string | null>(() => params.get("batch"));
  // Row the drawer was last opened for: stays marked after close so staff keep their place.
  const [lastBatchId, setLastBatchId] = useState<string | null>(null);
  const [dismissedSale, setDismissedSale] = useState<string | null>(null);
  const [toast, setToast] = useFlash();

  const pharmacy = state.pharmacies.find((p) => p.id === MY_PHARMACY_ID);
  const rows = useMemo(() => inventoryRows(state, MY_PHARMACY_ID, now), [state, now]);
  const visible = useMemo(
    () => filterRows(rows, { q, status, category, sort }),
    [rows, q, status, category, sort],
  );
  const counts = summaryCounts(rows, state.account.baseline.listings);
  const categories = [...new Set(rows.map((r) => r.variant.category))].sort();
  const sale = recentSale(state, MY_PHARMACY_ID, now);
  const showSale = sale && sale.id !== dismissedSale ? sale : null;
  const saleVariants = new Set(showSale?.lines.map((l) => l.variantId) ?? []);
  const unfiltered = !q && status === "all" && category === "all";
  const total = unfiltered ? state.account.baseline.listings : visible.length;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const shown = page === 1 ? visible.slice(0, PAGE_SIZE) : [];
  const selected = rows.find((r) => r.batch.id === batchId) ?? null;
  const n = (v: number) => formatNumber(v, locale);

  const syncText = (ts: number) => {
    const mins = Math.max(0, Math.floor((now - ts) / 60_000));
    if (mins < 1) return t("inv.sync.justNow");
    if (mins < 120) return t("inv.sync.min", { n: mins });
    return t("inv.sync.hours", { n: Math.floor(mins / 60) });
  };

  const exportCsv = () => {
    const head = ["product", "batch", "on_hand", "reserved", "available", "price_bdt", "expiry", "status"];
    const lines = visible.map((r) =>
      [
        r.variant.name,
        r.batch.batchNo,
        r.onHand,
        r.reserved,
        r.available,
        r.batch.price / 100,
        r.batch.expiry ?? "",
        r.status,
      ].join(","),
    );
    const blob = new Blob([[head.join(","), ...lines].join("\n")], { type: "text/csv" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "medilink-demo-inventory.csv";
    a.click();
    URL.revokeObjectURL(url);
    setToast(t("inv.exported", { n: visible.length }));
  };

  const resetPage =
    <A,>(fn: (a: A) => void) =>
    (a: A) => {
      fn(a);
      setPage(1);
    };

  return (
    <StaffPage className="sm:px-(--ml-space-20) sm:py-(--ml-space-16)">
      <section
        data-testid="screen-pharmacy-inventory"
        className="flex flex-col gap-(--ml-space-12) max-sm:[&_a]:min-h-[44px] max-sm:[&_button]:min-h-[44px] max-sm:[&_button]:min-w-[44px]"
      >
        <h2 className="sr-only">{t("staff.inventory")}</h2>
        {hydrated && showSale && saleBanner(showSale, () => setDismissedSale(showSale.id))}

        <div className="flex flex-wrap items-center gap-(--ml-space-8) xl:flex-nowrap">
          <Field
            fieldType="search"
            label={t("inv.searchLabel")}
            hideLabel
            placeholder={t("inv.searchPlaceholder")}
            value={q}
            onChange={(e) => resetPage(setQ)(e.target.value)}
            className="w-full sm:w-[320px] xl:min-w-[200px] xl:shrink [&_input]:text-[14px]! [&>div]:h-[36px]"
          />
          <FilterSelect
            label={t("inv.statusLabel")}
            display={t("inv.status", { value: t(`inv.filter.${status}` as MessageKey) })}
            value={status}
            active={status !== "all"}
            options={STATUS_FILTERS.map((s) => ({
              value: s,
              label:
                hydrated && s in counts
                  ? `${t(`inv.filter.${s}` as MessageKey)} (${n(counts[s as keyof typeof counts])})`
                  : t(`inv.filter.${s}` as MessageKey),
            }))}
            onChange={resetPage(setStatus)}
          />
          <FilterSelect
            label={t("inv.categoryLabel")}
            display={t("inv.category", { value: category === "all" ? t("inv.filter.all") : category })}
            value={category}
            active={category !== "all"}
            options={[
              { value: "all", label: t("inv.filter.all") },
              ...categories.map((c) => ({
                value: c,
                label: `${c} (${n(rows.filter((r) => r.variant.category === c).length)})`,
              })),
            ]}
            onChange={resetPage(setCategory)}
          />
          <FilterSelect
            label={t("inv.sortLabel")}
            icon="sort"
            display={t("inv.sort", { value: t(`inv.sort.${sort}` as MessageKey) })}
            value={sort}
            options={SORTS.map((s) => ({ value: s, label: t(`inv.sort.${s}` as MessageKey) }))}
            onChange={setSort}
          />
          <span className="hidden flex-1 xl:block" />
          <div className="flex min-w-0 flex-wrap gap-(--ml-space-8) xl:shrink-0 xl:flex-nowrap">
            <Button variant="secondary" size="compact" icon="export" onClick={exportCsv}>
              {t("inv.exportCsv")}
            </Button>
            <Button
              variant="secondary"
              size="compact"
              icon="edit"
              onClick={() => setBatchId((visible[0] ?? rows[0])?.batch.id ?? null)}
            >
              {t("inv.adjustStock")}
            </Button>
            <ButtonLink href="/pharmacy/procurement/" size="compact" icon="plus">
              {t("inv.addProduct")}
            </ButtonLink>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-(--ml-space-8)">
          <ul
            aria-label={t("inv.summaryLabel")}
            className="m-0 flex list-none flex-wrap gap-(--ml-space-8) p-0"
          >
            <li>
              <SummaryChip value={n(counts.products)} label={t("inv.chip.products")} />
            </li>
            {CHIPS.map((c) => (
              <li key={c}>
                <SummaryChip
                  testId={`chip-${c}`}
                  value={hydrated ? n(counts[c]) : "–"}
                  label={t(`inv.chip.${c}` as MessageKey)}
                  tone={
                    c === "low" || c === "near_expiry" ? "warning" : c === "expired" ? "critical" : undefined
                  }
                  pressed={status === c}
                  onClick={() => resetPage(setStatus)(status === c ? "all" : c)}
                />
              </li>
            ))}
          </ul>
          <span className="flex-1" />
          <p className="t-s-caption m-0 text-(--ml-text-secondary)">{t("inv.note")}</p>
        </div>

        <div className="relative overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base)">
          <Table caption={t("inv.tableCaption", { pharmacy: pharmacy?.name ?? "" })}>
            <thead>
              <tr>
                <TableHeaderCell>{t("inv.col.product")}</TableHeaderCell>
                <TableHeaderCell className="w-[70px]">{t("inv.col.unit")}</TableHeaderCell>
                <TableHeaderCell className="w-[90px]">{t("inv.col.batch")}</TableHeaderCell>
                <TableHeaderCell align="right" className="w-[71px]">
                  {t("inv.col.onHand")}
                </TableHeaderCell>
                <TableHeaderCell align="right" className="w-[84px]">
                  {t("inv.col.reserved")}
                </TableHeaderCell>
                <TableHeaderCell align="right" className="w-[92px]">
                  {t("inv.col.available")}
                </TableHeaderCell>
                <TableHeaderCell align="right" className="w-[70px]">
                  {t("inv.col.price")}
                </TableHeaderCell>
                <TableHeaderCell className="w-[100px]">{t("inv.col.expiry")}</TableHeaderCell>
                <TableHeaderCell className="w-[120px]">{t("inv.col.status")}</TableHeaderCell>
                <TableHeaderCell className="w-[100px]">{t("inv.col.sync")}</TableHeaderCell>
                <TableHeaderCell>
                  <span className="sr-only">{t("inv.col.actions")}</span>
                </TableHeaderCell>
              </tr>
            </thead>
            <tbody>
              {!hydrated &&
                Array.from({ length: 6 }, (_, i) => (
                  <tr key={i}>
                    <td
                      colSpan={11}
                      className="h-[45px] border-b border-(--ml-border-staff) px-(--ml-space-12)"
                    >
                      <Skeleton className="h-[16px] w-full" />
                    </td>
                  </tr>
                ))}
              {hydrated &&
                shown.map((r) => (
                  <InventoryTableRow
                    key={r.batch.id}
                    row={r}
                    highlight={
                      saleVariants.has(r.variant.id) && !!showSale && r.batch.updatedAt >= showSale.at
                    }
                    sync={syncText(r.batch.updatedAt)}
                    selected={lastBatchId === r.batch.id}
                    onOpen={() => {
                      setBatchId(r.batch.id);
                      setLastBatchId(r.batch.id);
                    }}
                  />
                ))}
              {hydrated && shown.length === 0 && (
                <tr>
                  <td colSpan={11} className="px-(--ml-space-12) py-(--ml-space-24) text-center">
                    <p className="t-s-table m-0 text-(--ml-text-secondary)">
                      {page > 1 ? t("inv.pageDemo", { total: n(total) }) : t("inv.empty")}
                    </p>
                    {page === 1 && (
                      <Button
                        variant="quiet"
                        size="compact"
                        className="mt-(--ml-space-8)"
                        onClick={() => {
                          setQ("");
                          setStatus("all");
                          setCategory("all");
                        }}
                      >
                        {t("inv.clearFilters")}
                      </Button>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        </div>
        <Pagination
          page={page}
          pageCount={pageCount}
          onPageChange={setPage}
          summary={
            hydrated && visible.length > 0
              ? t("inv.showing", { from: 1, to: Math.min(visible.length, PAGE_SIZE), total })
              : undefined
          }
          className="max-sm:h-auto max-sm:flex-wrap max-sm:gap-y-(--ml-space-4) max-sm:py-(--ml-space-8)"
        />
      </section>
      {selected && (
        <AdjustStockDrawer
          row={selected}
          onClose={() => setBatchId(null)}
          onSaved={(msg) => {
            setBatchId(null);
            setToast(msg);
          }}
        />
      )}
      {toast && (
        <ToastRegion className="lg:bottom-[88px]">
          <Toast tone="success" actionLabel={t("inv.sale.dismiss")} onAction={() => setToast(null)}>
            {toast}
          </Toast>
        </ToastRegion>
      )}
    </StaffPage>
  );

  function saleBanner(rowsSale: NonNullable<typeof sale>, onDismiss: () => void) {
    const line = rowsSale.lines[0];
    const v = state.variants.find((x) => x.id === line.variantId)!;
    const after = rows.filter((r) => r.variant.id === v.id).reduce((s, r) => s + r.onHand, 0);
    const avail = rows.filter((r) => r.variant.id === v.id).reduce((s, r) => s + r.available, 0);
    const holds = activeHolds(state, MY_PHARMACY_ID, v.id);
    const held = holds.reduce((s, h) => s + h.qty, 0);
    const vars = {
      name: medicineName(v, locale),
      from: n(after + line.qty),
      to: n(after),
      available: n(avail),
    };
    return (
      <div data-testid="sale-banner" aria-live="polite">
        <AlertBanner
          tone="success"
          icon="check"
          title={t("inv.sale.title", { id: rowsSale.id })}
          action={
            <IconButton
              icon="close"
              label={t("inv.sale.dismiss")}
              variant="ghost"
              size="compact"
              onClick={onDismiss}
            />
          }
        >
          {held > 0
            ? t("inv.sale.bodyHeld", {
                ...vars,
                held: quantityLabel(held, v.unit, locale),
                orders: holds.map((h) => h.orderId).join(", "),
              })
            : t("inv.sale.body", vars)}
        </AlertBanner>
      </div>
    );
  }
}

function SummaryChip({
  value,
  label,
  tone,
  pressed,
  onClick,
  testId,
}: {
  value: string;
  label: string;
  tone?: "warning" | "critical";
  pressed?: boolean;
  onClick?: () => void;
  testId?: string;
}) {
  const inner = (
    <>
      <span
        className={cx(
          "t-s-numeric",
          tone === "warning"
            ? "text-(--ml-status-warning-fg)"
            : tone === "critical"
              ? "text-(--ml-status-critical-fg)"
              : "text-(--ml-text-primary)",
        )}
      >
        {value}
      </span>
      <span className="t-s-caption text-(--ml-text-secondary)">{label}</span>
    </>
  );
  const cls =
    "inline-flex h-[34px] items-center gap-[6px] rounded-(--ml-radius-sm) border px-(--ml-space-12) whitespace-nowrap";
  if (!onClick)
    return (
      <span data-testid={testId} className={cx(cls, "border-(--ml-border-staff) bg-(--ml-bg-base)")}>
        {inner}
      </span>
    );
  return (
    <button
      type="button"
      data-testid={testId}
      aria-pressed={pressed}
      onClick={onClick}
      className={cx(
        cls,
        "cursor-pointer hover:bg-(--ml-bg-staff-subtle)",
        pressed
          ? "border-(--ml-border-brand) bg-(--ml-bg-brand-faint)"
          : "border-(--ml-border-staff) bg-(--ml-bg-base)",
      )}
    >
      {inner}
    </button>
  );
}

function InventoryTableRow({
  row: r,
  highlight,
  sync,
  selected = false,
  onOpen,
}: {
  row: InventoryRow;
  highlight: boolean;
  sync: string;
  selected?: boolean;
  onOpen: () => void;
}) {
  // Stock cells flash once when a sale, order, receipt or adjustment (also from another tab) changes them.
  const flashOnHand = useFlashOnChange(r.onHand);
  const flashReserved = useFlashOnChange(r.reserved);
  const flashAvailable = useFlashOnChange(r.available);
  const t = useT();
  const locale = useLocale();
  const n = (v: number) => formatNumber(v, locale);
  const v = r.variant;
  const unit = unitLabel(v.unit, 1, locale);
  const lead = v.coldChain
    ? [unit.replace(/^./, (c) => c.toUpperCase()), t("inv.coldChain")]
    : v.unit === "sachet" && v.descriptor
      ? [descriptorLabel(v.descriptor, locale).split(" · ")[0]]
      : [v.generic, unit];
  const sub = [...lead, ...(v.rx ? [t("inv.rx")] : [])].join(" · ");
  const tone = STATUS_TONE[r.status];
  const expired = r.status === "expired";
  return (
    <tr
      data-testid={`inv-row-${r.batch.batchNo}`}
      data-selected={selected || undefined}
      className={cx(
        (highlight || selected) && "bg-(--ml-bg-brand-faint)",
        selected && "shadow-[inset_3px_0_0_var(--ml-border-focus)]",
      )}
    >
      <TableCell rowHeader className="py-[4px]">
        <span className="t-s-table-strong block text-(--ml-text-primary)">{medicineName(v, locale)}</span>
        <span className="t-s-caption block text-(--ml-text-secondary)">{sub}</span>
      </TableCell>
      <TableCell kind="muted">{unit}</TableCell>
      <TableCell>{r.batch.batchNo}</TableCell>
      <TableCell kind="numeric" data-testid="cell-onhand" {...flashOnHand}>
        {n(r.onHand)}
      </TableCell>
      <TableCell
        kind="numeric"
        data-testid="cell-reserved"
        {...flashReserved}
        className={cx(r.reserved === 0 && "font-normal text-(--ml-text-secondary)")}
      >
        {n(r.reserved)}
      </TableCell>
      <TableCell
        kind="numeric"
        data-testid="cell-available"
        {...flashAvailable}
        className={cx(r.available === 0 && "font-normal text-(--ml-text-secondary)")}
      >
        {n(r.available)}
      </TableCell>
      <TableCell kind="numeric">{formatBDT(r.batch.price)}</TableCell>
      <TableCell>
        <span
          className={cx(
            "inline-flex items-center gap-(--ml-space-4)",
            expired && "text-(--ml-status-critical-fg)",
          )}
        >
          {expiryText(r.batch.expiry)}
          {expired && <Icon name="close" size={14} label={t("inv.expiredMark")} />}
        </span>
      </TableCell>
      <TableCell kind="muted">
        {tone ? (
          <Badge tone={tone} showIcon={false} className="t-s-caption font-normal">
            {t(`inv.st.${r.status}` as MessageKey)}
          </Badge>
        ) : (
          <span className="t-s-caption">{t(`inv.st.${r.status}` as MessageKey)}</span>
        )}
      </TableCell>
      <TableCell kind="muted">
        <span className="t-s-caption">{sync}</span>
      </TableCell>
      <TableCell className="w-[48px] pr-(--ml-space-8)">
        <IconButton
          icon="more"
          variant="ghost"
          size="compact"
          label={t("inv.rowAction", { name: medicineName(v, locale), batch: r.batch.batchNo })}
          onClick={onOpen}
        />
      </TableCell>
    </tr>
  );
}
