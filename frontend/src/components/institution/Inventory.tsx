"use client";

import { useMemo, useRef, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { StaffPage } from "@/components/shell/Page";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Table, TableCell, TableHeaderCell } from "@/components/ui/DataDisplay";
import { Field, SelectField } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet } from "@/components/ui/Sheet";
import { SkeletonCard } from "@/components/ui/Skeleton";
import {
  BLOOD_GROUPS,
  institutionQueue,
  isOpen,
  stockFlag,
  type AdjustBloodInput,
  type StockFlag,
} from "@/domain/blood/blood";
import type { BloodStock, DemoState } from "@/domain/types";
import { formatNumber, translate, useLocale, useT, type MessageKey, type TFunction } from "@/i18n";
import { cx } from "@/lib/cx";
import { MY_INSTITUTION_ID } from "@/mock/seed";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import { clockTime, componentLabel, dayKind, shortDate, unitsLabel, updatedLabel } from "./format";
import { FilterSelect, FlagBadge, GroupTile, displayGroup, LiveCount, useToast } from "./shared";

type Kind = AdjustBloodInput["kind"];
const COMPONENTS: BloodStock["component"][] = ["red_cells", "whole_blood", "platelets", "plasma"];
const FLAGS: StockFlag[] = ["ok", "low", "shortage", "none", "expiring"];
const REASONS: Record<Kind, MessageKey[]> = {
  approve: ["inst.adj.reasonApprove"],
  add: ["inst.adj.reasonWalkIn", "inst.adj.reasonPartner"],
  remove: ["inst.adj.reasonExpired", "inst.adj.reasonFailed", "inst.adj.reasonIssued"],
};

const lower = (s: string) => s.toLowerCase();

function joinList(items: string[], t: TFunction) {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} ${t("inst.and")} ${items[items.length - 1]}`;
}

/** "B− and AB− red cells" — groups joined per component. */
function describeLines(lines: BloodStock[], t: TFunction, withComponent: boolean) {
  const byComp = new Map<string, string[]>();
  for (const s of lines) byComp.set(s.component, [...(byComp.get(s.component) ?? []), displayGroup(s.group)]);
  return [...byComp.entries()]
    .map(([c, gs]) =>
      withComponent
        ? `${joinList(gs, t)} ${lower(componentLabel(c as BloodStock["component"], t))}`
        : joinList(gs, t),
    )
    .join(", ");
}

function stockBanner(state: DemoState, rows: BloodStock[], now: number, t: TFunction) {
  const shortage = rows.filter((s) => {
    const f = stockFlag(s);
    return f === "shortage" || f === "none";
  });
  const low = rows.filter((s) => stockFlag(s) === "low");
  if (!shortage.length && !low.length) return null;
  const title =
    shortage.length && low.length
      ? t("inst.inv.bannerBoth", {
          shortage: describeLines(shortage, t, true),
          low: describeLines(low, t, false),
        })
      : shortage.length
        ? t("inst.inv.bannerShortage", { list: describeLines(shortage, t, true) })
        : t("inst.inv.bannerLow", { list: describeLines(low, t, true) });
  const alerted = [...shortage, ...low];
  const need = institutionQueue(state, MY_INSTITUTION_ID).find(
    (r) =>
      isOpen(r) &&
      alerted.some((s) => s.group === r.group && (s.component === r.component || r.component === "unknown")),
  );
  let body: string | null = null;
  if (need) {
    const k = dayKind(need.neededBy, now);
    body = t("inst.inv.bannerBody", {
      id: need.id,
      units: unitsLabel(need.units, t),
      group: displayGroup(need.group),
      component: lower(componentLabel(need.component, t)),
      when:
        k === "today"
          ? t("inst.inv.today")
          : k === "tomorrow"
            ? t("inst.inv.tomorrow")
            : t("inst.inv.byDate", { date: shortDate(need.neededBy, "en") }),
    });
  }
  // Figma 33:1466 highlights the stock line the banner's request needs.
  const needLine = need
    ? rows.find((s) => s.group === need.group && s.component === need.component)?.id
    : undefined;
  return { title, body, needLine };
}

export function BloodInventory() {
  const t = useT();
  const locale = useLocale();
  const state = useDemoState();
  const hydrated = useHydrated();
  const now = useNow(15_000);
  const toast = useToast();
  const [group, setGroup] = useState("all");
  const [component, setComponent] = useState("all");
  const [status, setStatus] = useState("all");
  const [drawer, setDrawer] = useState<{ stockId: string; pickLine?: boolean; kind?: Kind } | null>(null);

  const all = useMemo(
    () => state.bloodStock.filter((s) => s.institutionId === MY_INSTITUTION_ID),
    [state.bloodStock],
  );
  const rows = all.filter(
    (s) =>
      (group === "all" || s.group === group) &&
      (component === "all" || s.component === component) &&
      (status === "all" || stockFlag(s) === status),
  );
  const totals = all.reduce(
    (a, s) => ({
      available: a.available + s.available,
      reserved: a.reserved + s.reserved,
      pending: a.pending + s.pendingScreening,
      expiring: a.expiring + s.expiringSoon,
    }),
    { available: 0, reserved: 0, pending: 0, expiring: 0 },
  );
  const banner = stockBanner(state, all, now, t);

  if (!hydrated) {
    return (
      <StaffPage>
        <div
          data-testid="screen-institution-inventory"
          aria-busy="true"
          className="flex flex-col gap-(--ml-space-16)"
        >
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </StaffPage>
    );
  }

  const chip = (n: number, key: MessageKey) => (
    <span className="t-s-caption inline-flex h-[34px] items-center gap-[6px] rounded-(--ml-radius-sm) border border-(--ml-border-staff) bg-(--ml-bg-base) px-(--ml-space-12) text-(--ml-text-secondary)">
      <LiveCount value={n} locale={locale} className="t-s-numeric text-(--ml-text-primary)" />
      {t(key)}
    </span>
  );

  return (
    <StaffPage className="sm:px-[20px] sm:pt-(--ml-space-16)">
      <div data-testid="screen-institution-inventory" className="flex flex-col gap-(--ml-space-12)">
        <h2 className="sr-only">{t("inst.inv.caption")}</h2>
        {banner && (
          <AlertBanner tone="warning" title={banner.title} className="mb-(--ml-space-4) py-(--ml-space-12)">
            {banner.body}
          </AlertBanner>
        )}
        <div className="flex flex-wrap items-center gap-(--ml-space-8)">
          <FilterSelect
            label={t("inst.filter.group")}
            value={group}
            onChange={(e) => setGroup(e.target.value)}
          >
            <option value="all">{t("inst.filter.all")}</option>
            {BLOOD_GROUPS.map((g) => (
              <option key={g} value={g}>
                {displayGroup(g)}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            label={t("inst.filter.component")}
            value={component}
            onChange={(e) => setComponent(e.target.value)}
          >
            <option value="all">{t("inst.filter.all")}</option>
            {COMPONENTS.map((c) => (
              <option key={c} value={c}>
                {componentLabel(c, t)}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            label={t("inst.filter.status")}
            value={status}
            onChange={(e) => setStatus(e.target.value)}
          >
            <option value="all">{t("inst.filter.all")}</option>
            {FLAGS.map((f) => (
              <option key={f} value={f}>
                {t(`inst.flag.${f}`)}
              </option>
            ))}
          </FilterSelect>
          <span className="flex-1" />
          <ButtonLink
            href="/institution/requests/"
            variant="secondary"
            size="compact"
            icon="arrow-right"
            className="h-[44px] sm:h-[36px]"
          >
            {t("inst.inv.openRequests")}
          </ButtonLink>
          <Button
            size="compact"
            icon="plus"
            className="h-[44px] sm:h-[36px]"
            onClick={() => setDrawer({ stockId: (rows[0] ?? all[0]).id, pickLine: true, kind: "add" })}
          >
            {t("inst.inv.addUnits")}
          </Button>
        </div>
        <div className="flex flex-wrap items-center gap-(--ml-space-8)">
          {chip(totals.available, "inst.inv.chipAvailable")}
          {chip(totals.reserved, "inst.inv.chipReserved")}
          {chip(totals.pending, "inst.inv.chipPending")}
          {chip(totals.expiring, "inst.inv.chipExpiring")}
          <p className="t-s-caption m-0 min-w-[240px] flex-1 text-right text-(--ml-text-secondary)">
            {t("inst.inv.note")}
          </p>
        </div>
        <div className="relative overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base)">
          <Table caption={t("inst.inv.caption")} className="relative">
            <thead>
              <tr>
                <TableHeaderCell className="w-[80px] pl-[10px]">{t("inst.inv.colGroup")}</TableHeaderCell>
                <TableHeaderCell>{t("inst.inv.colComponent")}</TableHeaderCell>
                <TableHeaderCell align="right" className="w-[100px]">
                  {t("inst.inv.colAvailable")}
                </TableHeaderCell>
                <TableHeaderCell align="right" className="w-[90px]">
                  {t("inst.inv.colReserved")}
                </TableHeaderCell>
                <TableHeaderCell align="right" className="w-[140px]">
                  {t("inst.inv.colPending")}
                </TableHeaderCell>
                <TableHeaderCell align="right" className="w-[110px]">
                  {t("inst.inv.colExpiring")}
                </TableHeaderCell>
                <TableHeaderCell className="w-[130px] pl-[20px]">{t("inst.inv.colStatus")}</TableHeaderCell>
                <TableHeaderCell className="w-[120px]">{t("inst.inv.colUpdated")}</TableHeaderCell>
                <TableHeaderCell className="w-[96px]">
                  <span className="sr-only">{t("inst.inv.colActions")}</span>
                </TableHeaderCell>
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const flag = stockFlag(s);
                const name = {
                  group: displayGroup(s.group),
                  component: lower(componentLabel(s.component, t)),
                };
                return (
                  <tr
                    key={s.id}
                    data-testid={`stock-${s.group}-${s.component}`}
                    className={cx(
                      s.id === banner?.needLine ? "bg-(--ml-bg-brand-faint)" : "hover:bg-(--ml-bg-subtle)",
                    )}
                  >
                    <TableCell className="h-[45px] pl-[10px]">
                      <GroupTile group={s.group} />
                    </TableCell>
                    <TableCell rowHeader kind="text">
                      {componentLabel(s.component, t)}
                    </TableCell>
                    <TableCell kind="numeric">
                      <LiveCount value={s.available} locale={locale} />
                    </TableCell>
                    <TableCell kind="numeric">
                      <LiveCount value={s.reserved} locale={locale} />
                    </TableCell>
                    <TableCell
                      kind="numeric"
                      className={cx(s.pendingScreening > 0 && "text-(--ml-status-info-fg)!")}
                    >
                      <LiveCount value={s.pendingScreening} locale={locale} />
                    </TableCell>
                    <TableCell
                      kind="numeric"
                      className={cx(s.expiringSoon > 0 && "text-(--ml-status-warning-fg)!")}
                    >
                      <LiveCount value={s.expiringSoon} locale={locale} />
                    </TableCell>
                    <TableCell className="pl-[20px]">
                      <FlagBadge flag={flag} t={t} />
                    </TableCell>
                    <TableCell kind="muted">{updatedLabel(s.updatedAt, now, locale, t)}</TableCell>
                    <TableCell align="right">
                      <button
                        type="button"
                        aria-label={t("inst.inv.adjustLabel", name)}
                        onClick={() => setDrawer({ stockId: s.id })}
                        className="t-s-button min-h-[44px] cursor-pointer rounded-(--ml-radius-sm) px-(--ml-space-8) py-[6px] text-(--ml-text-brand) hover:bg-(--ml-bg-brand-faint) sm:min-h-0"
                      >
                        {t("inst.inv.adjust")}
                      </button>
                    </TableCell>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <TableCell colSpan={9} kind="muted">
                    {t("inst.inv.empty")}
                  </TableCell>
                </tr>
              )}
            </tbody>
          </Table>
        </div>
      </div>
      {drawer && (
        <AdjustDrawer
          key={`${drawer.stockId}-${drawer.kind ?? ""}`}
          stockId={drawer.stockId}
          lines={drawer.pickLine ? all : undefined}
          initialKind={drawer.kind}
          onLine={(id) => setDrawer({ ...drawer, stockId: id })}
          onClose={() => setDrawer(null)}
          onDone={(text) => {
            setDrawer(null);
            toast.show(text);
          }}
        />
      )}
      {toast.node}
    </StaffPage>
  );
}

function isoDate(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function AdjustDrawer({
  stockId,
  lines,
  initialKind,
  onLine,
  onClose,
  onDone,
}: {
  stockId: string;
  lines?: BloodStock[];
  initialKind?: Kind;
  onLine: (id: string) => void;
  onClose: () => void;
  onDone: (text: string) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const state = useDemoState();
  const api = useApi();
  const now = useNow(60_000);
  const s = state.bloodStock.find((x) => x.id === stockId)!;
  const [kind, setKind] = useState<Kind>(initialKind ?? (s.pendingScreening > 0 ? "approve" : "add"));
  const [units, setUnits] = useState(1);
  const [expiry, setExpiry] = useState(() => isoDate(now + 35 * 24 * 3600_000));
  const [reason, setReason] = useState<string>(kind === "approve" ? REASONS.approve[0] : "");
  const [errors, setErrors] = useState<{ units?: string; expiry?: string; reason?: string; form?: string }>(
    {},
  );
  const [busy, setBusy] = useState(false);
  // Audit-friendly two-step submit: the first submit shows a summary of exactly what will be
  // written; any edit to the inputs drops back to the form (the summary is keyed to them).
  const [reviewSig, setReviewSig] = useState<string | null>(null);
  const committingRef = useRef(false);
  const reviewRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const name = { group: displayGroup(s.group), component: lower(componentLabel(s.component, t)) };
  const unreserved = s.available - s.reserved;

  const changeKind = (k: Kind) => {
    setKind(k);
    setErrors({});
    setReason(k === "approve" ? REASONS.approve[0] : "");
  };

  const preview =
    kind === "approve"
      ? t("inst.adj.previewApprove", {
          p0: s.pendingScreening,
          p1: s.pendingScreening - units,
          a0: s.available,
          a1: s.available + units,
        })
      : kind === "add"
        ? t("inst.adj.previewAdd", { a0: s.available, a1: s.available + units })
        : t("inst.adj.previewRemove", { a0: s.available, a1: s.available - units, u: unreserved });

  const validate = () => {
    const e: typeof errors = {};
    if (!reason) e.reason = t("inst.adj.errReason");
    if (kind === "approve" && units > s.pendingScreening)
      e.units = t("inst.adj.errApprove", { n: s.pendingScreening });
    if (kind === "remove" && units > unreserved)
      e.units = t("inst.adj.errRemove", { n: Math.max(0, unreserved) });
    if (kind === "add") {
      if (!expiry) e.expiry = t("inst.adj.errExpiry");
      else if (Date.parse(expiry) <= now) e.expiry = t("inst.adj.errExpired");
    }
    return e;
  };

  const sig = JSON.stringify([s.id, kind, units, reason, kind === "add" ? expiry : ""]);
  const reviewing = reviewSig === sig;

  const submit = async () => {
    const e = validate();
    setErrors(e);
    if (Object.keys(e).length) return;
    if (!reviewing) {
      setReviewSig(sig);
      requestAnimationFrame(() => reviewRef.current?.focus());
      return;
    }
    if (committingRef.current) return;
    committingRef.current = true;
    setBusy(true);
    const res = await api.adjustBloodStock({
      stockId: s.id,
      kind,
      units,
      reason: translate("en", reason as MessageKey),
      expiry: kind === "approve" ? undefined : expiry || undefined,
    });
    setBusy(false);
    committingRef.current = false;
    if (res.ok) onDone(t("inst.adj.done", name));
    else {
      setReviewSig(null);
      setErrors({ form: res.error.message });
    }
  };

  // Audit history: explicit adjustments + facility-confirmed donations collected into this line.
  const history = (() => {
    const rows: { at: number; title: string; by: string; delta: string }[] = [];
    for (const a of state.bloodAdjustments.filter((x) => x.stockId === s.id)) {
      rows.push({
        at: a.at,
        title: a.reason,
        by: t("inst.adj.byStaff"),
        delta: a.kind === "remove" ? `−${a.units}` : `+${a.units}`,
      });
    }
    for (const x of state.responses) {
      if (x.status !== "donated" || !x.donatedAt) continue;
      const r = state.requests.find((q) => q.id === x.requestId);
      if (!r || r.institutionId !== s.institutionId || r.group !== s.group) continue;
      const comp = r.component === "unknown" ? "red_cells" : r.component;
      if (comp !== s.component) continue;
      rows.push({
        at: x.donatedAt,
        title: t("inst.adj.collectedFrom", { donor: x.donorId, id: r.id }),
        by: t("inst.adj.byFacility"),
        delta: t("inst.adj.pend", { n: 1 }),
      });
    }
    return rows.sort((a, b) => b.at - a.at);
  })();

  const submitKey: MessageKey =
    kind === "approve"
      ? "inst.adj.submitApprove"
      : kind === "add"
        ? "inst.adj.submitAdd"
        : "inst.adj.submitRemove";

  return (
    <Sheet
      open
      onClose={onClose}
      title={t("inst.adj.title", name)}
      hideHeader
      side="right"
      initialFocusRef={titleRef}
      className="w-[440px]"
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex min-h-full flex-col gap-(--ml-space-16) p-(--ml-space-24) sm:pt-[20px] sm:[--ml-control-height:36px] sm:[--ml-control-pad-x:12px] sm:[--ml-control-radius:6px]"
        data-testid="adjust-drawer"
      >
        <div className="flex items-start gap-(--ml-space-12)">
          <div className="flex min-w-0 flex-1 flex-col">
            <h3
              ref={titleRef}
              tabIndex={-1}
              className="t-s-page-title m-0 text-(--ml-text-primary) outline-none"
              aria-hidden
            >
              {t("inst.adj.title", name)}
            </h3>
            <p className="t-s-table m-0 text-(--ml-text-secondary)">{t("inst.adj.sub")}</p>
          </div>
          <IconButton
            icon="close"
            label={t("shell.close")}
            variant="ghost"
            size="compact"
            onClick={onClose}
          />
        </div>
        {lines && (
          <SelectField label={t("inst.adj.line")} value={s.id} onChange={(e) => onLine(e.target.value)}>
            {lines.map((l) => (
              <option key={l.id} value={l.id}>
                {displayGroup(l.group)} · {componentLabel(l.component, t)}
              </option>
            ))}
          </SelectField>
        )}
        <div className="grid grid-cols-3 gap-(--ml-space-8)">
          {(
            [
              ["inst.adj.available", s.available],
              ["inst.adj.reserved", s.reserved],
              ["inst.adj.pending", s.pendingScreening],
            ] as const
          ).map(([k, v]) => (
            <div
              key={k}
              className="flex min-w-0 flex-col rounded-(--ml-radius-sm) bg-(--ml-bg-subtle) py-(--ml-space-8) pr-[4px] pl-[10px]"
            >
              <span className="t-s-caption truncate text-(--ml-text-secondary)">{t(k)}</span>
              <span className="t-s-numeric-large text-(--ml-text-primary)">{formatNumber(v, locale)}</span>
            </div>
          ))}
        </div>
        <div className="flex flex-col gap-(--ml-space-8)">
          <span className="t-s-label text-(--ml-text-secondary)" aria-hidden>
            {t("inst.adj.action")}
          </span>
          <SegmentedControl<Kind>
            aria-label={t("inst.adj.action")}
            size="compact"
            value={kind}
            onChange={changeKind}
            options={[
              { value: "approve", label: t("inst.adj.kindApprove"), icon: "check" },
              { value: "add", label: t("inst.adj.kindAdd"), icon: "plus" },
              { value: "remove", label: t("inst.adj.kindRemove"), icon: "minus" },
            ]}
          />
        </div>
        <div className="flex flex-col gap-(--ml-space-4)">
          <div className="flex items-center gap-(--ml-space-12)">
            <QuantityStepper
              value={units}
              onChange={(n) => {
                setUnits(n);
                setErrors((e) => ({ ...e, units: undefined }));
              }}
              unit={t("inst.adj.unitsUnit")}
              label={t("inst.adj.unitsLabel")}
              decreaseLabel={t("inst.adj.decrease")}
              increaseLabel={t("inst.adj.increase")}
              locale={locale}
              max={99}
              describedBy={errors.units ? "adj-units-error" : undefined}
            />
            <p className="t-s-table m-0 min-w-0 flex-1 text-(--ml-text-primary)" aria-live="polite">
              {preview}
            </p>
          </div>
          {errors.units && (
            <p
              id="adj-units-error"
              className="t-s-caption m-0 flex items-center gap-[6px] text-(--ml-status-critical-fg)"
            >
              <Icon name="alert" size={14} />
              {errors.units}
            </p>
          )}
        </div>
        {kind !== "approve" && (
          <Field
            label={t("inst.adj.expiry")}
            fieldType="date"
            inputType="date"
            value={expiry}
            onChange={(e) => {
              setExpiry(e.target.value);
              setErrors((x) => ({ ...x, expiry: undefined }));
            }}
            error={errors.expiry}
          />
        )}
        <SelectField
          label={t("inst.adj.reason")}
          value={reason}
          placeholder={t("inst.adj.reasonPlaceholder")}
          error={errors.reason}
          onChange={(e) => {
            setReason(e.target.value);
            setErrors((x) => ({ ...x, reason: undefined }));
          }}
        >
          {REASONS[kind].map((k) => (
            <option key={k} value={k}>
              {t(k)}
            </option>
          ))}
        </SelectField>
        <p className="t-s-caption m-0 flex gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-bg-subtle) px-(--ml-space-12) py-(--ml-space-8) text-(--ml-text-secondary)">
          <Icon name="info" size={14} className="mt-[1px] shrink-0" />
          {t("inst.adj.info")}
        </p>
        {errors.form && (
          <p role="alert" className="t-s-table m-0 text-(--ml-status-critical-fg)">
            {errors.form}
          </p>
        )}
        {reviewing && (
          <div
            ref={reviewRef}
            tabIndex={-1}
            role="group"
            aria-labelledby="adj-review-title"
            data-motion="card"
            data-testid="adjust-review"
            className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-(--ml-border-brand) bg-(--ml-bg-brand-faint) p-(--ml-space-12) outline-none focus-visible:ring-2 focus-visible:ring-(--ml-border-focus)"
          >
            <div className="flex flex-col">
              <h4 id="adj-review-title" className="t-s-table-strong m-0 text-(--ml-text-primary)">
                {t("inst.adj.review")}
              </h4>
              <p className="t-s-caption m-0 text-(--ml-text-secondary)">{t("inst.adj.reviewSub")}</p>
            </div>
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-(--ml-space-12) gap-y-[4px]">
              {(
                [
                  ["inst.adj.sumLine", `${name.group} · ${componentLabel(s.component, t)}`],
                  [
                    "inst.adj.sumChange",
                    `${kind === "remove" ? "−" : "+"}${unitsLabel(units, t)} · ${t(
                      kind === "approve"
                        ? "inst.adj.kindApprove"
                        : kind === "add"
                          ? "inst.adj.kindAdd"
                          : "inst.adj.kindRemove",
                    )}`,
                  ],
                  [
                    "inst.adj.sumAvailable",
                    `${formatNumber(s.available, locale)} → ${formatNumber(
                      kind === "remove" ? s.available - units : s.available + units,
                      locale,
                    )}`,
                  ],
                  ...(kind === "approve"
                    ? ([
                        [
                          "inst.adj.sumPending",
                          `${formatNumber(s.pendingScreening, locale)} → ${formatNumber(
                            s.pendingScreening - units,
                            locale,
                          )}`,
                        ],
                      ] as const)
                    : []),
                  ["inst.adj.sumReason", reason ? t(reason as MessageKey) : ""],
                  ...(kind === "add" ? ([["inst.adj.sumExpiry", expiry]] as const) : []),
                ] as [MessageKey, string][]
              ).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="t-s-caption text-(--ml-text-secondary)">{t(k)}</dt>
                  <dd className="t-s-table m-0 text-(--ml-text-primary) tabular-nums">{v}</dd>
                </div>
              ))}
            </dl>
          </div>
        )}
        <div className="flex flex-col">
          <h4 className="t-s-label m-0 border-b border-(--ml-border-staff) pb-(--ml-space-8) text-(--ml-text-secondary)">
            {t("inst.adj.history", name)}
          </h4>
          {history.length === 0 ? (
            <p className="t-s-caption m-0 py-(--ml-space-12) text-(--ml-text-secondary)">
              {t("inst.adj.historyEmpty")}
            </p>
          ) : (
            <ul className="m-0 list-none p-0">
              {history.slice(0, 6).map((h, i) => (
                <li
                  key={i}
                  className="flex gap-(--ml-space-12) border-b border-(--ml-border-staff) py-(--ml-space-12)"
                >
                  <span className="t-s-caption w-[80px] shrink-0 text-(--ml-text-secondary)">
                    {dayKind(h.at, now) === "today"
                      ? t("inst.todayAt", { time: clockTime(h.at, locale, t) })
                      : shortDate(h.at, locale)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="t-s-table text-(--ml-text-primary)">{h.title}</span>
                    <span className="t-s-caption text-(--ml-text-secondary)">{h.by}</span>
                  </span>
                  <span className="t-s-numeric shrink-0 text-(--ml-text-primary)">{h.delta}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="mt-auto flex justify-end gap-(--ml-space-8) pt-(--ml-space-8)">
          {reviewing ? (
            <Button variant="secondary" size="compact" disabled={busy} onClick={() => setReviewSig(null)}>
              {t("inst.adj.edit")}
            </Button>
          ) : (
            <Button variant="secondary" size="compact" onClick={onClose}>
              {t("inst.cancel")}
            </Button>
          )}
          <Button type="submit" size="compact" icon="check" loading={busy} disabled={busy}>
            {reviewing ? t("inst.adj.confirm") : t(submitKey, { units: unitsLabel(units, t) })}
          </Button>
        </div>
      </form>
    </Sheet>
  );
}
