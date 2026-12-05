"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Brand } from "@/components/brand/Brand";
import { Icon } from "@/components/icons/Icon";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { DemoTag } from "@/components/ui/DemoTag";
import { IconButton } from "@/components/ui/IconButton";
import { AnimatedNumber, useListPresence } from "@/components/ui/motion";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Tabs } from "@/components/ui/Tabs";
import { useModal } from "@/components/ui/useModal";
import { pad } from "@/domain/core";
import { checkCart, saleTotals, type CartLine } from "@/domain/medicine/pharmacy-ops";
import { FAST_MOVING, stockRows, type StockRow } from "@/domain/medicine/pharmacy-insights";
import { isSellable, stockLevel } from "@/domain/medicine/stock";
import type { Sale } from "@/domain/types";
import { useLocale, useT } from "@/i18n";
import { descriptorLabel, formLabel, medicineName, unitLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { MY_PHARMACY_ID } from "@/mock/seed";
import { useDemoState, useDemoStore, useHydrated } from "@/store/demo-store";
import { useNow } from "@/store/DemoProvider";
import { useApi } from "@/store/use-api";
import { Kbd, Pill, useMoney, useNum } from "./parts";

type Tab = "all" | "fast" | "rx" | "low";
type Draft = { variantId: string; draft: string };
type Receipt = {
  sale: Sale;
  before: Record<string, { onHand: number; available: number }>;
};

const DISCOUNTS = [0, 5, 10];
const newToken = () => `pos-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const parseQty = (s: string) => (/^\s*\d+\s*$/.test(s) ? Number(s) : NaN);
const expiryLabel = (e: string | null) => (e ? `${e.slice(5, 7)}/${e.slice(0, 4)}` : "");

export function PosScreen() {
  const t = useT();
  const locale = useLocale();
  const money = useMoney();
  const num = useNum();
  const api = useApi();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow();
  const searchRef = useRef<HTMLInputElement>(null);
  const tokenRef = useRef<string>("");
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [cart, setCart] = useState<Draft[]>([]);
  const [held, setHeld] = useState<Draft[] | null>(null);
  const [discount, setDiscount] = useState(0);
  const [payment, setPayment] = useState<"cash" | "wallet">("cash");
  const [cashDraft, setCashDraft] = useState<string | null>(null);
  const [rxChecked, setRxChecked] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState("");
  const [confirmClear, setConfirmClear] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [hi, setHi] = useState(0);
  const [scanError, setScanError] = useState<string | null>(null);
  // Synchronous guard: F9 / Ctrl+Enter / click in the same frame can't start a second sale.
  const busyRef = useRef(false);

  useEffect(() => {
    tokenRef.current = newToken();
  }, []);

  const pharmacy = state.pharmacies.find((p) => p.id === MY_PHARMACY_ID)!;
  const rows = useMemo(() => stockRows(state, MY_PHARMACY_ID, now), [state, now]);
  const byId = useMemo(() => new Map(rows.map((r) => [r.variant.id, r])), [rows]);
  const q = query.trim().toLowerCase();
  const matches = (r: StockRow) =>
    !!q &&
    (r.variant.name.toLowerCase().includes(q) ||
      r.variant.generic.toLowerCase().includes(q) ||
      r.variant.aliases.some((a) => a.toLowerCase().includes(q)) ||
      r.batch?.batchNo.toLowerCase() === q);
  const filters: Record<Tab, (r: StockRow) => boolean> = {
    all: () => true,
    fast: (r) => FAST_MOVING.includes(r.variant.id),
    rx: (r) => r.variant.rx,
    low: (r) => r.low || r.out,
  };
  const visible = rows.filter(filters[tab]);
  // Keyboard picks: sellable search hits in table order; ↑/↓ move, Enter adds.
  const picks = q ? visible.filter((r) => matches(r) && !r.out) : [];
  const picked = picks[Math.min(hi, picks.length - 1)] ?? null;

  const lines: CartLine[] = cart.map((c) => ({ variantId: c.variantId, qty: parseQty(c.draft) }));
  const checks = checkCart(state, MY_PHARMACY_ID, lines, now);
  const totals = saleTotals(
    state,
    MY_PHARMACY_ID,
    lines.map((l) => ({ ...l, qty: Number.isFinite(l.qty) ? l.qty : 0 })),
    discount,
    now,
  );
  const bad = checks.find((c) => !c.ok);
  const hasRx = cart.some((c) => byId.get(c.variantId)?.variant.rx);
  const autoCash = Math.max(10_000, Math.ceil(totals.total / 10_000) * 10_000);
  const cashPaisa = cashDraft === null ? autoCash : Math.round(Number(cashDraft || "0") * 100);
  const cashShort = payment === "cash" && cart.length > 0 && !(cashPaisa >= totals.total);
  const canComplete = cart.length > 0 && !bad && (!hasRx || rxChecked) && !cashShort && !busy;
  const invoiceId = `INV-DEMO-${pad(state.counters.invoice)}`;

  const add = (variantId: string, msgKey: "ph.pos.added" | "ph.pos.scanned" = "ph.pos.added") => {
    const row = byId.get(variantId);
    if (!row || row.out) return;
    setCart((c) => {
      const hit = c.find((x) => x.variantId === variantId);
      if (hit)
        return c.map((x) =>
          x.variantId === variantId ? { ...x, draft: String((parseQty(x.draft) || 0) + 1) } : x,
        );
      return [...c, { variantId, draft: "1" }];
    });
    setError(null);
    setScanError(null);
    setNotice(t(msgKey, { name: medicineName(row.variant, locale) }));
  };

  /** Barcode simulation: a seeded batch number adds its medicine, or explains why it can't be sold. */
  const scan = (raw: string): "added" | "blocked" | null => {
    const code = raw.trim().toLowerCase();
    if (!code || code === "—") return null;
    const batch = state.batches.find(
      (b) => b.pharmacyId === MY_PHARMACY_ID && b.batchNo.toLowerCase() === code,
    );
    const row = batch && byId.get(batch.variantId);
    if (!batch || !row) return null;
    const name = medicineName(row.variant, locale);
    let problem: string | null = null;
    if (!isSellable(batch, now))
      problem = t(batch.listed ? "ph.pos.scanExpired" : "ph.pos.scanUnlisted", {
        batch: batch.batchNo,
        name,
      });
    else if (row.out)
      problem = t(row.level.reserved > 0 ? "ph.pos.scanReserved" : "ph.pos.scanOut", { name });
    if (problem) {
      setScanError(problem);
      setNotice(problem);
      return "blocked";
    }
    add(batch.variantId, "ph.pos.scanned");
    return "added";
  };

  const submitSearch = () => {
    if (!q) return;
    const scanned = scan(query);
    // A blocked scan keeps the code selected next to its inline error; the next scan replaces it.
    if (scanned === "blocked") searchRef.current?.select();
    if (scanned === "added") setQuery("");
    if (scanned) return;
    if (picked) {
      add(picked.variant.id);
      setQuery("");
      setHi(0);
    } else setNotice(t("ph.pos.noMatch", { query }));
  };

  const demoScan = () => {
    const typed = q ? scan(query) : null;
    if (typed === "added") setQuery("");
    if (typed) return;
    const code = byId.get("paracetamol-500")?.batch?.batchNo;
    if (!code || !scan(code)) add("paracetamol-500", "ph.pos.scanned");
    searchRef.current?.focus();
  };

  const resetSale = () => {
    setCart([]);
    setDiscount(0);
    setPayment("cash");
    setCashDraft(null);
    setRxChecked(false);
    setError(null);
    tokenRef.current = newToken();
  };

  const complete = async () => {
    if (!canComplete || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    const before: Receipt["before"] = {};
    for (const l of lines) {
      const lv = stockLevel(state, MY_PHARMACY_ID, l.variantId, now);
      before[l.variantId] = { onHand: lv.sellableOnHand, available: lv.available };
    }
    const token = tokenRef.current;
    const res = await api.completeSale({
      clientToken: token,
      pharmacyId: MY_PHARMACY_ID,
      lines,
      discountPct: discount,
      payment,
      cashReceived: payment === "cash" ? cashPaisa : undefined,
      rxChecked,
    });
    busyRef.current = false;
    setBusy(false);
    if (!res.ok) {
      setError(res.error.message);
      return;
    }
    const sale = useDemoStore.getState().state.sales.find((s) => s.clientToken === token);
    if (sale) setReceipt({ sale, before });
  };
  const completeRef = useRef(complete);
  useEffect(() => {
    completeRef.current = complete;
  });

  const newSale = () => {
    setReceipt(null);
    resetSale();
    window.setTimeout(() => searchRef.current?.focus(), 0);
  };

  // Keyboard handoff: F2 or / search, F9 or Ctrl+Enter complete, Esc clear (confirm).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (receipt || confirmClear) return;
      const el = e.target as HTMLElement | null;
      const typing = !!el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));
      if (e.key === "F2" || (e.key === "/" && !typing && !e.ctrlKey && !e.metaKey && !e.altKey)) {
        e.preventDefault();
        searchRef.current?.focus();
        searchRef.current?.select();
      } else if (e.key === "F9" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
        e.preventDefault();
        void completeRef.current();
      } else if (e.key === "Escape" && cart.length && !e.defaultPrevented) {
        setConfirmClear(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cart.length, receipt, confirmClear]);

  const setDraft = (variantId: string, draft: string) =>
    setCart((c) => c.map((x) => (x.variantId === variantId ? { ...x, draft } : x)));
  const step = (variantId: string, d: number) =>
    setCart((c) =>
      c.flatMap((x) => {
        if (x.variantId !== variantId) return [x];
        const n = (parseQty(x.draft) || 0) + d;
        return n <= 0 ? [] : [{ ...x, draft: String(n) }];
      }),
    );

  /** + / − or ↑ / ↓ anywhere on a focused cart line changes its quantity. */
  const lineKeys = (variantId: string) => (e: React.KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const d =
      e.key === "+" || e.key === "=" || e.key === "ArrowUp"
        ? 1
        : e.key === "-" || e.key === "−" || e.key === "ArrowDown"
          ? -1
          : 0;
    if (!d) return;
    e.preventDefault();
    const current = parseQty(cart.find((c) => c.variantId === variantId)?.draft ?? "") || 0;
    step(variantId, d);
    if (current + d <= 0) searchRef.current?.focus();
  };
  const checkOf = new Map(checks.map((c) => [c.variantId, c]));
  const cartRows = useListPresence(cart, (c) => c.variantId, { enabled: hydrated });

  const badName = bad ? medicineName(byId.get(bad.variantId)!.variant, locale) : "";
  const unitWord = (r: StockRow, n: number) => unitLabel(r.variant.unit, n, locale);

  return (
    <div
      data-testid="screen-pharmacy-pos"
      className="flex min-h-0 flex-1 flex-col max-sm:[&_a]:min-h-[44px] max-sm:[&_button]:min-h-[44px] max-sm:[&_button]:min-w-[44px]"
    >
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* ------------------------------------------------ catalogue */}
        <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-12) p-(--ml-space-16) sm:px-(--ml-space-20)">
          <h2 className="sr-only">{t("ph.pos.searchLabel")}</h2>
          <div className="flex gap-(--ml-space-12)">
            <form
              role="search"
              className="has-[input:focus-visible]:shadow-ml-focus flex h-[44px] min-w-0 flex-1 items-center gap-(--ml-space-12) rounded-(--ml-radius-md) border-2 border-(--ml-border-focus) bg-(--ml-bg-base) px-(--ml-space-12)"
              onSubmit={(e) => {
                e.preventDefault();
                submitSearch();
              }}
            >
              <Icon name="barcode" size={18} className="text-(--ml-icon-primary)" />
              <input
                ref={searchRef}
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setHi(0);
                  setScanError(null);
                }}
                onKeyDown={(e) => {
                  if ((e.key !== "ArrowDown" && e.key !== "ArrowUp") || picks.length === 0) return;
                  e.preventDefault();
                  const cur = Math.min(hi, picks.length - 1);
                  const next = (cur + (e.key === "ArrowDown" ? 1 : -1) + picks.length) % picks.length;
                  setHi(next);
                  setNotice(medicineName(picks[next].variant, locale));
                  document
                    .querySelector(`[data-testid="pos-row-${picks[next].variant.id}"]`)
                    ?.scrollIntoView({ block: "nearest" });
                }}
                aria-label={t("ph.pos.searchLabel")}
                aria-invalid={scanError ? true : undefined}
                aria-describedby={scanError ? "pos-scan-error" : picks.length ? "pos-picks-hint" : undefined}
                placeholder={t("ph.pos.searchPlaceholder")}
                className="t-s-table min-w-0 flex-1 bg-transparent text-(--ml-text-primary) outline-none placeholder:text-(--ml-text-secondary) focus-visible:shadow-none!"
                data-testid="pos-search"
              />
              <span className="contents max-sm:hidden">
                <Kbd>/</Kbd>
              </span>
              <Kbd>F2</Kbd>
            </form>
            <Button
              variant="secondary"
              size="compact"
              icon="barcode"
              className="h-[34px] self-center max-xl:hidden"
              onClick={demoScan}
            >
              {t("ph.pos.demoScan")}
            </Button>
            <IconButton
              icon="barcode"
              label={t("ph.pos.demoScan")}
              variant="outline"
              size="compact"
              className="self-center xl:hidden"
              onClick={demoScan}
            />
          </div>
          <p role="status" aria-live="polite" className="sr-only">
            {notice}
          </p>
          {scanError ? (
            <p
              id="pos-scan-error"
              role="alert"
              data-testid="pos-scan-error"
              className="t-s-label m-0 flex items-start gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-status-critical-bg) px-(--ml-space-12) py-[8px] text-(--ml-status-critical-fg)"
            >
              <Icon name="alert" size={16} className="mt-[1px] shrink-0" />
              {scanError}
            </p>
          ) : (
            picks.length > 0 && (
              <p id="pos-picks-hint" className="t-s-caption m-0 text-(--ml-text-secondary) max-sm:sr-only">
                {t("ph.pos.resultsHint", { count: picks.length })}
              </p>
            )
          )}
          <Tabs
            items={(["all", "fast", "rx", "low"] as Tab[]).map((v) => ({
              value: v,
              label: t(`ph.pos.tab.${v}`),
              count: hydrated ? rows.filter(filters[v]).length : undefined,
            }))}
            value={tab}
            onChange={setTab}
            idBase="pos"
            aria-label={t("ph.pos.tabsLabel")}
            className="border-b border-(--ml-border-staff)"
          />
          <div
            role="tabpanel"
            id={`pos-panel-${tab}`}
            aria-labelledby={`pos-tab-${tab}`}
            className="relative overflow-x-auto rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base)"
          >
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{t(`ph.pos.tab.${tab}`)}</caption>
              <thead>
                <tr className="t-s-table-header h-[36px] bg-(--ml-bg-staff) text-(--ml-text-secondary) uppercase">
                  <th scope="col" className="px-(--ml-space-12) font-[inherit]">
                    {t("ph.pos.col.medicine")}
                  </th>
                  <th scope="col" className="w-[84px] px-(--ml-space-12) font-[inherit] max-xl:hidden">
                    {t("ph.pos.col.unit")}
                  </th>
                  <th scope="col" className="w-[120px] px-(--ml-space-12) font-[inherit] max-xl:hidden">
                    {t("ph.pos.col.batch")}
                  </th>
                  <th scope="col" className="px-(--ml-space-12) text-right font-[inherit] xl:w-[133px]">
                    {t("ph.pos.col.available")}
                  </th>
                  <th scope="col" className="w-[84px] px-(--ml-space-12) text-right font-[inherit]">
                    {t("ph.pos.col.price")}
                  </th>
                  <th scope="col" className="px-(--ml-space-12) font-[inherit]">
                    <span className="sr-only">{t("ph.pos.col.action")}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {hydrated &&
                  visible.map((r) => {
                    const name = medicineName(r.variant, locale);
                    const hit = matches(r);
                    const isPicked = picked?.variant.id === r.variant.id;
                    const dim = r.out;
                    return (
                      <tr
                        key={r.variant.id}
                        data-testid={`pos-row-${r.variant.id}`}
                        data-picked={isPicked || undefined}
                        aria-current={isPicked || undefined}
                        className={cx(
                          "h-[53px] border-t border-(--ml-border-staff)",
                          hit && "bg-(--ml-bg-brand-faint)",
                          isPicked && "shadow-[inset_3px_0_0_var(--ml-border-focus)]",
                        )}
                      >
                        <th scope="row" className="px-(--ml-space-12) py-[6px] text-left font-[inherit]">
                          <span className="flex flex-wrap items-center gap-x-(--ml-space-8) gap-y-[2px]">
                            <span
                              className={cx(
                                "t-s-table whitespace-nowrap",
                                dim ? "text-(--ml-text-disabled)" : "text-(--ml-text-primary)",
                              )}
                            >
                              {name}
                            </span>
                            {r.variant.rx && (
                              <Pill tone="warning" className={dim ? "opacity-50" : undefined}>
                                {t("ph.rx")}
                              </Pill>
                            )}
                            {r.variant.coldChain && <Pill tone="info">{t("ph.coldChain")}</Pill>}
                          </span>
                          <span className="t-s-caption block text-(--ml-text-secondary)">
                            {r.variant.descriptor
                              ? descriptorLabel(r.variant.descriptor, locale)
                              : formLabel(r.variant.form, locale)}
                          </span>
                        </th>
                        <td
                          className={cx(
                            "t-s-table px-(--ml-space-12) max-xl:hidden",
                            dim ? "text-(--ml-text-disabled)" : "text-(--ml-text-secondary)",
                          )}
                        >
                          {unitWord(r, 1)}
                        </td>
                        <td
                          className={cx(
                            "t-s-table px-(--ml-space-12) whitespace-nowrap max-xl:hidden",
                            dim ? "text-(--ml-text-disabled)" : "text-(--ml-text-primary)",
                          )}
                        >
                          {r.batch && r.level.sellableOnHand > 0
                            ? `${r.batch.batchNo} · ${expiryLabel(r.batch.expiry)}`
                            : "—"}
                          {r.expiresInDays !== null && (
                            <span className="t-s-caption flex items-center gap-[4px] text-(--ml-status-warning-fg)">
                              <Icon name="expiry" size={12} />
                              {t("ph.pos.expiresIn", { days: r.expiresInDays })}
                            </span>
                          )}
                        </td>
                        <td
                          className="px-(--ml-space-12) text-right whitespace-nowrap"
                          data-testid={`pos-available-${r.variant.id}`}
                        >
                          <span
                            className={cx(
                              "t-s-numeric block",
                              r.out
                                ? "text-(--ml-text-disabled)"
                                : r.low
                                  ? "text-(--ml-status-warning-fg)"
                                  : "text-(--ml-text-primary)",
                            )}
                          >
                            {num(r.level.available)}
                          </span>
                          {r.level.reserved > 0 && !r.out && (
                            <span className="t-s-caption block text-(--ml-text-secondary)">
                              {t("ph.pos.reservedOnline", { count: r.level.reserved })}
                            </span>
                          )}
                          {r.out ? (
                            <span className="t-s-caption block text-(--ml-text-disabled)">
                              {t("ph.pos.outOfStock")}
                            </span>
                          ) : (
                            r.low && (
                              <span className="t-s-caption block text-(--ml-status-warning-fg)">
                                {t("ph.pos.lowStock")}
                              </span>
                            )
                          )}
                        </td>
                        <td
                          className={cx(
                            "t-s-numeric px-(--ml-space-12) text-right",
                            dim ? "text-(--ml-text-disabled)" : "text-(--ml-text-primary)",
                          )}
                        >
                          {money(r.level.price ?? 0)}
                        </td>
                        <td className="w-[1%] px-(--ml-space-4) pr-[4px]">
                          <Button
                            variant="secondary"
                            size="compact"
                            icon="plus"
                            disabled={r.out}
                            aria-label={t("ph.pos.addNamed", { name })}
                            onClick={() => add(r.variant.id)}
                            className="h-[32px]"
                          >
                            {t("ph.pos.add")}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
          <p className="t-s-caption m-0 flex items-start gap-(--ml-space-8) text-(--ml-text-secondary)">
            <Icon name="info" size={14} className="mt-[1px] shrink-0" />
            {t("ph.pos.footnote")}
          </p>
        </div>

        {/* ------------------------------------------------ cart */}
        <aside
          aria-labelledby="pos-cart-title"
          className="flex w-full shrink-0 flex-col gap-(--ml-space-16) border-t border-(--ml-border-staff) bg-(--ml-bg-base) px-(--ml-space-20) pt-(--ml-space-16) pb-(--ml-space-20) lg:w-[360px] lg:border-t-0 lg:border-l xl:w-[440px]"
        >
          <div className="flex items-start gap-(--ml-space-12)">
            <div className="min-w-0 flex-1">
              <h2 id="pos-cart-title" className="t-s-section m-0 text-(--ml-text-primary)">
                {t("ph.pos.current")}
              </h2>
              <p className="t-s-caption m-0 text-(--ml-text-secondary)">
                {hydrated ? t("ph.pos.counter", { id: invoiceId }) : " "}
              </p>
            </div>
            <Button
              variant="quiet"
              size="compact"
              icon="trash"
              disabled={!cart.length}
              onClick={() => setConfirmClear(true)}
            >
              {t("ph.pos.clear")}
            </Button>
          </div>

          {cart.length === 0 ? (
            <div className="flex flex-col items-center gap-(--ml-space-8) rounded-(--ml-radius-md) border border-dashed border-(--ml-border-default) px-(--ml-space-24) py-[44px] text-center">
              <Icon name="cart" size={28} className="text-(--ml-icon-primary)" />
              <p className="t-s-section m-0 text-(--ml-text-primary)">{t("ph.pos.emptyTitle")}</p>
              <p className="t-s-caption m-0 text-(--ml-text-secondary)">{t("ph.pos.emptyBody")}</p>
              {held && (
                <Button
                  variant="secondary"
                  size="compact"
                  icon="clock"
                  className="mt-(--ml-space-8)"
                  onClick={() => {
                    setCart(held);
                    setHeld(null);
                  }}
                >
                  {t("ph.pos.resume")}
                </Button>
              )}
            </div>
          ) : (
            <ul className="m-0 list-none p-0" data-testid="pos-cart">
              {cartRows.map(({ key, item: c, props }) => {
                const r = byId.get(c.variantId)!;
                const check = checkOf.get(c.variantId) ?? { ok: true as const, available: 0 };
                const qty = parseQty(c.draft);
                const name = medicineName(r.variant, locale);
                const errId = `pos-err-${c.variantId}`;
                const invalid = !check.ok;
                return (
                  <li
                    key={key}
                    {...props}
                    data-testid={`pos-line-${c.variantId}`}
                    onKeyDown={lineKeys(c.variantId)}
                    className="flex items-start gap-(--ml-space-12) border-b border-(--ml-border-staff) py-[10px]"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="t-s-table m-0 text-(--ml-text-primary)">{name}</p>
                      {invalid ? (
                        <p id={errId} className="t-s-caption m-0 text-(--ml-status-critical-fg)">
                          {check.problem === "invalid_quantity"
                            ? t("ph.pos.invalidQty")
                            : t("ph.pos.onlyAvailable", { count: check.available })}
                        </p>
                      ) : (
                        <p className="t-s-caption m-0 text-(--ml-text-secondary)">
                          {t("ph.pos.lineMeta", {
                            batch: r.batch?.batchNo ?? "—",
                            price: money(r.level.price ?? 0),
                            unit: unitWord(r, 1),
                          })}
                        </p>
                      )}
                    </div>
                    <div
                      className={cx(
                        "has-[input:focus-visible]:shadow-ml-focus flex h-[32px] shrink-0 items-stretch overflow-hidden rounded-(--ml-radius-sm) border max-sm:h-[44px]",
                        invalid
                          ? "border-2 border-(--ml-status-critical-fg)"
                          : "border-(--ml-border-default)",
                      )}
                    >
                      <button
                        type="button"
                        aria-label={`${t("ph.pos.decrease")} — ${name}`}
                        onClick={() => step(c.variantId, -1)}
                        className="flex w-[30px] items-center justify-center text-(--ml-icon-primary) hover:bg-(--ml-bg-staff)"
                      >
                        <Icon name="minus" size={14} />
                      </button>
                      <input
                        inputMode="numeric"
                        value={c.draft}
                        onChange={(e) => setDraft(c.variantId, e.target.value)}
                        aria-label={t("ph.pos.qtyLabel", { name })}
                        aria-invalid={invalid || undefined}
                        aria-describedby={invalid ? errId : undefined}
                        data-testid={`pos-qty-${c.variantId}`}
                        className={cx(
                          "t-s-numeric w-[50px] border-x border-(--ml-border-default) text-center outline-none focus-visible:shadow-none!",
                          invalid ? "text-(--ml-status-critical-fg)" : "text-(--ml-text-primary)",
                        )}
                      />
                      <button
                        type="button"
                        aria-label={`${t("ph.pos.increase")} — ${name}`}
                        onClick={() => step(c.variantId, 1)}
                        className="flex w-[30px] items-center justify-center text-(--ml-icon-primary) hover:bg-(--ml-bg-staff)"
                      >
                        <Icon name="plus" size={14} />
                      </button>
                    </div>
                    <div className="w-[60px] shrink-0 text-right">
                      <p className="t-s-numeric m-0 text-(--ml-text-primary)">
                        <AnimatedNumber
                          value={(r.level.price ?? 0) * (Number.isFinite(qty) ? qty : 0)}
                          format={money}
                          enabled={hydrated}
                        />
                      </p>
                      <p className="t-s-caption m-0 text-(--ml-text-secondary)">
                        {unitWord(r, Number.isFinite(qty) ? qty : 2)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          <dl className="m-0 mt-(--ml-space-12) flex flex-col gap-[6px] border-t border-(--ml-border-staff) pt-(--ml-space-12)">
            <div className="flex items-center justify-between">
              <dt className="t-s-table text-(--ml-text-secondary)">{t("ph.pos.subtotal")}</dt>
              <dd className="t-s-numeric m-0 text-(--ml-text-primary)">
                <AnimatedNumber value={totals.subtotal} format={money} enabled={hydrated} />
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="t-s-table flex items-center gap-(--ml-space-8) text-(--ml-text-secondary)">
                {t("ph.pos.discount")}
                <select
                  aria-label={t("ph.pos.discountLabel")}
                  value={discount}
                  onChange={(e) => setDiscount(Number(e.target.value))}
                  className="t-s-caption h-[20px] cursor-pointer appearance-none rounded-(--ml-radius-xs) border border-(--ml-border-default) bg-(--ml-bg-base) px-[6px] text-(--ml-text-secondary)"
                >
                  {DISCOUNTS.map((d) => (
                    <option key={d} value={d}>
                      {num(d)}%
                    </option>
                  ))}
                </select>
              </dt>
              <dd className="t-s-numeric m-0 text-(--ml-text-primary)">
                −{money(totals.discount).replace("−", "")}
              </dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="t-s-section text-(--ml-text-primary)">{t("ph.pos.total")}</dt>
              <dd className="t-s-numeric-large m-0 text-(--ml-text-primary)" data-testid="pos-total">
                <AnimatedNumber value={totals.total} format={money} enabled={hydrated} />
              </dd>
            </div>
          </dl>

          <div className="flex flex-col gap-(--ml-space-8)">
            <p className="t-s-label m-0 text-(--ml-text-secondary)">{t("ph.pos.payment")}</p>
            <SegmentedControl
              aria-label={t("ph.pos.payment")}
              size="compact"
              value={payment}
              onChange={setPayment}
              options={[
                { value: "cash", label: t("ph.pos.cash"), icon: "cash" },
                { value: "wallet", label: t("ph.pos.wallet"), icon: "payment" },
              ]}
              className="flex w-full [&>*]:flex-1"
            />
            {payment === "cash" && cart.length > 0 && !bad && (
              <div className="grid grid-cols-2 gap-(--ml-space-8)">
                <label className="has-[input:focus-visible]:shadow-ml-focus flex flex-col rounded-(--ml-radius-sm) border border-(--ml-border-default) px-(--ml-space-12) py-[8px]">
                  <span className="t-s-caption text-(--ml-text-secondary)">{t("ph.pos.cashReceived")}</span>
                  <span className="t-s-numeric flex items-center text-(--ml-text-primary)">
                    ৳
                    <input
                      inputMode="decimal"
                      value={cashDraft ?? String(autoCash / 100)}
                      onChange={(e) => setCashDraft(e.target.value.replace(/[^\d.]/g, ""))}
                      aria-invalid={cashShort || undefined}
                      className="t-s-numeric w-full min-w-0 bg-transparent outline-none focus-visible:shadow-none!"
                      data-testid="pos-cash"
                    />
                  </span>
                </label>
                <div className="flex flex-col rounded-(--ml-radius-sm) bg-(--ml-bg-staff) px-(--ml-space-12) py-[8px]">
                  <span className="t-s-caption text-(--ml-text-secondary)">{t("ph.pos.change")}</span>
                  <span className="t-s-numeric text-(--ml-text-primary)">
                    {money(Math.max(0, cashPaisa - totals.total))}
                  </span>
                </div>
              </div>
            )}
          </div>

          {hasRx && (
            <Checkbox
              label={t("ph.pos.rxCheck")}
              checked={rxChecked}
              onChange={(e) => setRxChecked(e.target.checked)}
              className="t-s-label py-[4px]"
            />
          )}

          {(bad || error || cashShort || (hasRx && !rxChecked)) && cart.length > 0 && (
            <div
              role="alert"
              className={cx(
                "t-s-label flex items-start gap-(--ml-space-8) rounded-(--ml-radius-sm) px-(--ml-space-12) py-[10px]",
                bad || error
                  ? "bg-(--ml-status-critical-bg) text-(--ml-status-critical-fg)"
                  : "bg-(--ml-status-warning-bg) text-(--ml-status-warning-fg)",
              )}
            >
              <Icon name="alert" size={16} className="mt-[1px] shrink-0" />
              <span>
                {bad
                  ? bad.problem === "invalid_quantity"
                    ? t("ph.pos.cantInvalid", { name: badName })
                    : t("ph.pos.cantExceed", { name: badName.split(" ")[0], count: bad.available })
                  : error
                    ? error
                    : cashShort
                      ? t("ph.pos.cashShort")
                      : t("ph.pos.rxRequired")}
              </span>
            </div>
          )}

          <div className="flex gap-(--ml-space-8)">
            <Button
              variant="secondary"
              size="compact"
              icon="clock"
              disabled={!cart.length}
              onClick={() => {
                setHeld(cart);
                resetSale();
                setNotice(t("ph.pos.held"));
              }}
            >
              {t("ph.pos.hold")}
            </Button>
            <Button
              variant="primary"
              size="compact"
              icon="check"
              disabled={!canComplete && !busy}
              loading={busy}
              onClick={() => void complete()}
              className="flex-1"
              data-testid="pos-complete"
            >
              {t("ph.pos.complete")}
            </Button>
          </div>
        </aside>
      </div>

      <footer className="t-s-caption flex flex-wrap items-center gap-x-(--ml-space-16) gap-y-(--ml-space-4) border-t border-(--ml-border-staff) bg-(--ml-bg-base) px-(--ml-space-20) py-[4px] text-(--ml-text-secondary) max-lg:hidden">
        <span>{t("ph.pos.keyboard")}</span>
        <span className="flex items-center gap-[6px]">
          <Kbd>/</Kbd>
          <Kbd>F2</Kbd> {t("ph.pos.kSearch")}
        </span>
        <span className="flex items-center gap-[6px] max-xl:hidden">
          <Kbd>↑ / ↓</Kbd> {t("ph.pos.kPick")}
        </span>
        <span className="flex items-center gap-[6px] max-xl:hidden">
          <Kbd>Enter</Kbd> {t("ph.pos.kAdd")}
        </span>
        <span className="flex items-center gap-[6px]">
          <Kbd>+ / −</Kbd> {t("ph.pos.kQty")}
        </span>
        <span className="flex items-center gap-[6px]">
          <Kbd>F9</Kbd>
          <Kbd>Ctrl+Enter</Kbd> {t("ph.pos.kComplete")}
        </span>
        <span className="flex items-center gap-[6px]">
          <Kbd>Esc</Kbd> {t("ph.pos.kClear")}
        </span>
        <DemoTag className="ml-auto" />
      </footer>

      <ConfirmDialog
        open={confirmClear}
        onClose={() => setConfirmClear(false)}
        tone="warning"
        title={t("ph.pos.clearTitle")}
        confirmLabel={t("ph.pos.clearConfirm")}
        cancelLabel={t("ph.cancel")}
        confirmIcon="trash"
        onConfirm={() => {
          setConfirmClear(false);
          resetSale();
        }}
      >
        {t("ph.pos.clearBody")}
      </ConfirmDialog>

      {receipt && (
        <ReceiptDialog
          receipt={receipt}
          pharmacyName={pharmacy.name}
          area={pharmacy.shortAddress ?? pharmacy.area}
          onNewSale={newSale}
        />
      )}
    </div>
  );
}

function ReceiptDialog({
  receipt,
  pharmacyName,
  area,
  onNewSale,
}: {
  receipt: Receipt;
  pharmacyName: string;
  area: string;
  onNewSale: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const money = useMoney();
  const num = useNum();
  const state = useDemoState();
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  useModal(true, onNewSale, ref);
  const { sale, before } = receipt;
  const when = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
  })
    .format(sale.at)
    .replace(" at ", ", ")
    .replace(/ (AM|PM)$/, (m) => m.toLowerCase());
  const variant = (vid: string) => state.variants.find((v) => v.id === vid)!;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-(--ml-space-16)"
      id="pos-receipt-root"
    >
      <style>{`@media print { body > *:not(#pos-receipt-root) { display: none !important; } #pos-receipt-root { position: static !important; } #pos-receipt-root [data-print-hide] { display: none !important; } #pos-receipt-root .shadow-ml-2 { box-shadow: none !important; } }`}</style>
      <div
        className="absolute inset-0 bg-(--ml-bg-inverse)/40"
        aria-hidden
        data-print-hide
        data-motion="scrim"
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        tabIndex={-1}
        data-testid="pos-receipt"
        data-motion="dialog"
        className="shadow-ml-2 relative flex max-h-full w-[420px] max-w-full flex-col gap-(--ml-space-16) overflow-y-auto rounded-(--ml-radius-lg) bg-(--ml-bg-base) p-(--ml-space-24) outline-none"
      >
        <div className="flex items-start gap-(--ml-space-12)" data-print-hide>
          <span className="flex size-[36px] shrink-0 items-center justify-center rounded-(--ml-radius-sm) bg-(--ml-status-success-bg) text-(--ml-status-success-fg)">
            <Icon name="check" size={20} />
          </span>
          <div>
            <h2 id={`${id}-t`} className="t-s-section m-0 text-(--ml-text-primary)">
              {t(sale.payment === "cash" ? "ph.rcpt.titleCash" : "ph.rcpt.titleWallet", {
                total: money(sale.total),
              })}
            </h2>
            <p className="t-s-caption m-0 text-(--ml-text-secondary)">{t("ph.rcpt.sub")}</p>
          </div>
        </div>
        <section className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-dashed border-(--ml-border-default) bg-(--ml-bg-staff) p-(--ml-space-16)">
          <div className="flex flex-col items-center gap-[2px] text-center">
            <Brand variant="lockup" height={22} />
            <p className="t-s-caption m-0 mt-(--ml-space-4) text-(--ml-text-secondary)">
              {t("ph.rcpt.header", { pharmacy: pharmacyName, area })}
            </p>
            <p className="t-s-caption m-0 text-(--ml-text-secondary)" data-testid="receipt-id">
              {t("ph.rcpt.meta", { id: sale.id, date: when })}
            </p>
          </div>
          <table className="w-full border-collapse border-t border-(--ml-border-staff)">
            <tbody>
              {sale.lines.map((l) => (
                <tr key={l.variantId}>
                  <th
                    scope="row"
                    className="t-s-table pt-[6px] pb-[2px] text-left font-[inherit] text-(--ml-text-primary)"
                  >
                    {medicineName(variant(l.variantId), locale)}
                  </th>
                  <td className="t-s-numeric pt-[6px] pb-[2px] text-right whitespace-nowrap text-(--ml-text-secondary)">
                    {num(l.qty)} × {money(l.unitPrice)}
                  </td>
                  <td className="t-s-numeric w-[72px] pt-[6px] pb-[2px] text-right text-(--ml-text-primary)">
                    {money(l.unitPrice * l.qty)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {sale.discountPct > 0 && (
            <p className="t-s-caption m-0 flex justify-between text-(--ml-text-secondary)">
              <span>{t("ph.rcpt.discount", { pct: sale.discountPct })}</span>
              <span>−{money(sale.subtotal - sale.total)}</span>
            </p>
          )}
          <p className="m-0 flex items-center justify-between border-t border-(--ml-border-staff) pt-(--ml-space-8)">
            <span className="t-s-section text-(--ml-text-primary)">{t("ph.pos.total")}</span>
            <span className="t-s-numeric-large text-(--ml-text-primary)">{money(sale.total)}</span>
          </p>
          <p className="t-s-caption m-0 text-(--ml-text-secondary)">
            {sale.payment === "cash"
              ? t("ph.rcpt.footCash", {
                  cash: money(sale.cashReceived ?? 0),
                  change: money(sale.change ?? 0),
                })
              : t("ph.rcpt.footWallet")}
          </p>
        </section>
        <section
          data-print-hide
          className="rounded-(--ml-radius-sm) bg-(--ml-status-success-bg) p-(--ml-space-12) text-(--ml-text-primary)"
        >
          <h3 className="t-s-label m-0">{t("ph.rcpt.stockTitle")}</h3>
          {sale.lines.map((l) => {
            const b = before[l.variantId];
            const after = stockLevel(state, sale.pharmacyId, l.variantId, sale.at);
            return (
              <p
                key={l.variantId}
                className="t-s-caption m-0 mt-[2px]"
                data-testid={`receipt-stock-${l.variantId}`}
              >
                {t("ph.rcpt.stockLine", {
                  name: medicineName(variant(l.variantId), locale),
                  from: b?.onHand ?? after.sellableOnHand + l.qty,
                  to: after.sellableOnHand,
                  reserved: after.reserved,
                  aFrom: b?.available ?? after.available + l.qty,
                  aTo: after.available,
                })}
              </p>
            );
          })}
        </section>
        <div className="flex flex-wrap gap-(--ml-space-8)" data-print-hide>
          <Button variant="secondary" size="compact" icon="print" onClick={() => window.print()}>
            {t("ph.rcpt.print")}
          </Button>
          <ButtonLink href="/pharmacy/inventory/" variant="secondary" size="compact" icon="inventory">
            {t("ph.rcpt.inventory")}
          </ButtonLink>
          <Button variant="primary" size="compact" icon="plus" onClick={onNewSale} className="flex-1">
            {t("ph.rcpt.newSale")}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
