"use client";

import Link from "next/link";
import { useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/icons/Icon";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { ChartLegendItem, Kpi } from "@/components/ui/DataDisplay";
import { AnimatedNumber } from "@/components/ui/motion";
import { DemoTag } from "@/components/ui/DemoTag";
import { IconButton } from "@/components/ui/IconButton";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Toast, ToastRegion } from "@/components/ui/Toast";
import { useModal } from "@/components/ui/useModal";
import {
  ANALYTICS_TOP,
  LOW_STOCK_WEEKS,
  analyticsSummary,
  seededDailySales,
  simulatedForecast,
  stockRows,
} from "@/domain/medicine/pharmacy-insights";
import { stockLevel } from "@/domain/medicine/stock";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { medicineName, unitLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { MY_PHARMACY_ID } from "@/mock/seed";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useNow } from "@/store/DemoProvider";
import { useApi } from "@/store/use-api";
import { BarChart, LineChart } from "./charts";
import { ChartTable, kTaka, Panel, PanelTitle, Pill, useMoney, useNum } from "./parts";

type Period = 7 | 30 | 90;
const PERIOD_KEY: Record<Period, MessageKey> = { 7: "ph.an.last7", 30: "ph.an.last30", 90: "ph.an.last90" };
const DAY = 86_400_000;

const FORECAST: Array<{ variantId: string; from: number; to: number }> = [
  { variantId: "paracetamol-500", from: 610, to: 720 },
  { variantId: "ors-sachet", from: 160, to: 210 },
  { variantId: "metformin-500", from: 140, to: 170 },
];

export function AnalyticsScreen() {
  const t = useT();
  const locale = useLocale();
  const money = useMoney();
  const num = useNum();
  const api = useApi();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow();
  const [period, setPeriod] = useState<Period>(30);
  const [modal, setModal] = useState(false);
  const [toast, setToast] = useState<"pro" | "free" | null>(null);
  const [exported, setExported] = useState("");
  const pro = hydrated && state.account.plan === "pro";
  const fmtDate = (at: number, opts: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", opts).format(at);

  const s = useMemo(() => analyticsSummary(state, MY_PHARMACY_ID, now, period), [state, now, period]);
  const rows = useMemo(() => stockRows(state, MY_PHARMACY_ID, now), [state, now]);
  const lowNow = rows.filter((r) => r.low || r.out).length;
  const actual = s.daily;
  const previous = seededDailySales(now, period, period);
  const forecast = simulatedForecast(now);
  const n = actual.length + forecast.length;
  const step = period === 7 ? 3 : period === 30 ? 7 : 21;
  const xLabels: Array<[number, string]> = [];
  for (let i = 0; i < n; i += step) {
    const at = now - (actual.length - 1 - i) * DAY;
    xLabels.push([
      i,
      i === actual.length - 1 ? t("ph.trend.today") : fmtDate(at, { day: "numeric", month: "short" }),
    ]);
  }
  if (!xLabels.some(([i]) => i === actual.length - 1)) xLabels.push([actual.length - 1, t("ph.trend.today")]);
  const cleanLabels = xLabels.filter(
    ([i], k) => i === actual.length - 1 || Math.abs(i - (actual.length - 1)) >= step / 2 || k === 0,
  );
  const lowWeeks = [...LOW_STOCK_WEEKS, lowNow];

  const changePlan = async (plan: "pro" | "free") => {
    const res = await api.changePlan(plan);
    if (res.ok) setToast(plan);
    return res.ok;
  };

  const exportCsv = () => {
    const header = "date,sales_bdt\n";
    const body = actual
      .map(
        (v, i) =>
          `${new Date(now - (actual.length - 1 - i) * DAY).toISOString().slice(0, 10)},${(v / 100).toFixed(2)}`,
      )
      .join("\n");
    const file = `riverside-sales-${period}d-demo.csv`;
    const url = URL.createObjectURL(new Blob([header + body], { type: "text/csv" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = file;
    a.click();
    URL.revokeObjectURL(url);
    setExported(t("ph.an.exported", { file }));
  };

  const selectCls =
    "t-s-table h-[36px] appearance-none rounded-(--ml-radius-sm) border border-(--ml-border-strong) bg-(--ml-bg-base) pr-[32px] pl-[36px] text-(--ml-text-primary)";

  return (
    <div
      data-testid="screen-pharmacy-analytics"
      className="flex flex-col gap-(--ml-space-16) p-(--ml-space-16) sm:px-(--ml-space-24) sm:py-(--ml-space-20) max-sm:[&_a]:min-h-[44px] max-sm:[&_button]:min-h-[44px] max-sm:[&_button]:min-w-[44px] max-sm:[&_select]:min-h-[44px]"
    >
      <h2 className="sr-only">{t("staff.analytics")}</h2>
      <div className="flex flex-wrap items-center gap-(--ml-space-12)">
        <FilterSelect icon="calendar" label={t("ph.an.period")}>
          <select
            aria-label={t("ph.an.period")}
            value={period}
            onChange={(e) => setPeriod(Number(e.target.value) as Period)}
            className={selectCls}
            data-testid="period-select"
          >
            {([7, 30, 90] as Period[]).map((p) => (
              <option key={p} value={p}>
                {t("ph.an.periodOption", {
                  label: t(PERIOD_KEY[p]),
                  range: `${fmtDate(now - (p - 1) * DAY, { day: "numeric", month: "short" })} – ${fmtDate(now, { day: "numeric", month: "short", year: "numeric" })}`,
                })}
              </option>
            ))}
          </select>
        </FilterSelect>
        <FilterSelect icon="store" label={t("ph.an.branch")}>
          <select aria-label={t("ph.an.branch")} className={selectCls}>
            <option>{t("ph.an.branchName")}</option>
          </select>
        </FilterSelect>
        <FilterSelect icon="refresh" label={t("ph.an.compare")}>
          <select aria-label={t("ph.an.compare")} className={selectCls}>
            <option>{t("ph.an.compareOption", { days: period })}</option>
          </select>
        </FilterSelect>
        <span className="flex-1" />
        <DemoTag label={t("ph.seeded").toUpperCase()} />
        <Button variant="secondary" size="compact" icon="export" onClick={exportCsv} className="h-[36px]">
          {t("ph.an.export")}
        </Button>
        <p role="status" className="sr-only">
          {exported}
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-(--ml-space-12) sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <Kpi
          label={t("ph.an.kpiSales", { days: period })}
          value={
            <AnimatedNumber
              value={s.total}
              format={(v) => money(Math.round(v))}
              mode="count"
              enabled={hydrated}
            />
          }
          meta={t("ph.an.kpiSalesMeta", {
            pct: `${s.changePct >= 0 ? "+" : "−"}${num(Math.abs(s.changePct))}%`,
            days: period,
            prev: money(s.previous),
          })}
        />
        <Kpi
          label={t("ph.an.kpiOrders")}
          value={
            <AnimatedNumber
              value={s.orders}
              format={(v) => num(Math.round(v))}
              mode="count"
              enabled={hydrated}
            />
          }
          meta={t("ph.an.kpiOrdersMeta", { pos: num(s.posOrders), online: num(s.onlineOrders) })}
        />
        <Kpi
          label={t("ph.an.kpiBasket")}
          value={
            <AnimatedNumber
              value={s.basket}
              format={(v) => money(Math.round(v))}
              mode="count"
              enabled={hydrated}
            />
          }
          meta={t("ph.an.kpiBasketMeta")}
        />
        <Kpi label={t("ph.an.kpiTurnover")} value={`${num(4.2)}×`} meta={t("ph.an.kpiTurnoverMeta")} />
        <Kpi
          label={t("ph.an.kpiLow")}
          tone="warning"
          value={hydrated ? num(lowNow) : "–"}
          meta={t("ph.an.kpiLowMeta")}
        />
      </div>

      <div className="grid grid-cols-1 items-start gap-(--ml-space-16) xl:grid-cols-[minmax(0,1fr)_360px]">
        <Panel aria-labelledby="an-daily">
          <PanelTitle id="an-daily" title={t("ph.an.dailyTitle")} sub={t("ph.an.dailySub")} />
          <div className="mt-(--ml-space-16)">
            <LineChart
              actual={actual}
              previous={previous}
              forecast={forecast}
              max={800_000}
              ticks={[0, 200_000, 400_000, 600_000, 800_000]}
              formatTick={(x) => kTaka(x, locale)}
              xLabels={cleanLabels}
              forecastLabel={t("ph.an.forecastArea")}
              label={t("ph.an.dailySummary", { days: period, total: money(s.total) })}
              tooltip={{
                pointLabel: (i) =>
                  fmtDate(now - (actual.length - 1 - i) * DAY, { day: "numeric", month: "short" }),
                formatValue: money,
                hint: t("ph.an.chartHint"),
              }}
            />
            <ChartTable
              caption={t("ph.an.dailyTitle")}
              headers={[t("ph.chartData"), t("ph.an.legendLast", { days: period })]}
              rows={actual.map((v, i) => [
                fmtDate(now - (actual.length - 1 - i) * DAY, { day: "numeric", month: "short" }),
                money(v),
              ])}
            />
          </div>
          <div className="mt-(--ml-space-12) flex flex-wrap gap-(--ml-space-16)">
            <ChartLegendItem kind="actual" label={t("ph.an.legendLast", { days: period })} />
            <ChartLegendItem kind="comparison" label={t("ph.an.legendPrev", { days: period })} />
            <ChartLegendItem kind="forecast" label={t("ph.an.legendForecast")} />
          </div>
        </Panel>

        <Panel dashed aria-labelledby="an-fc" className="gap-(--ml-space-12)">
          <PanelTitle
            id="an-fc"
            title={t("ph.an.fcTitle")}
            sub={t("ph.an.fcSub")}
            action={<Pill>{t("ph.simulated")}</Pill>}
          />
          {FORECAST.map((f) => {
            const v = state.variants.find((x) => x.id === f.variantId)!;
            const lv = stockLevel(state, MY_PHARMACY_ID, f.variantId, now);
            const row = rows.find((r) => r.variant.id === f.variantId);
            const reorder = !!row && (row.low || row.out);
            return (
              <div
                key={f.variantId}
                className="rounded-(--ml-radius-sm) border border-(--ml-border-staff) bg-(--ml-bg-base) p-(--ml-space-12)"
              >
                <div className="flex items-center gap-(--ml-space-8)">
                  <p className="t-s-table m-0 flex-1 text-(--ml-text-primary)">{medicineName(v, locale)}</p>
                  {hydrated && (
                    <Pill tone={reorder ? "warning" : "success"}>
                      {t(reorder ? "ph.an.fcReorder" : "ph.an.fcCovered")}
                    </Pill>
                  )}
                </div>
                <p className="t-s-caption m-0 mt-(--ml-space-4) flex justify-between gap-(--ml-space-8) text-(--ml-text-secondary)">
                  <span className="min-w-0 flex-1">
                    {t("ph.an.fcExpected", { from: f.from, to: f.to })} {unitLabel(v.unit, f.to, locale)}
                  </span>
                  <span className="whitespace-nowrap">
                    {hydrated &&
                      (lv.reserved > 0
                        ? t("ph.an.fcOnHandAvail", { onHand: lv.sellableOnHand, available: lv.available })
                        : t("ph.an.fcOnHand", { onHand: lv.sellableOnHand }))}
                  </span>
                </p>
              </div>
            );
          })}
          <ButtonLink
            href="/pharmacy/procurement/"
            variant="secondary"
            size="compact"
            icon="purchase-order"
            fullWidth
          >
            {t("ph.an.fcPlan")}
          </ButtonLink>
          <p className="t-s-caption m-0 text-(--ml-text-secondary)">
            {t(pro ? "ph.an.fcProNote" : "ph.an.fcFreeNote")}
          </p>
        </Panel>
      </div>

      <div className="grid grid-cols-1 items-start gap-(--ml-space-16) xl:grid-cols-[minmax(0,1fr)_360px]">
        <Panel aria-labelledby="an-top">
          <PanelTitle id="an-top" title={t("ph.an.topTitle")} sub={t("ph.an.topSub", { days: period })} />
          {/* Scrolls sideways on phones: focusable so keyboard users can scroll it (axe). */}
          <div
            role="region"
            aria-labelledby="an-top"
            tabIndex={0}
            className="relative mt-(--ml-space-12) overflow-x-auto rounded-(--ml-radius-sm) border border-(--ml-border-staff)"
          >
            <table className="w-full border-collapse text-left">
              <caption className="sr-only">{t("ph.an.topTitle")}</caption>
              <thead>
                <tr className="t-s-table-header h-[32px] bg-(--ml-bg-staff) whitespace-nowrap text-(--ml-text-secondary) uppercase">
                  <th scope="col" className="px-(--ml-space-12) font-[inherit]">
                    {t("ph.an.col.product")}
                  </th>
                  <th scope="col" className="w-[120px] px-(--ml-space-12) text-right font-[inherit]">
                    {t("ph.an.col.units")}
                  </th>
                  <th scope="col" className="w-[110px] px-(--ml-space-12) text-right font-[inherit]">
                    {t("ph.an.col.sales")}
                  </th>
                  <th scope="col" className="w-[96px] px-(--ml-space-12) text-right font-[inherit]">
                    {t("ph.an.col.turnover")}
                  </th>
                  <th scope="col" className="w-[90px] px-(--ml-space-12) text-right font-[inherit]">
                    {t("ph.an.col.onHand")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {ANALYTICS_TOP.map((p) => {
                  const v = state.variants.find((x) => x.id === p.variantId)!;
                  const lv = stockLevel(state, MY_PHARMACY_ID, p.variantId, now);
                  const row = rows.find((r) => r.variant.id === p.variantId);
                  const warn = !!row && (row.low || row.out);
                  const scale = period / 30;
                  const showUnit = v.unit !== "sachet";
                  return (
                    <tr key={p.variantId} className="h-[41px] border-t border-(--ml-border-staff)">
                      <th
                        scope="row"
                        className="t-s-table px-(--ml-space-12) text-left font-[inherit] text-(--ml-text-primary)"
                      >
                        {medicineName(v, locale)}
                        {showUnit && ` · ${unitLabel(v.unit, 1, locale)}`}
                      </th>
                      <td className="t-s-numeric px-(--ml-space-12) text-right">
                        {num(Math.round(p.units * scale))}
                      </td>
                      <td className="t-s-numeric px-(--ml-space-12) text-right">
                        {num(Math.round((p.sales * scale) / 100))}
                      </td>
                      <td className="t-s-numeric px-(--ml-space-12) text-right">{num(p.turnover)}×</td>
                      <td
                        className={cx(
                          "t-s-numeric px-(--ml-space-12) text-right",
                          warn && hydrated && "text-(--ml-status-warning-fg)",
                        )}
                      >
                        {hydrated && (
                          <span className="inline-flex items-center gap-[4px]">
                            {warn && <Icon name="alert" size={12} label={t("ph.kpi.low")} />}
                            {num(lv.sellableOnHand)}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel aria-labelledby="an-low">
          <PanelTitle id="an-low" title={t("ph.an.lowTitle")} sub={t("ph.an.lowSub")} />
          <div className="mt-(--ml-space-12)">
            <BarChart
              values={lowWeeks}
              labels={lowWeeks.map((_, i) => t("ph.an.week", { n: i + 1 }))}
              max={12}
              ticks={[0, 4, 8, 12]}
              formatTick={(x) => num(x)}
              showValues
              width={320}
              height={170}
              label={t("ph.an.lowSummary", { values: lowWeeks.map((x) => num(x)).join(", ") })}
            />
          </div>
          <Link
            href="/pharmacy/inventory/"
            className="t-s-label mt-(--ml-space-12) flex items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-status-warning-bg) px-(--ml-space-12) py-[8px] text-(--ml-text-primary) hover:underline"
          >
            <Icon name="inventory" size={16} className="text-(--ml-status-warning-fg)" />
            <span className="flex-1">{t("ph.an.lowNow", { count: hydrated ? lowNow : 0 })}</span>
            <Icon name="arrow-right" size={14} />
          </Link>
        </Panel>
      </div>

      <Panel
        aria-labelledby="an-plan"
        className="gap-(--ml-space-16) p-(--ml-space-20)"
        data-testid="plan-section"
      >
        <PanelTitle id="an-plan" title={t("ph.plan.title")} sub={t("ph.plan.sub")} />
        <div className="grid grid-cols-1 items-start gap-(--ml-space-16) lg:grid-cols-2">
          <PlanCard
            current={!pro}
            name={t("ph.plan.free")}
            price={money(0)}
            per={t("ph.plan.perMonth")}
            badge={pro ? t("ph.plan.always") : t("ph.plan.current")}
            features={(
              ["ph.plan.f1", "ph.plan.f2", "ph.plan.f3", "ph.plan.f4", "ph.plan.f5"] as MessageKey[]
            ).map((k) => t(k))}
            footer={
              <p className="t-s-caption m-0 flex items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-bg-staff) px-(--ml-space-12) py-[8px] text-(--ml-text-primary)">
                <Icon name="shield" size={14} className="text-(--ml-icon-brand)" />
                {t("ph.plan.alwaysFree")}
              </p>
            }
          />
          <PlanCard
            current={pro}
            name={t("ph.plan.pro")}
            price={money(39_900)}
            per={t("ph.plan.proPer")}
            badge={pro ? t("ph.plan.currentDemo") : t("ph.plan.optional")}
            features={(
              [
                "ph.plan.p1",
                "ph.plan.p2",
                "ph.plan.p3",
                "ph.plan.p4",
                "ph.plan.p5",
                "ph.plan.p6",
              ] as MessageKey[]
            ).map((k) => t(k))}
            footer={
              pro ? (
                <Button
                  variant="secondary"
                  size="compact"
                  icon="arrow-right"
                  fullWidth
                  onClick={() => void changePlan("free")}
                >
                  {t("ph.plan.returnFree")}
                </Button>
              ) : (
                <Button
                  variant="primary"
                  size="compact"
                  icon="arrow-right"
                  fullWidth
                  disabled={!hydrated}
                  onClick={() => setModal(true)}
                >
                  {t("ph.plan.selectPro")}
                </Button>
              )
            }
          />
        </div>
      </Panel>

      {modal && (
        <ProModal
          now={now}
          onClose={() => setModal(false)}
          onConfirm={async () => {
            const ok = await changePlan("pro");
            if (ok) setModal(false);
          }}
        />
      )}
      <ToastRegion className="lg:top-[72px] lg:bottom-auto">
        {toast && (
          <Toast
            actionLabel={toast === "pro" ? t("ph.plan.undo") : undefined}
            onAction={() => void changePlan("free").then(() => setToast("free"))}
          >
            {t(toast === "pro" ? "ph.plan.toastPro" : "ph.plan.toastFree")}
          </Toast>
        )}
      </ToastRegion>
    </div>
  );
}

function FilterSelect({
  icon,
  children,
}: {
  icon: "calendar" | "store" | "refresh";
  label: string;
  children: React.ReactNode;
}) {
  return (
    <span className="relative inline-flex">
      <Icon
        name={icon}
        size={16}
        className="pointer-events-none absolute top-[10px] left-[12px] text-(--ml-icon-secondary)"
      />
      {children}
      <Icon
        name="chevron-down"
        size={16}
        className="pointer-events-none absolute top-[10px] right-[10px] text-(--ml-icon-secondary)"
      />
    </span>
  );
}

function PlanCard({
  current,
  name,
  price,
  per,
  badge,
  features,
  footer,
}: {
  current: boolean;
  name: string;
  price: string;
  per: string;
  badge: string;
  features: string[];
  footer: React.ReactNode;
}) {
  return (
    <section
      aria-label={name}
      data-current={current || undefined}
      className={cx(
        "flex flex-col gap-(--ml-space-12) rounded-(--ml-radius-md) p-(--ml-space-20)",
        current ? "border-2 border-(--ml-border-brand)" : "border border-(--ml-border-staff)",
      )}
    >
      <div className="flex items-start gap-(--ml-space-8)">
        <div className="flex-1">
          <h3 className="t-s-section m-0 text-(--ml-text-primary)">{name}</h3>
          <p className="m-0 mt-(--ml-space-4)">
            <span className="t-s-numeric-large text-(--ml-text-primary)">{price}</span>{" "}
            <span className="t-s-caption text-(--ml-text-secondary)">{per}</span>
          </p>
        </div>
        <Pill tone={current ? "success" : "neutral"} className="t-s-label">
          {badge}
        </Pill>
      </div>
      <ul className="m-0 flex list-none flex-col gap-[12px] p-0">
        {features.map((f) => (
          <li key={f} className="t-s-table flex items-center gap-(--ml-space-8) text-(--ml-text-primary)">
            <Icon name="check" size={16} className="text-(--ml-icon-brand)" />
            {f}
          </li>
        ))}
      </ul>
      <div className="mt-auto">{footer}</div>
    </section>
  );
}

function ProModal({
  now,
  onClose,
  onConfirm,
}: {
  now: number;
  onClose: () => void;
  onConfirm: () => Promise<void>;
}) {
  const t = useT();
  const locale = useLocale();
  const money = useMoney();
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cycle, setCycle] = useState<"monthly" | "yearly">("monthly");
  useModal(true, onClose, ref);
  const rows: Array<[string, string]> = [
    [t("ph.plan.rowPlan"), t("ph.plan.rowPlanVal")],
    [t("ph.plan.rowBranches"), t("ph.plan.rowBranchesVal")],
    [
      t("ph.plan.rowStarts"),
      new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
        day: "numeric",
        month: "short",
        year: "numeric",
      }).format(now),
    ],
  ];
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-(--ml-space-16)">
      <div
        className="absolute inset-0 bg-(--ml-bg-inverse)/40"
        aria-hidden
        data-motion="scrim"
        onClick={onClose}
      />
      <div
        ref={ref}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-t`}
        aria-describedby={`${id}-d`}
        tabIndex={-1}
        data-testid="pro-modal"
        data-motion="dialog"
        className="shadow-ml-2 relative flex max-h-full w-[480px] max-w-full flex-col gap-(--ml-space-16) overflow-y-auto rounded-(--ml-radius-lg) bg-(--ml-bg-base) p-(--ml-space-24) outline-none"
      >
        <div className="flex items-start gap-(--ml-space-12)">
          <div className="flex-1">
            <h2 id={`${id}-t`} className="t-d-h3 m-0 text-(--ml-text-primary)">
              {t("ph.plan.modalTitle")}
            </h2>
            <p id={`${id}-d`} className="t-s-caption m-0 mt-(--ml-space-4) text-(--ml-text-secondary)">
              {t("ph.plan.modalSub")}
            </p>
          </div>
          <IconButton icon="close" label={t("ph.close")} variant="ghost" size="compact" onClick={onClose} />
        </div>
        <div className="rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-staff) p-(--ml-space-16)">
          <dl className="m-0 flex flex-col gap-(--ml-space-8)">
            {rows.map(([k, v]) => (
              <div key={k} className="flex justify-between gap-(--ml-space-12)">
                <dt className="t-s-table text-(--ml-text-secondary)">{k}</dt>
                <dd className="t-s-numeric m-0 text-right text-(--ml-text-primary)">{v}</dd>
              </div>
            ))}
            <div className="flex items-center justify-between border-t border-(--ml-border-staff) pt-(--ml-space-12)">
              <dt className="t-s-section text-(--ml-text-primary)">{t("ph.plan.due")}</dt>
              <dd className="t-s-numeric-large m-0">{money(39_900)}</dd>
            </div>
          </dl>
          <p className="t-s-caption m-0 mt-(--ml-space-8) text-(--ml-text-secondary)">
            {t("ph.plan.mockNote")}
          </p>
        </div>
        <div className="flex flex-col gap-(--ml-space-8)">
          <p className="t-s-label m-0 text-(--ml-text-secondary)">{t("ph.plan.billing")}</p>
          <SegmentedControl
            aria-label={t("ph.plan.billing")}
            size="compact"
            value={cycle}
            onChange={setCycle}
            options={[
              { value: "monthly", label: t("ph.plan.monthly"), icon: "calendar" },
              { value: "yearly", label: t("ph.plan.yearly"), icon: "calendar", disabled: true },
            ]}
            className="flex w-full [&>*]:flex-1"
          />
        </div>
        <p className="t-s-caption m-0 flex gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-bg-brand-faint) p-(--ml-space-12) text-(--ml-text-primary)">
          <Icon name="shield" size={14} className="mt-[1px] shrink-0 text-(--ml-icon-brand)" />
          {t("ph.plan.staysFree")}
        </p>
        <Checkbox
          label={t("ph.plan.ack")}
          checked={ack}
          onChange={(e) => setAck(e.target.checked)}
          className="py-[4px]"
        />
        <div className="flex justify-end gap-(--ml-space-8)">
          <Button variant="secondary" size="compact" onClick={onClose}>
            {t("ph.cancel")}
          </Button>
          <Button
            variant="primary"
            size="compact"
            icon="check"
            disabled={!ack}
            loading={busy}
            onClick={async () => {
              setBusy(true);
              await onConfirm();
              setBusy(false);
            }}
          >
            {t("ph.plan.confirm")}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
