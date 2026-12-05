"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Toast, ToastRegion } from "@/components/ui/Toast";
import { formatBDT } from "@/domain/core";
import { stockRows } from "@/domain/medicine/pharmacy-insights";
import { poTotals } from "@/domain/medicine/pharmacy-ops";
import type { CatalogItem, PurchaseOrder } from "@/domain/types";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { descriptorLabel, formLabel, medicineName, unitLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { MY_PHARMACY_ID } from "@/mock/seed";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useNow } from "@/store/DemoProvider";
import { useApi } from "@/store/use-api";
import { Pill, useMoney, useNum } from "./parts";

type Line = { catalogItemId: string; packs: number };
const newToken = () => `po-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

function packKind(c: CatalogItem): "box" | "pack" | "carton" {
  const w = c.packLabel.split(" ")[0].toLowerCase();
  return w === "carton" ? "carton" : w === "pack" ? "pack" : "box";
}

export function ProcurementScreen() {
  const t = useT();
  const locale = useLocale();
  const money = useMoney();
  const num = useNum();
  const api = useApi();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow();
  const [distributorId, setDistributorId] = useState(state.distributors[0]?.id ?? "");
  const [query, setQuery] = useState("");
  const [lines, setLines] = useState<Line[]>([]);
  const [activePo, setActivePo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [receiving, setReceiving] = useState(false);
  const [confirmPlace, setConfirmPlace] = useState(false);
  const [toast, setToast] = useState<{ text: string; n: number } | null>(null);
  // Synchronous guards: a second click (or Enter) before React re-renders never re-submits.
  const placingRef = useRef(false);
  const receivingRef = useRef(false);
  const tokenRef = useRef("");
  useEffect(() => {
    tokenRef.current = newToken();
  }, []);
  useEffect(() => {
    if (!toast) return;
    const id = window.setTimeout(() => setToast(null), 4000);
    return () => window.clearTimeout(id);
  }, [toast]);
  const showToast = (text: string) => setToast((p) => ({ text, n: (p?.n ?? 0) + 1 }));

  const distributor = state.distributors.find((d) => d.id === distributorId)!;
  const rows = useMemo(() => stockRows(state, MY_PHARMACY_ID, now), [state, now]);
  const lowRows = rows.filter((r) => r.low || r.out);
  const suggested = new Set(lowRows.map((r) => r.variant.id));
  const variant = (id: string) => state.variants.find((v) => v.id === id)!;
  const q = query.trim().toLowerCase();
  const catalog = state.catalog.filter(
    (c) =>
      c.distributorId === distributorId &&
      (!q ||
        variant(c.variantId).name.toLowerCase().includes(q) ||
        variant(c.variantId).generic.toLowerCase().includes(q)),
  );
  const po = activePo ? state.purchaseOrders.find((p) => p.id === activePo) : undefined;
  const totals = poTotals(state, distributorId, lines);
  const packs = (c: CatalogItem, n: number) =>
    n === 1
      ? t(`ph.po.unit.${packKind(c)}1` as MessageKey)
      : t(`ph.po.unit.${packKind(c)}` as MessageKey, { count: n });
  const item = (id: string) => state.catalog.find((c) => c.id === id)!;
  const minText = (m: number) => money(m);

  // Supplier comparison from the seeded catalog: cheapest per-unit price per variant, fastest
  // lead time and lowest minimum order across distributors.
  const bestUnitPrice = useMemo(() => {
    const best = new Map<string, { perUnit: number; catalogItemId: string; offers: number }>();
    for (const c of state.catalog) {
      const perUnit = c.pricePerPack / c.unitsPerPack;
      const cur = best.get(c.variantId);
      if (!cur) best.set(c.variantId, { perUnit, catalogItemId: c.id, offers: 1 });
      else
        best.set(c.variantId, {
          ...(perUnit < cur.perUnit ? { perUnit, catalogItemId: c.id } : cur),
          offers: cur.offers + 1,
        });
    }
    return best;
  }, [state.catalog]);
  const fastestLead = Math.min(...state.distributors.map((d) => d.leadDays));
  const lowestMin = Math.min(...state.distributors.map((d) => d.minOrder));
  const etaText = (leadDays: number) =>
    leadDays <= 1 ? t("ph.po.tomorrow") : t("ph.po.inDays", { days: leadDays });

  const add = (c: CatalogItem) => {
    setError(null);
    setActivePo(null);
    setLines((ls) =>
      ls.some((l) => l.catalogItemId === c.id) ? ls : [...ls, { catalogItemId: c.id, packs: c.minPacks }],
    );
  };
  const setPacks = (id: string, n: number) =>
    setLines((ls) =>
      ls.map((l) => (l.catalogItemId === id ? { ...l, packs: Math.max(item(id).minPacks, n) } : l)),
    );

  const place = async () => {
    if (placingRef.current) return;
    placingRef.current = true;
    setBusy(true);
    setError(null);
    const token = tokenRef.current;
    const res = await api.placePurchaseOrder({
      clientToken: token,
      pharmacyId: MY_PHARMACY_ID,
      distributorId,
      lines,
    });
    setBusy(false);
    setConfirmPlace(false);
    placingRef.current = false;
    if (!res.ok) return setError(res.error.message);
    const placed = res.state.purchaseOrders[0];
    setActivePo(placed.id);
    setLines([]);
    tokenRef.current = newToken();
    showToast(t("ph.po.placedToast", { id: placed.id, name: distributor.name }));
  };

  const receive = async () => {
    if (!po || po.status !== "placed" || receivingRef.current) return;
    receivingRef.current = true;
    setReceiving(true);
    const res = await api.receivePurchaseOrder(po.id);
    setReceiving(false);
    setConfirm(false);
    receivingRef.current = false;
    if (!res.ok) setError(res.error.message);
    else showToast(t("ph.po.receivedToast", { id: po.id }));
  };

  const timeFmt = (at: number) =>
    new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
      hour: "numeric",
      minute: "2-digit",
      hour12: true,
    })
      .format(at)
      .replace(/ (AM|PM)$/i, (m) => m.toLowerCase());
  const poLinesText = (p: PurchaseOrder) =>
    p.lines
      .map((l) => {
        const c = item(l.catalogItemId);
        return `${medicineName(variant(c.variantId), locale)} +${num(c.unitsPerPack * l.packs)}`;
      })
      .join(", ");
  const shownDistributor = po ? state.distributors.find((d) => d.id === po.distributorId)! : distributor;
  const shownLines: Line[] = po ? po.lines : lines;
  const shownTotals = po ? { subtotal: po.subtotal, deliveryFee: po.deliveryFee, total: po.total } : totals;

  return (
    <div
      data-testid="screen-pharmacy-procurement"
      className="flex min-h-0 flex-1 flex-col lg:flex-row max-sm:[&_button]:min-h-[44px] max-sm:[&_button]:min-w-[44px] max-sm:[&_select]:min-h-[44px]"
    >
      <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-12) p-(--ml-space-16) sm:px-(--ml-space-20)">
        {/* Restock suggestions (simulated) */}
        <section
          aria-labelledby="po-sugg"
          className="rounded-(--ml-radius-md) border border-dashed border-(--ml-border-strong) bg-(--ml-bg-staff-subtle) p-[14px]"
        >
          <div className="flex items-center gap-(--ml-space-8)">
            <Icon name="analytics" size={16} className="text-(--ml-icon-brand)" />
            <h2 id="po-sugg" className="t-s-label m-0 flex-1 text-(--ml-text-primary)">
              {t("ph.po.suggTitle")}
            </h2>
            <Pill tone="neutral">{t("ph.simulated")}</Pill>
          </div>
          <p
            className="t-s-caption m-0 mt-(--ml-space-8) text-(--ml-text-secondary)"
            data-testid="po-suggestions"
          >
            {hydrated &&
              (lowRows.length
                ? `${lowRows
                    .map((r) =>
                      t("ph.po.suggLine", {
                        name: medicineName(r.variant, locale),
                        available: r.level.available,
                        reorder: r.reorderLevel,
                      }),
                    )
                    .join(" ")} ${t("ph.po.suggAction", { distributor: distributor.name })}`
                : t("ph.po.suggNone"))}
          </p>
        </section>

        <section aria-labelledby="po-dir" className="flex flex-col gap-(--ml-space-12)">
          <h2 id="po-dir" className="t-s-label m-0 text-(--ml-text-secondary)">
            {t("ph.po.dirTitle")}
          </h2>
          <div
            role="radiogroup"
            aria-labelledby="po-dir"
            className="grid grid-cols-1 gap-(--ml-space-8) sm:grid-cols-3"
          >
            {state.distributors.map((d) => {
              const selected = d.id === distributorId;
              const fastest = d.leadDays === fastestLead;
              const cheapestMin = d.minOrder === lowestMin;
              return (
                <button
                  key={d.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    if (d.id !== distributorId) setLines([]);
                    setDistributorId(d.id);
                    setActivePo(null);
                    setError(null);
                  }}
                  className={cx(
                    "flex min-h-[162px] flex-col items-start rounded-(--ml-radius-md) border px-(--ml-space-12) py-[10px] text-left",
                    selected
                      ? "border-(--ml-border-brand) bg-(--ml-bg-brand-faint)"
                      : "border-(--ml-border-staff) bg-(--ml-bg-base) hover:border-(--ml-border-strong)",
                  )}
                >
                  <span className="mb-(--ml-space-8) flex size-[32px] items-center justify-center rounded-(--ml-radius-sm) bg-(--ml-bg-staff) text-(--ml-icon-brand)">
                    <Icon name="supplier" size={18} />
                  </span>
                  <span className="t-s-table-strong text-(--ml-text-primary)">{d.name}</span>
                  <span className="t-s-caption text-(--ml-text-secondary)">
                    {t("ph.po.dirMeta", { city: d.city, lead: d.leadLabel, min: minText(d.minOrder) })}
                  </span>
                  {(fastest || cheapestMin) && (
                    <span className="mt-(--ml-space-8) flex flex-wrap gap-(--ml-space-4)">
                      {fastest && <Pill tone="info">{t("ph.po.fastest")}</Pill>}
                      {cheapestMin && <Pill tone="info">{t("ph.po.lowestMin")}</Pill>}
                    </span>
                  )}
                  <Pill tone={d.badge.startsWith("Authorized") ? "success" : "neutral"} className="mt-auto">
                    {d.badge}
                  </Pill>
                </button>
              );
            })}
          </div>
        </section>

        <section aria-labelledby="po-cat" className="flex flex-col gap-(--ml-space-8) pt-(--ml-space-4)">
          <div className="flex flex-wrap items-center gap-(--ml-space-12)">
            <h2 id="po-cat" className="t-s-label m-0 flex-1 text-(--ml-text-secondary)">
              {t("ph.po.catalogTitle", { name: distributor.name })}
            </h2>
            <label className="flex h-[32px] w-[220px] items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-(--ml-border-strong) bg-(--ml-bg-base) px-(--ml-space-12)">
              <Icon name="search" size={14} className="text-(--ml-icon-secondary)" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t("ph.po.searchCatalog")}
                aria-label={t("ph.po.searchCatalog")}
                className="t-s-table min-w-0 flex-1 bg-transparent outline-none placeholder:text-(--ml-text-secondary)"
              />
            </label>
          </div>
          <div className="relative overflow-x-auto rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base)">
            <table className="w-full min-w-[788px] table-fixed border-collapse text-left">
              <caption className="sr-only">{t("ph.po.catalogTitle", { name: distributor.name })}</caption>
              <thead>
                <tr className="t-s-table-header h-[32px] bg-(--ml-bg-staff) whitespace-nowrap text-(--ml-text-secondary) uppercase">
                  <th scope="col" className="px-[10px] font-[inherit]">
                    {t("ph.po.col.product")}
                  </th>
                  <th scope="col" className="w-[160px] px-[10px] font-[inherit]">
                    {t("ph.po.col.pack")}
                  </th>
                  <th scope="col" className="w-[84px] px-[10px] text-right font-[inherit]">
                    {t("ph.po.col.min")}
                  </th>
                  <th scope="col" className="w-[96px] px-[10px] text-right font-[inherit]">
                    {t("ph.po.col.price")}
                  </th>
                  <th scope="col" className="w-[110px] px-[10px] font-[inherit]">
                    {t("ph.po.col.availability")}
                  </th>
                  <th scope="col" className="w-[70px] px-[10px] font-[inherit]">
                    {t("ph.po.col.lead")}
                  </th>
                  <th scope="col" className="w-[106px] px-[10px] font-[inherit] [&:lang(bn)]:w-[132px]">
                    <span className="sr-only">{t("ph.po.col.action")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {catalog.map((c) => {
                  const v = variant(c.variantId);
                  const sug = hydrated && suggested.has(c.variantId);
                  const inCart = lines.some((l) => l.catalogItemId === c.id);
                  const name = medicineName(v, locale);
                  return (
                    <tr
                      key={c.id}
                      data-testid={`po-row-${c.variantId}`}
                      className={cx(
                        "h-[49px] border-t border-(--ml-border-staff)",
                        sug && "bg-(--ml-bg-brand-faint)",
                      )}
                    >
                      <th scope="row" className="px-[10px] py-[4px] text-left font-[inherit]">
                        <span className="t-s-table-strong block truncate text-(--ml-text-primary)">
                          {name}
                        </span>
                        <span className="t-s-caption block truncate text-(--ml-text-secondary)">
                          {(c.note ??
                            (v.descriptor
                              ? descriptorLabel(v.descriptor, locale)
                              : formLabel(v.form, locale))) + (sug ? ` · ${t("ph.po.suggested")}` : "")}
                        </span>
                      </th>
                      <td className="t-s-table truncate px-[10px] text-(--ml-text-secondary)">
                        {c.packLabel}
                      </td>
                      <td className="t-s-numeric px-[10px] text-right whitespace-nowrap text-(--ml-text-primary)">
                        {packs(c, c.minPacks)}
                      </td>
                      <td className="px-[10px] text-right">
                        <span className="t-s-numeric block text-(--ml-text-primary)">
                          {money(c.pricePerPack)}
                        </span>
                        {(() => {
                          const best = bestUnitPrice.get(c.variantId);
                          if (!best || best.offers < 2) return null;
                          if (best.catalogItemId === c.id)
                            return (
                              <span
                                className="t-s-caption block whitespace-nowrap text-(--ml-status-success-fg)"
                                data-testid={`po-best-${c.variantId}`}
                                title={t("ph.po.bestPriceNamed", { name })}
                              >
                                {t("ph.po.bestPrice")}
                              </span>
                            );
                          const other = item(best.catalogItemId);
                          const otherD = state.distributors.find((d) => d.id === other.distributorId);
                          return (
                            <span className="t-s-caption block truncate text-(--ml-text-secondary)">
                              {t("ph.po.cheaperAt", {
                                price: money(Math.round(best.perUnit * c.unitsPerPack)),
                                name: otherD?.name.split(" ")[0] ?? "",
                              })}
                            </span>
                          );
                        })()}
                      </td>
                      <td
                        className={cx(
                          "t-s-table px-[10px] whitespace-nowrap",
                          c.availability === "In stock"
                            ? "text-(--ml-text-primary)"
                            : "text-(--ml-status-warning-fg)",
                        )}
                      >
                        {t(`ph.po.avail.${c.availability}` as MessageKey)}
                      </td>
                      <td className="t-s-table px-[10px] whitespace-nowrap text-(--ml-text-secondary)">
                        {c.leadLabel}
                      </td>
                      <td className="px-[10px]">
                        <Button
                          variant={sug && !inCart ? "primary" : "secondary"}
                          size="compact"
                          icon={inCart ? "check" : "plus"}
                          disabled={c.availability === "Out of stock"}
                          aria-pressed={inCart}
                          aria-label={t("ph.po.addNamed", { name })}
                          onClick={() => add(c)}
                        >
                          {inCart ? t("ph.po.added") : t("ph.po.add")}
                        </Button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {catalog.length === 0 && (
              <p className="t-s-label m-0 p-(--ml-space-16) text-(--ml-text-secondary)">
                {t("ph.po.noResults", { query })}
              </p>
            )}
          </div>
        </section>

        <section aria-labelledby="po-hist" className="flex flex-col gap-(--ml-space-8)">
          <h2 id="po-hist" className="t-s-label m-0 text-(--ml-text-secondary)">
            {t("ph.po.history")}
          </h2>
          <div className="relative overflow-x-auto rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base)">
            {hydrated && state.purchaseOrders.length > 0 ? (
              <table className="w-full border-collapse text-left">
                <caption className="sr-only">{t("ph.po.history")}</caption>
                <thead>
                  <tr className="t-s-table-header h-[36px] bg-(--ml-bg-staff) whitespace-nowrap text-(--ml-text-secondary) uppercase">
                    <th scope="col" className="px-(--ml-space-12) font-[inherit]">
                      {t("ph.po.col.id")}
                    </th>
                    <th scope="col" className="px-(--ml-space-12) font-[inherit]">
                      {t("ph.po.col.distributor")}
                    </th>
                    <th scope="col" className="px-(--ml-space-12) text-right font-[inherit]">
                      {t("ph.po.col.total")}
                    </th>
                    <th scope="col" className="px-(--ml-space-12) font-[inherit]">
                      {t("ph.po.col.status")}
                    </th>
                    <th scope="col" className="px-(--ml-space-12) font-[inherit]">
                      <span className="sr-only">{t("ph.po.view")}</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {state.purchaseOrders.map((p) => (
                    <tr key={p.id} className="h-(--ml-row-height) border-t border-(--ml-border-staff)">
                      <th scope="row" className="t-s-table-strong px-(--ml-space-12) text-left">
                        {p.id}
                      </th>
                      <td className="t-s-table px-(--ml-space-12)">
                        {state.distributors.find((d) => d.id === p.distributorId)?.name}
                      </td>
                      <td className="t-s-numeric px-(--ml-space-12) text-right">{money(p.total)}</td>
                      <td className="px-(--ml-space-12)">
                        <Pill tone={p.status === "received" ? "success" : "info"}>
                          {t(p.status === "received" ? "ph.po.received" : "ph.po.placed")}
                        </Pill>
                      </td>
                      <td className="w-[1%] px-(--ml-space-12)">
                        <Button
                          variant="quiet"
                          size="compact"
                          aria-label={t("ph.po.viewNamed", { id: p.id })}
                          onClick={() => {
                            setActivePo(p.id);
                            setDistributorId(p.distributorId);
                          }}
                        >
                          {t("ph.po.view")}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="t-s-label m-0 p-(--ml-space-16) text-(--ml-text-secondary)">
                {t("ph.po.historyEmpty")}
              </p>
            )}
          </div>
        </section>
      </div>

      {/* ------------------------------------------------ PO panel */}
      <aside
        aria-labelledby="po-panel-title"
        data-testid="po-panel"
        className="flex w-full shrink-0 flex-col gap-(--ml-space-12) border-t border-(--ml-border-staff) bg-(--ml-bg-base) px-(--ml-space-20) py-(--ml-space-16) lg:sticky lg:top-[56px] lg:h-[calc(100dvh-56px)] lg:w-[340px] lg:overflow-y-auto lg:border-t-0 lg:border-l xl:w-[380px]"
      >
        <div className="flex items-start gap-(--ml-space-8)">
          <div className="min-w-0 flex-1">
            <h2 id="po-panel-title" className="t-s-section m-0 text-(--ml-text-primary)">
              {po ? po.id : t("ph.po.draft")}
            </h2>
            <p className="t-s-caption m-0 text-(--ml-text-secondary)">
              {t("ph.po.draftSub", { name: shownDistributor.name, lead: shownDistributor.leadLabel })}
            </p>
          </div>
          {po && (
            <Pill tone={po.status === "received" ? "success" : "info"} className="t-s-label">
              {t(po.status === "received" ? "ph.po.received" : "ph.po.placed")}
            </Pill>
          )}
        </div>

        {shownLines.length === 0 ? (
          <p className="t-s-label m-0 rounded-(--ml-radius-sm) border border-dashed border-(--ml-border-default) p-(--ml-space-16) text-(--ml-text-secondary)">
            {t("ph.po.emptyDraft")}
          </p>
        ) : (
          <ul className="m-0 list-none p-0">
            {shownLines.map((l) => {
              const c = item(l.catalogItemId);
              const v = variant(c.variantId);
              const name = medicineName(v, locale);
              const units = c.unitsPerPack * l.packs;
              return (
                <li
                  key={l.catalogItemId}
                  data-testid={`po-line-${c.variantId}`}
                  className="flex items-start gap-(--ml-space-8) border-b border-(--ml-border-staff) py-(--ml-space-8)"
                >
                  <div className="min-w-0 flex-1">
                    <p className="t-s-table-strong m-0 text-(--ml-text-primary)">{name}</p>
                    <p className="t-s-caption m-0 text-(--ml-text-secondary)">
                      {t("ph.po.lineMeta", {
                        packs: packs(c, l.packs),
                        units: `${num(units)} ${unitLabel(v.unit, units, locale)}`,
                        price: formatBDT(Math.round(c.pricePerPack / c.unitsPerPack)),
                      })}
                    </p>
                    {!po && (
                      <div className="mt-(--ml-space-8) flex items-center gap-(--ml-space-4)">
                        <button
                          type="button"
                          aria-label={`${t("ph.pos.decrease")} — ${name}`}
                          disabled={l.packs <= c.minPacks}
                          onClick={() => setPacks(c.id, l.packs - 1)}
                          className="flex size-[28px] items-center justify-center rounded-(--ml-radius-xs) border border-(--ml-border-default) disabled:text-(--ml-text-disabled)"
                        >
                          <Icon name="minus" size={12} />
                        </button>
                        <span
                          className="t-s-numeric w-[28px] text-center"
                          aria-label={t("ph.po.packsLabel", { name })}
                        >
                          {num(l.packs)}
                        </span>
                        <button
                          type="button"
                          aria-label={`${t("ph.pos.increase")} — ${name}`}
                          onClick={() => setPacks(c.id, l.packs + 1)}
                          className="flex size-[28px] items-center justify-center rounded-(--ml-radius-xs) border border-(--ml-border-default)"
                        >
                          <Icon name="plus" size={12} />
                        </button>
                        <button
                          type="button"
                          aria-label={t("ph.po.remove", { name })}
                          onClick={() => setLines((ls) => ls.filter((x) => x.catalogItemId !== c.id))}
                          className="ml-auto flex size-[28px] items-center justify-center text-(--ml-icon-secondary) hover:text-(--ml-status-critical-fg)"
                        >
                          <Icon name="trash" size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                  <span className="t-s-numeric text-(--ml-text-primary)">
                    {money(c.pricePerPack * l.packs)}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        <dl className="m-0 flex flex-col gap-(--ml-space-12)">
          <div className="flex justify-between">
            <dt className="t-s-table text-(--ml-text-secondary)">{t("ph.po.subtotal")}</dt>
            <dd className="t-s-numeric m-0">{money(shownTotals.subtotal)}</dd>
          </div>
          <div className="flex justify-between gap-(--ml-space-8)">
            <dt className="t-s-table text-(--ml-text-secondary)">{t("ph.po.delivery")}</dt>
            <dd className="t-s-numeric m-0 text-right">
              {t("ph.po.deliveryVal", {
                fee: money(shownTotals.deliveryFee),
                min: money(shownDistributor.freeDeliveryOver),
              })}
            </dd>
          </div>
          <div className="flex items-center justify-between">
            <dt className="t-s-section text-(--ml-text-primary)">{t("ph.po.total")}</dt>
            <dd className="t-s-numeric-large m-0" data-testid="po-total">
              {money(shownTotals.total)}
            </dd>
          </div>
        </dl>
        <p className="t-s-caption m-0 flex gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-bg-staff) px-[10px] py-(--ml-space-8) text-(--ml-text-secondary)">
          <Icon name="info" size={14} className="mt-[1px] shrink-0" />
          {t("ph.po.commission")}
        </p>
        {po?.status === "received" && (
          <p
            role="status"
            className="t-s-label m-0 flex gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-status-success-bg) p-(--ml-space-12) text-(--ml-text-primary)"
          >
            <Icon name="check" size={16} className="mt-[1px] shrink-0 text-(--ml-status-success-fg)" />
            {t("ph.po.receivedNote", { time: timeFmt(po.receivedAt ?? now), lines: poLinesText(po) })}
          </p>
        )}

        <div className="mt-auto flex flex-col gap-(--ml-space-8) pt-(--ml-space-16)">
          {error && (
            <p role="alert" className="t-s-label m-0 text-(--ml-status-critical-fg)">
              {error}
            </p>
          )}
          {!po && lines.length > 0 && !totals.meetsMinimum && (
            <p className="t-s-caption m-0 text-(--ml-status-warning-fg)">
              {t("ph.po.belowMin", {
                min: money(totals.minOrder),
                short: money(totals.minOrder - totals.subtotal),
              })}
            </p>
          )}
          {!po && (
            <Button
              variant="primary"
              size="compact"
              icon="purchase-order"
              fullWidth
              disabled={!lines.length || !totals.meetsMinimum}
              loading={busy}
              onClick={() => setConfirmPlace(true)}
            >
              {t("ph.po.place")}
            </Button>
          )}
          {po?.status === "placed" && (
            <>
              <p className="t-s-caption m-0 text-(--ml-text-secondary)">
                {t("ph.po.statusPlaced", {
                  time: timeFmt(po.placedAt),
                  eta: etaText(shownDistributor.leadDays),
                })}
              </p>
              <Button
                variant="primary"
                size="compact"
                icon="inventory"
                fullWidth
                disabled={receiving}
                onClick={() => setConfirm(true)}
              >
                {t("ph.po.receive")}
              </Button>
              <p className="t-s-caption m-0 text-(--ml-text-secondary)">{t("ph.po.receiveNote")}</p>
            </>
          )}
          {po?.status === "received" && (
            <>
              <Button variant="primary" size="compact" icon="lock" fullWidth disabled>
                {t("ph.po.received")}
              </Button>
              <ButtonLink
                href="/pharmacy/analytics/"
                variant="quiet"
                size="compact"
                icon="analytics"
                className="self-center"
              >
                {t("ph.po.openAnalytics")}
              </ButtonLink>
            </>
          )}
          {po && (
            <Button
              variant="secondary"
              size="compact"
              icon="plus"
              fullWidth
              onClick={() => setActivePo(null)}
            >
              {t("ph.po.newPo")}
            </Button>
          )}
        </div>
      </aside>

      <ConfirmDialog
        open={confirm && !!po}
        onClose={() => setConfirm(false)}
        tone="info"
        title={po ? t("ph.po.receiveTitle", { id: po.id }) : ""}
        confirmLabel={t("ph.po.receiveConfirm")}
        cancelLabel={t("ph.cancel")}
        confirmIcon="inventory"
        loading={receiving}
        onConfirm={() => void receive()}
      >
        {po ? t("ph.po.receiveBody", { lines: poLinesText(po) }) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={confirmPlace && !po && lines.length > 0}
        onClose={() => setConfirmPlace(false)}
        tone="info"
        title={t("ph.po.placeTitle", { name: distributor.name })}
        confirmLabel={t("ph.po.placeConfirm")}
        cancelLabel={t("ph.cancel")}
        confirmIcon="purchase-order"
        loading={busy}
        onConfirm={() => void place()}
      >
        {t("ph.po.placeBody", {
          lines: lines
            .map((l) => {
              const c = item(l.catalogItemId);
              return `${medicineName(variant(c.variantId), locale)} × ${packs(c, l.packs)}`;
            })
            .join(", "),
          total: money(totals.total),
          eta: etaText(distributor.leadDays),
        })}
      </ConfirmDialog>

      <ToastRegion>{toast && <Toast key={toast.n}>{toast.text}</Toast>}</ToastRegion>
    </div>
  );
}
