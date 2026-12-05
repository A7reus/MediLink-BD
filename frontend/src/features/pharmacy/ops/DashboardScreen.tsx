"use client";

import Link from "next/link";
import { useMemo } from "react";
import { StaffPage } from "@/components/shell/Page";
import { Icon, type IconName } from "@/components/icons/Icon";
import { DemoTag } from "@/components/ui/DemoTag";
import { Kpi, Table, TableCell, TableHeaderCell } from "@/components/ui/DataDisplay";
import { Skeleton } from "@/components/ui/Skeleton";
import { MY_PHARMACY_ID } from "@/mock/seed";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useNow } from "@/store/DemoProvider";
import { localizeDigits, useLocale, useT, type MessageKey } from "@/i18n";
import { ageLabel, areaLabel, medicineName } from "@/i18n/medicine";
import { lastStockUpdate, minutesSinceSync, STALE_MINUTES } from "@/domain/medicine/search";
import {
  attentionRows,
  orderQueue,
  salesToday,
  seededDailySales,
  stockRows,
  type AttentionIssue,
} from "@/domain/medicine/pharmacy-insights";
import { NEAR_EXPIRY_DAYS, daysToExpiry, isExpired } from "@/domain/medicine/stock";
import { cx } from "@/lib/cx";
import { BarChart } from "./charts";
import { ChartTable, kTaka, ORDER_TONE, Panel, PanelTitle, Pill, useMoney } from "./parts";

const CATEGORIES: Array<[MessageKey, number]> = [
  ["ph.cat.analgesics", 4_820_000],
  ["ph.cat.gastro", 3_610_000],
  ["ph.cat.diabetes", 2_980_000],
  ["ph.cat.cardio", 2_450_000],
  ["ph.cat.antihistamines", 1_490_000],
  ["ph.cat.ors", 1_270_000],
];

export function DashboardScreen() {
  const t = useT();
  const locale = useLocale();
  const money = useMoney();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow();
  const pharmacy = state.pharmacies.find((p) => p.id === MY_PHARMACY_ID)!;

  const data = useMemo(() => {
    const rows = stockRows(state, MY_PHARMACY_ID, now);
    const nearExpiry = state.batches.filter((b) => {
      if (b.pharmacyId !== MY_PHARMACY_ID || b.onHand === 0 || isExpired(b, now)) return false;
      const d = daysToExpiry(b, now);
      return d !== null && d <= NEAR_EXPIRY_DAYS;
    }).length;
    const sales = salesToday(state, MY_PHARMACY_ID, now);
    const week = [...seededDailySales(now, 6), sales.total];
    return {
      low: rows.filter((r) => r.low || r.out).length,
      nearExpiry,
      sales,
      week,
      attention: attentionRows(state, MY_PHARMACY_ID, now),
      queue: orderQueue(state, MY_PHARMACY_ID),
      syncAge: minutesSinceSync(state, pharmacy, lastStockUpdate(state, MY_PHARMACY_ID), now),
    };
  }, [state, now, pharmacy]);

  const hour = new Date(now).getHours();
  const greetKey: MessageKey =
    hour < 12 ? "ph.dash.morning" : hour < 17 ? "ph.dash.afternoon" : "ph.dash.evening";
  const firstName = state.account.owner.split(" ")[0];
  const dateText = new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", {
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(now);
  const dayLabels = data.week.map((_, i) =>
    i === 6
      ? t("ph.trend.today")
      : new Intl.DateTimeFormat(locale === "bn" ? "bn-BD" : "en-GB", { weekday: "short" }).format(
          now - (6 - i) * 86_400_000,
        ),
  );
  const stale = data.syncAge > STALE_MINUTES;
  const v = (node: React.ReactNode, w = 60) =>
    hydrated ? node : <Skeleton className={w > 40 ? "h-[28px] w-[90px]" : "h-[28px] w-[24px]"} />;

  return (
    <StaffPage>
      <div
        data-testid="screen-pharmacy-dashboard"
        className="flex flex-col gap-(--ml-space-16) max-sm:[&_a]:min-h-[44px] max-sm:[&_button]:min-h-[44px] max-sm:[&_button]:min-w-[44px]"
      >
        <div className="flex flex-wrap items-center gap-(--ml-space-12)">
          <div className="min-w-0 flex-1">
            <h2 className="t-d-h3 m-0 text-(--ml-text-primary)">{t(greetKey, { name: firstName })}</h2>
            <p className="t-s-label m-0 text-(--ml-text-secondary)">
              {t("ph.dash.dateLine", {
                date: dateText,
                pharmacy: pharmacy.name,
                area: areaLabel(pharmacy.area, locale),
              })}
            </p>
          </div>
          {hydrated && !stale && (
            <Pill tone="success" icon="refresh" className="t-s-label py-[5px]">
              {t("ph.dash.synced", {
                age: ageLabel(data.syncAge, locale),
                count: state.account.baseline.listings,
              })}
            </Pill>
          )}
          <DemoTag label={t("ph.seeded").toUpperCase()} />
        </div>
        {hydrated && stale && (
          <div
            role="alert"
            className="t-s-label flex items-center gap-(--ml-space-8) rounded-(--ml-radius-md) bg-(--ml-status-warning-bg) px-(--ml-space-12) py-(--ml-space-8) text-(--ml-status-warning-fg)"
          >
            <Icon name="alert" size={16} />
            {t("ph.dash.stale", { age: ageLabel(data.syncAge, locale) })}
          </div>
        )}

        <div className="grid grid-cols-1 gap-(--ml-space-12) sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
          <Kpi
            label={t("ph.kpi.salesToday")}
            value={v(money(data.sales.total), 90)}
            meta={t("ph.kpi.salesTodayMeta", { count: data.sales.count })}
          />
          <Kpi
            label={t("ph.kpi.active")}
            value={state.account.baseline.listings}
            meta={t("ph.kpi.activeMeta")}
          />
          <Kpi label={t("ph.kpi.low")} tone="warning" value={v(data.low, 24)} meta={t("ph.kpi.lowMeta")} />
          <Kpi
            label={t("ph.kpi.expiry")}
            tone="warning"
            value={v(data.nearExpiry, 24)}
            meta={t("ph.kpi.expiryMeta")}
          />
          <Kpi
            label={t("ph.kpi.pending")}
            value={v(data.queue.open.length, 24)}
            meta={t("ph.kpi.pendingMeta", { count: data.queue.awaiting })}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-(--ml-space-16) xl:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-(--ml-space-16)">
            <div className="grid min-w-0 grid-cols-1 items-start gap-(--ml-space-16) lg:grid-cols-[minmax(0,1.32fr)_minmax(0,1fr)]">
              <Panel aria-labelledby="dash-trend">
                <PanelTitle id="dash-trend" title={t("ph.trend.title")} sub={t("ph.trend.sub")} />
                {/* Figma 29:1770: resting bars are teal-200, the plot is drawn 1:1 in the 416 px card. */}
                <div
                  className="mt-(--ml-space-16)"
                  style={{ "--ml-teal-100": "var(--ml-teal-200)" } as React.CSSProperties}
                >
                  <BarChart
                    width={416}
                    height={176}
                    values={data.week}
                    labels={dayLabels}
                    max={800_000}
                    ticks={[0, 200_000, 400_000, 600_000, 800_000]}
                    formatTick={(x) => kTaka(x, locale)}
                    valueLabel={money(data.sales.total)}
                    label={t("ph.trend.summary", { amount: money(data.sales.total) })}
                  />
                  <ChartTable
                    caption={t("ph.trend.title")}
                    headers={[t("ph.chartData"), t("ph.trend.legend")]}
                    rows={data.week.map((x, i) => [dayLabels[i], money(x)])}
                  />
                </div>
              </Panel>
              <Panel aria-labelledby="dash-cat">
                <PanelTitle id="dash-cat" title={t("ph.cat.title")} sub={t("ph.cat.sub")} />
                <dl className="m-0 mt-(--ml-space-12) flex flex-col gap-[10px]">
                  {CATEGORIES.map(([key, value]) => (
                    <div
                      key={key}
                      className="grid grid-cols-[110px_minmax(0,1fr)_56px] items-center gap-(--ml-space-8)"
                    >
                      <dt className="t-s-caption truncate text-(--ml-text-secondary)">{t(key)}</dt>
                      <dd className="m-0 h-[12px]">
                        <span
                          aria-hidden
                          className="block h-full bg-(--ml-teal-200)"
                          style={{ width: `${(value / CATEGORIES[0][1]) * 100}%` }}
                        />
                      </dd>
                      <dd className="t-s-numeric m-0 text-right text-(--ml-text-primary)">
                        {localizeDigits(`৳${(value / 100_000).toFixed(1)}k`, locale)}
                      </dd>
                    </div>
                  ))}
                </dl>
                <p className="t-s-caption m-0 mt-(--ml-space-12) text-(--ml-text-secondary)">
                  {t("ph.cat.foot")}
                </p>
              </Panel>
            </div>
            <Panel aria-labelledby="dash-att">
              <PanelTitle
                id="dash-att"
                title={t("ph.att.title")}
                sub={t("ph.att.sub")}
                action={
                  <Link
                    href="/pharmacy/inventory/"
                    className="t-s-button inline-flex min-h-[34px] items-center gap-(--ml-space-8) px-(--ml-space-12) text-(--ml-text-brand) hover:underline"
                  >
                    <Icon name="arrow-right" size={16} />
                    {t("ph.att.open")}
                  </Link>
                }
              />
              <div className="relative mt-(--ml-space-12) overflow-hidden rounded-(--ml-radius-sm) border border-(--ml-border-staff)">
                <Table caption={t("ph.att.title")}>
                  <thead>
                    <tr>
                      <TableHeaderCell>{t("ph.att.product")}</TableHeaderCell>
                      <TableHeaderCell className="w-[114px]">{t("ph.att.batch")}</TableHeaderCell>
                      <TableHeaderCell align="right" className="w-[86px]">
                        {t("ph.att.available")}
                      </TableHeaderCell>
                      <TableHeaderCell className="w-[150px]">{t("ph.att.issue")}</TableHeaderCell>
                      <TableHeaderCell className="w-[86px]">
                        <span className="sr-only">{t("ph.reorder")}</span>
                      </TableHeaderCell>
                    </tr>
                  </thead>
                  <tbody>
                    {hydrated &&
                      data.attention.map((r) => {
                        const name = medicineName(r.variant, locale);
                        const action = t(r.action === "reorder" ? "ph.reorder" : "ph.review");
                        return (
                          <tr key={r.key} data-testid={`attention-${r.key}`}>
                            <TableCell rowHeader>{name}</TableCell>
                            <TableCell>{r.batchNo}</TableCell>
                            <TableCell kind="numeric">{r.available}</TableCell>
                            <TableCell>
                              <IssueLabel issue={r.issue} />
                            </TableCell>
                            <TableCell>
                              <Link
                                href={
                                  r.action === "reorder" ? "/pharmacy/procurement/" : "/pharmacy/inventory/"
                                }
                                aria-label={t("ph.att.actionFor", { action, name })}
                                className="t-s-button inline-flex items-center text-(--ml-text-brand) hover:underline"
                              >
                                {action}
                              </Link>
                            </TableCell>
                          </tr>
                        );
                      })}
                  </tbody>
                </Table>
                {hydrated && data.attention.length === 0 && (
                  <p className="t-s-label m-0 p-(--ml-space-16) text-(--ml-text-secondary)">
                    {t("ph.att.empty")}
                  </p>
                )}
              </div>
            </Panel>
          </div>
          <div className="flex min-w-0 flex-col gap-(--ml-space-16)">
            <Panel aria-labelledby="dash-qa" className="gap-(--ml-space-12)">
              <PanelTitle id="dash-qa" title={t("ph.qa.title")} />
              <QuickAction href="/pharmacy/pos/" icon="barcode" label={t("ph.qa.newSale")} kbd="F2" />
              <QuickAction href="/pharmacy/inventory/" icon="inventory" label={t("ph.qa.adjust")} />
              <QuickAction href="/pharmacy/orders/" icon="order" label={t("ph.qa.orders")} />
              <QuickAction href="/pharmacy/procurement/" icon="purchase-order" label={t("ph.qa.po")} />
            </Panel>
            <Panel aria-labelledby="dash-queue">
              <PanelTitle
                id="dash-queue"
                title={t("ph.queue.title")}
                sub={hydrated ? t("ph.queue.open", { count: data.queue.open.length }) : " "}
              />
              <ul className="m-0 mt-(--ml-space-12) list-none p-0">
                {hydrated &&
                  data.queue.open.slice(0, 3).map((o) => {
                    const first = o.items[0];
                    const variant = state.variants.find((x) => x.id === first?.variantId);
                    return (
                      <li key={o.id} className="border-t border-(--ml-border-staff)">
                        <Link
                          href={`/pharmacy/orders/?id=${o.id}`}
                          data-testid={`queue-${o.id}`}
                          className="flex items-center gap-(--ml-space-12) py-[16px] hover:bg-(--ml-bg-staff)"
                        >
                          <Icon
                            name={o.fulfilment === "courier" ? "delivery" : "pickup"}
                            size={18}
                            className="text-(--ml-icon-secondary)"
                          />
                          <span className="min-w-0 flex-1">
                            <span className="t-s-table-strong block text-(--ml-text-primary)">
                              {t("ph.queue.item", {
                                id: o.id,
                                mode: t(o.fulfilment === "courier" ? "ph.courier" : "ph.pickup"),
                              })}
                            </span>
                            {variant && (
                              <span className="t-s-caption block text-(--ml-text-secondary)">
                                {medicineName(variant, locale)} × {first.qty}
                              </span>
                            )}
                          </span>
                          <Pill tone={ORDER_TONE[o.status]}>{t(`ph.status.${o.status}` as MessageKey)}</Pill>
                        </Link>
                      </li>
                    );
                  })}
              </ul>
              {hydrated && data.queue.open.length === 0 && (
                <p className="t-s-label m-0 text-(--ml-text-secondary)">{t("ph.queue.empty")}</p>
              )}
            </Panel>
          </div>
        </div>
      </div>
    </StaffPage>
  );
}

function QuickAction({
  href,
  icon,
  label,
  kbd,
}: {
  href: string;
  icon: IconName;
  label: string;
  kbd?: string;
}) {
  return (
    <Link
      href={href}
      className="t-s-table-strong flex h-[40px] items-center gap-(--ml-space-12) rounded-(--ml-radius-sm) border border-(--ml-border-default) px-(--ml-space-12) text-(--ml-text-primary) hover:bg-(--ml-bg-staff)"
    >
      <Icon name={icon} size={16} className="text-(--ml-icon-brand)" />
      <span className="flex-1">{label}</span>
      {kbd && (
        <kbd className="t-s-caption rounded-(--ml-radius-xs) border border-(--ml-border-default) px-[6px] font-[inherit] text-(--ml-text-secondary)">
          {kbd}
        </kbd>
      )}
    </Link>
  );
}

function IssueLabel({ issue }: { issue: AttentionIssue }) {
  const t = useT();
  const critical = issue.kind === "out" || issue.kind === "expired";
  const icon: IconName = issue.kind === "near_expiry" ? "expiry" : critical ? "close" : "alert";
  const text =
    issue.kind === "low"
      ? t("ph.att.low", { count: issue.reserved })
      : issue.kind === "below_reorder"
        ? t("ph.att.belowReorder", { count: issue.reorderLevel })
        : issue.kind === "out"
          ? t("ph.att.out")
          : issue.kind === "expired"
            ? t("ph.att.expired")
            : t(issue.cold ? "ph.att.expiresCold" : "ph.att.expires", { days: issue.days });
  return (
    <span
      className={cx(
        "t-s-caption inline-flex items-center gap-[6px]",
        critical ? "text-(--ml-status-critical-fg)" : "text-(--ml-status-warning-fg)",
      )}
    >
      <Icon name={icon} size={14} />
      {text}
    </span>
  );
}
