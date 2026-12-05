"use client";

import Link from "next/link";
import { useMemo } from "react";
import { Icon } from "@/components/icons/Icon";
import { StaffPage } from "@/components/shell/Page";
import { Kpi } from "@/components/ui/DataDisplay";
import { DemoTag } from "@/components/ui/DemoTag";
import { SkeletonCard } from "@/components/ui/Skeleton";
import {
  institutionQueue,
  isOpen,
  isStockAlert,
  progress,
  stockByGroup,
  stockFlag,
} from "@/domain/blood/blood";
import type { DemoState } from "@/domain/types";
import { formatNumber, useLocale, useT, type TFunction } from "@/i18n";
import { cx } from "@/lib/cx";
import { MY_INSTITUTION_ID } from "@/mock/seed";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { clockTime, componentLabel, dayKind, dayTime, longDate, relativeUntil, unitsLabel } from "./format";
import { Card, FlagBadge, GroupTile, displayGroup, LiveCount, requestStatus, StatusBadge } from "./shared";

const LINK =
  "t-s-button inline-flex items-center gap-[6px] rounded-(--ml-radius-sm) px-(--ml-space-8) py-[6px] text-(--ml-text-brand) no-underline hover:bg-(--ml-bg-brand-faint)";

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Recent activity across this institution's requests and blood stock adjustments. */
export function institutionActivity(state: DemoState, t: TFunction) {
  const reqIds = new Set(
    state.requests.filter((r) => r.institutionId === MY_INSTITUTION_ID).map((r) => r.id),
  );
  const items: { at: number; text: string }[] = [];
  for (const r of state.requests) {
    if (!reqIds.has(r.id)) continue;
    for (const e of r.events)
      items.push({ at: e.at, text: t("inst.activity.request", { id: r.id, text: e.text }) });
  }
  for (const a of state.bloodAdjustments) {
    const s = state.bloodStock.find((x) => x.id === a.stockId);
    if (!s || s.institutionId !== MY_INSTITUTION_ID) continue;
    const vars = {
      n: a.units,
      group: displayGroup(s.group),
      component: componentLabel(s.component, t).toLowerCase(),
    };
    items.push({
      at: a.at,
      text:
        a.kind === "approve"
          ? t("inst.activity.approve", vars)
          : a.kind === "add"
            ? t("inst.activity.add", vars)
            : t("inst.activity.remove", { ...vars, reason: a.reason }),
    });
  }
  return items.sort((a, b) => b.at - a.at);
}

export function InstitutionDashboard() {
  const t = useT();
  const locale = useLocale();
  const state = useDemoState();
  const hydrated = useHydrated();
  const now = useNow(15_000);
  const inst = state.institutions.find((i) => i.id === MY_INSTITUTION_ID);

  const view = useMemo(() => {
    const queue = institutionQueue(state, MY_INSTITUTION_ID);
    const open = queue.filter(isOpen);
    const pending = open.filter((r) => r.status === "pending_verification");
    const searching = open.filter((r) => {
      if (r.status !== "searching") return false;
      const p = progress(state, r.id);
      return p.committed + p.confirmed < r.units;
    });
    const openIds = new Set(open.map((r) => r.id));
    const committed = state.responses.filter(
      (x) => openIds.has(x.requestId) && (x.status === "accepted" || x.status === "scheduled"),
    ).length;
    const ids = new Set(queue.map((r) => r.id));
    const today = startOfDay(now);
    const confirmedToday = state.responses.filter(
      (x) => ids.has(x.requestId) && x.status === "donated" && (x.donatedAt ?? 0) >= today,
    ).length;
    const urgentToday = open.filter(
      (r) => r.urgency === "urgent" && dayKind(r.neededBy, now) === "today",
    ).length;
    const groups = stockByGroup(state, MY_INSTITUTION_ID);
    const alertLines = state.bloodStock.filter(
      (s) => s.institutionId === MY_INSTITUTION_ID && isStockAlert(stockFlag(s)),
    ).length;
    return { open, pending, searching, committed, confirmedToday, urgentToday, groups, alertLines };
  }, [state, now]);

  const activity = useMemo(() => institutionActivity(state, t).slice(0, 5), [state, t]);

  if (!hydrated) {
    return (
      <StaffPage>
        <div
          data-testid="screen-institution-dashboard"
          aria-busy="true"
          className="flex flex-col gap-(--ml-space-16)"
        >
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </StaffPage>
    );
  }

  const maxAvail = Math.max(1, ...view.groups.map((g) => g.available));
  const firstPending = view.pending[0];

  return (
    <StaffPage className="sm:pt-[20px]">
      <div data-testid="screen-institution-dashboard" className="flex flex-col gap-(--ml-space-16)">
        <div className="flex flex-wrap items-start justify-between gap-(--ml-space-12)">
          <div className="flex flex-col">
            <h2 className="t-s-page-title m-0 text-(--ml-text-primary)">
              {t("inst.dash.title", { name: inst?.shortName ?? "" })}
            </h2>
            <p className="t-s-table m-0 text-(--ml-text-secondary)">
              {t("inst.dash.subtitle", { date: longDate(now, locale) })}
            </p>
          </div>
          <DemoTag label={t("inst.dash.seeded")} className="sm:mt-[10px]" />
        </div>

        <div className="grid grid-cols-2 gap-(--ml-space-12) sm:gap-(--ml-space-16) lg:grid-cols-3 xl:grid-cols-5">
          <Kpi
            className="min-w-0!"
            label={t("inst.dash.kpiActive")}
            value={<LiveCount value={view.open.length} locale={locale} />}
            tone={view.urgentToday > 0 ? "critical" : "default"}
            meta={t("inst.dash.kpiActiveMeta", { n: view.urgentToday })}
          />
          <Kpi
            className="min-w-0!"
            label={t("inst.dash.kpiPending")}
            value={<LiveCount value={view.pending.length} locale={locale} />}
            tone={view.pending.length > 0 ? "warning" : "default"}
            meta={
              firstPending
                ? t("inst.dash.kpiPendingMeta", {
                    id: firstPending.id,
                    time: clockTime(firstPending.createdAt, locale, t),
                  })
                : t("inst.dash.kpiPendingNone")
            }
          />
          <Kpi
            className="min-w-0!"
            label={t("inst.dash.kpiSearching")}
            value={<LiveCount value={view.searching.length} locale={locale} />}
            meta={t("inst.dash.kpiSearchingMeta")}
          />
          <Kpi
            className="min-w-0!"
            label={t("inst.dash.kpiAccepted")}
            value={<LiveCount value={view.committed} locale={locale} />}
            meta={t("inst.dash.kpiAcceptedMeta")}
          />
          <Kpi
            className="min-w-0!"
            label={t("inst.dash.kpiConfirmed")}
            value={<LiveCount value={view.confirmedToday} locale={locale} />}
            meta={t("inst.dash.kpiConfirmedMeta")}
          />
        </div>

        <div className="grid grid-cols-1 items-start gap-(--ml-space-16) lg:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
          <div className="flex min-w-0 flex-col gap-(--ml-space-16)">
            <Card className="px-(--ml-space-16) pt-(--ml-space-16) pb-(--ml-space-8)">
              <div className="flex items-start justify-between gap-(--ml-space-12) pb-(--ml-space-12)">
                <div className="flex flex-col gap-[2px]">
                  <h3 className="t-s-section m-0 text-(--ml-text-primary)">{t("inst.dash.triageTitle")}</h3>
                  <p className="t-s-caption m-0 text-(--ml-text-secondary)">{t("inst.dash.triageSub")}</p>
                </div>
                <Link href="/institution/requests/" className={LINK}>
                  <Icon name="arrow-right" size={16} />
                  {t("inst.dash.openRequests")}
                </Link>
              </div>
              {view.open.length === 0 ? (
                <p className="t-s-table m-0 border-t border-(--ml-border-staff) py-(--ml-space-16) text-(--ml-text-secondary)">
                  {t("inst.dash.triageEmpty")}
                </p>
              ) : (
                <ul className="m-0 list-none p-0">
                  {view.open.slice(0, 5).map((r) => {
                    const s = requestStatus(state, r, t, { short: true });
                    const urgentToday = r.urgency === "urgent" && dayKind(r.neededBy, now) === "today";
                    return (
                      <li key={r.id} className="border-t border-(--ml-border-staff)">
                        <Link
                          href={`/institution/requests/?id=${r.id}`}
                          className="flex flex-wrap items-center gap-x-(--ml-space-12) gap-y-(--ml-space-8) py-(--ml-space-16) text-(--ml-text-primary) no-underline hover:bg-(--ml-bg-subtle)"
                        >
                          <GroupTile group={r.group} />
                          <span className="flex min-w-[140px] flex-1 flex-col">
                            <span className="t-s-table-strong flex items-center gap-[6px]">
                              {r.id}
                              {r.urgency === "urgent" && (
                                <Icon
                                  name="alert"
                                  size={14}
                                  label={t("inst.urgent")}
                                  className="text-(--ml-status-critical-fg)"
                                />
                              )}
                            </span>
                            <span className="t-s-caption text-(--ml-text-secondary)">
                              {componentLabel(r.component, t)} · {unitsLabel(r.units, t)}
                            </span>
                          </span>
                          <span className="flex items-center gap-(--ml-space-12) max-sm:basis-full max-sm:justify-between max-sm:pl-[40px]">
                            <span className="flex flex-col items-end text-right max-sm:items-start max-sm:text-left">
                              <span className="t-s-table">{dayTime(r.neededBy, now, locale, t)}</span>
                              {urgentToday && (
                                <span className="t-s-caption text-(--ml-status-critical-fg)">
                                  {relativeUntil(r.neededBy, now, t)}
                                </span>
                              )}
                            </span>
                            <StatusBadge tone={s.tone}>{s.label}</StatusBadge>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </Card>

            <Card className="p-(--ml-space-16)">
              <h3 className="t-s-section m-0 pb-(--ml-space-8) text-(--ml-text-primary)">
                {t("inst.dash.activityTitle")}
              </h3>
              {activity.length === 0 ? (
                <p className="t-s-table m-0 text-(--ml-text-secondary)">{t("inst.dash.activityEmpty")}</p>
              ) : (
                <ul className="m-0 flex list-none flex-col p-0">
                  {activity.map((a, i) => (
                    <li key={i} className="flex gap-(--ml-space-12) py-[12px]">
                      <span className="t-s-numeric w-[56px] shrink-0 text-(--ml-text-secondary)">
                        {clockTime(a.at, locale, t)}
                      </span>
                      <span className="t-s-table min-w-0 text-(--ml-text-primary)">{a.text}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <div className="flex min-w-0 flex-col gap-(--ml-space-16)">
            <Card className="p-(--ml-space-16)">
              <div className="flex items-start justify-between gap-(--ml-space-12) pb-(--ml-space-12)">
                <div className="flex flex-col gap-[2px]">
                  <h3 className="t-s-section m-0 text-(--ml-text-primary)">{t("inst.dash.stockTitle")}</h3>
                  <p className="t-s-caption m-0 text-(--ml-text-secondary)">{t("inst.dash.stockSub")}</p>
                </div>
                <Link href="/institution/inventory/" className={LINK}>
                  <Icon name="arrow-right" size={16} />
                  {t("inst.dash.inventory")}
                </Link>
              </div>
              <ul className="m-0 flex list-none flex-col p-0" aria-label={t("inst.dash.stockTitle")}>
                {view.groups.map((g) => {
                  const alert = isStockAlert(g.flag);
                  return (
                    <li key={g.group} className="flex h-[30px] items-center gap-(--ml-space-12)">
                      <span className="t-s-table-strong w-[30px] text-(--ml-text-primary)">
                        {displayGroup(g.group)}
                      </span>
                      <span aria-hidden className="h-[8px] min-w-0 flex-1 rounded-[2px] bg-(--ml-bg-muted)">
                        <span
                          className={cx(
                            "block h-full rounded-[2px]",
                            alert ? "bg-(--ml-status-warning-fg)" : "bg-(--ml-bg-brand)",
                          )}
                          style={{
                            width: `${g.available === 0 ? 0 : Math.max(4, (g.available / maxAvail) * 100)}%`,
                          }}
                        />
                      </span>
                      <span
                        className={cx(
                          "t-s-numeric w-[24px] text-right",
                          alert ? "text-(--ml-status-warning-fg)" : "text-(--ml-text-primary)",
                        )}
                      >
                        <LiveCount value={g.available} locale={locale} />
                      </span>
                      <span className="t-s-caption w-[92px] whitespace-nowrap text-(--ml-text-secondary)">
                        {t("inst.dash.stockMeta", { r: g.reserved, p: g.pendingScreening })}
                      </span>
                      <span className="flex w-[48px] justify-end">
                        {alert && <FlagBadge flag={g.flag} t={t} short />}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <Link
                href="/institution/inventory/"
                className={cx(
                  "t-s-table mt-(--ml-space-12) flex items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) px-(--ml-space-12) py-(--ml-space-8) text-(--ml-text-primary) no-underline",
                  view.alertLines > 0 ? "bg-(--ml-status-warning-bg)" : "bg-(--ml-status-success-bg)",
                )}
              >
                <Icon
                  name={view.alertLines > 0 ? "alert" : "check"}
                  size={16}
                  className={
                    view.alertLines > 0 ? "text-(--ml-status-warning-fg)" : "text-(--ml-status-success-fg)"
                  }
                />
                <span className="flex-1">
                  {view.alertLines > 0
                    ? t("inst.dash.stockAlerts", { n: view.alertLines })
                    : t("inst.dash.stockAllOk")}
                </span>
                <Icon name="arrow-right" size={16} className="text-(--ml-icon-secondary)" />
              </Link>
            </Card>

            <Card className="p-(--ml-space-16)">
              <h3 className="t-s-section m-0 text-(--ml-text-primary)">{t("inst.dash.serviceTitle")}</h3>
              <p className="t-s-caption m-0 pb-(--ml-space-8) text-(--ml-text-secondary)">
                {t("inst.dash.serviceSub")}
              </p>
              <dl className="m-0 flex flex-col">
                {(
                  [
                    ["inst.dash.serviceTools", t("inst.dash.serviceIncluded"), false],
                    ["inst.dash.serviceHandled", formatNumber(38, locale), true],
                    ["inst.dash.serviceMedian", t("inst.dash.serviceMedianValue", { n: 6 }), true],
                  ] as const
                ).map(([k, v, mono]) => (
                  <div key={k} className="flex items-center justify-between py-[6px]">
                    <dt className="t-s-table text-(--ml-text-secondary)">{t(k)}</dt>
                    <dd
                      className={cx(
                        "m-0 text-(--ml-text-primary)",
                        mono ? "t-s-numeric" : "t-s-table-strong",
                      )}
                    >
                      {v}
                    </dd>
                  </div>
                ))}
              </dl>
              <p className="t-s-caption m-0 mt-(--ml-space-8) flex gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-bg-subtle) px-(--ml-space-12) py-(--ml-space-8) text-(--ml-text-secondary)">
                <Icon name="shield" size={16} className="shrink-0 text-(--ml-icon-secondary)" />
                {t("inst.dash.serviceNote")}
              </p>
            </Card>
          </div>
        </div>
      </div>
    </StaffPage>
  );
}
