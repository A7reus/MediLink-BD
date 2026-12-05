"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Table, TableCell, TableHeaderCell } from "@/components/ui/DataDisplay";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { SelectField } from "@/components/ui/Field";
import { IconButton } from "@/components/ui/IconButton";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { UnitsProgress } from "@/components/ui/UnitsProgress";
import {
  BLOOD_GROUPS,
  eligibleDonors,
  institutionQueue,
  isOpen,
  progress,
  RADIUS_OPTIONS,
  requestBucket,
  responsesFor,
} from "@/domain/blood/blood";
import type { BloodComponent, BloodRequest, DemoState, DonorResponse } from "@/domain/types";
import { formatNumber, translate, useLocale, useT, type Locale, type TFunction } from "@/i18n";
import { cx } from "@/lib/cx";
import { MY_INSTITUTION_ID } from "@/mock/seed";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import { clockTime, componentLabel, dayKind, dayTime, relativeUntil, unitsLabel } from "./format";
import {
  displayGroup,
  FilterSelect,
  GroupTile,
  REJECT_REASONS,
  rejectShort,
  requestStatus,
  StatusBadge,
  useToast,
  type RejectReason,
} from "./shared";

type Tab = "active" | "verification" | "coordinating" | "closed";
const COMPONENTS: BloodComponent[] = ["red_cells", "whole_blood", "platelets", "plasma"];
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

function inTab(r: BloodRequest, tab: Tab) {
  if (tab === "active") return isOpen(r);
  const b = requestBucket(r);
  return tab === "verification"
    ? b === "verification"
    : tab === "coordinating"
      ? b === "coordinating"
      : b === "closed";
}

export function RequestManagement() {
  const t = useT();
  const locale = useLocale();
  const state = useDemoState();
  const hydrated = useHydrated();
  const now = useNow(15_000);
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const toast = useToast();
  const idParam = params.get("id");
  const [tab, setTab] = useState<Tab>("active");
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("all");
  const [component, setComponent] = useState("all");
  const [sort, setSort] = useState<"requiredBy" | "newest">("requiredBy");

  const queue = useMemo(() => institutionQueue(state, MY_INSTITUTION_ID), [state]);
  const counts = useMemo(
    () => ({
      active: queue.filter((r) => inTab(r, "active")).length,
      verification: queue.filter((r) => inTab(r, "verification")).length,
      coordinating: queue.filter((r) => inTab(r, "coordinating")).length,
      closed: queue.filter((r) => inTab(r, "closed")).length,
    }),
    [queue],
  );
  const q = query.trim().toLowerCase().replace("−", "-");
  const rows = useMemo(() => {
    const list = queue.filter(
      (r) =>
        inTab(r, tab) &&
        (group === "all" || r.group === group) &&
        (component === "all" || r.component === component) &&
        (!q || r.id.toLowerCase().includes(q) || r.group.toLowerCase() === q),
    );
    return sort === "newest" ? [...list].sort((a, b) => b.createdAt - a.createdAt) : list;
  }, [queue, tab, group, component, q, sort]);

  const selected = queue.find((r) => r.id === idParam) ?? null;
  // Desktop opens the first queue item when nothing is selected (27:2); acting on it pins its id
  // in the URL so it stays open after it changes tab (e.g. fulfilled). Mobile shows the queue.
  const shown = selected ?? rows[0] ?? null;
  const select = (id: string | null) =>
    router.replace(id ? `${pathname}?id=${encodeURIComponent(id)}` : pathname, { scroll: false });

  if (!hydrated) {
    return (
      <div
        data-testid="screen-institution-requests"
        aria-busy="true"
        className="flex flex-col gap-(--ml-space-16) p-(--ml-space-24)"
      >
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const tabs: { value: Tab; label: string; count: string }[] = [
    { value: "active", label: t("inst.req.tabActive"), count: formatNumber(counts.active, locale) },
    {
      value: "verification",
      label: t("inst.req.tabVerification"),
      count: formatNumber(counts.verification, locale),
    },
    {
      value: "coordinating",
      label: t("inst.req.tabCoordinating"),
      count: formatNumber(counts.coordinating, locale),
    },
    { value: "closed", label: t("inst.req.tabClosed"), count: formatNumber(counts.closed, locale) },
  ];

  return (
    <div
      data-testid="screen-institution-requests"
      className="flex w-full flex-1 flex-col lg:grid lg:grid-cols-[minmax(0,52fr)_minmax(0,48fr)] 2xl:grid-cols-[minmax(0,648fr)_minmax(0,560fr)]"
    >
      <section
        aria-labelledby="req-queue-title"
        className={cx(
          "flex min-w-0 flex-col gap-(--ml-space-16) p-(--ml-space-16) sm:p-(--ml-space-24) sm:px-[20px] sm:pt-(--ml-space-16)",
          selected && "max-lg:hidden",
        )}
      >
        <h2 id="req-queue-title" className="sr-only">
          {t("inst.req.caption")}
        </h2>
        <div className="flex flex-wrap items-center gap-(--ml-space-8) xl:flex-nowrap xl:gap-[6px]">
          <label className="t-s-table relative flex h-[44px] min-w-[170px] flex-1 items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-(--ml-border-strong) bg-(--ml-bg-base) px-(--ml-space-12) focus-within:outline-2 focus-within:outline-(--ml-border-focus) sm:h-[36px] xl:min-w-[120px] xl:gap-[6px] xl:pr-[8px] xl:pl-[10px]">
            <Icon name="search" size={16} className="text-(--ml-icon-secondary)" />
            <span className="sr-only">{t("inst.req.search")}</span>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t("inst.req.search")}
              className="t-s-table h-full min-w-0 flex-1 bg-transparent text-(--ml-text-primary) outline-none placeholder:text-(--ml-text-secondary)"
            />
          </label>
          <FilterSelect
            label={t("inst.filter.group")}
            value={group}
            onChange={(e) => setGroup(e.target.value)}
            className="max-xl:hidden"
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
            className="max-xl:hidden"
          >
            <option value="all">{t("inst.filter.all")}</option>
            {COMPONENTS.map((c) => (
              <option key={c} value={c}>
                {componentLabel(c, t)}
              </option>
            ))}
          </FilterSelect>
          <FilterSelect
            label={t("inst.filter.sort")}
            icon="sort"
            value={sort}
            onChange={(e) => setSort(e.target.value as "requiredBy" | "newest")}
          >
            <option value="requiredBy">{t("inst.sort.requiredBy")}</option>
            <option value="newest">{t("inst.sort.newest")}</option>
          </FilterSelect>
        </div>
        <Tabs
          aria-label={t("inst.req.tabsLabel")}
          idBase="req"
          items={tabs.map((x) => ({ value: x.value, label: x.label, count: x.count }))}
          value={tab}
          onChange={setTab}
          className="border-b border-(--ml-border-staff)"
        />
        <TabPanel idBase="req" value={tab} className="outline-none">
          <div className="relative overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base)">
            <Table caption={t("inst.req.caption")} className="relative">
              <thead>
                <tr>
                  <TableHeaderCell>{t("inst.req.colRequest")}</TableHeaderCell>
                  <TableHeaderCell>{t("inst.req.colRequiredBy")}</TableHeaderCell>
                  <TableHeaderCell>{t("inst.req.colStatus")}</TableHeaderCell>
                  <TableHeaderCell align="right" className="w-[1%] pl-0 max-xl:hidden">
                    {t("inst.req.colConfirmed")}
                  </TableHeaderCell>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <QueueRow
                    key={r.id}
                    r={r}
                    state={state}
                    now={now}
                    locale={locale}
                    t={t}
                    active={shown?.id === r.id}
                    onSelect={() => select(r.id)}
                  />
                ))}
                {rows.length === 0 && (
                  <tr>
                    <TableCell colSpan={4} kind="muted">
                      {t("inst.req.empty")}
                    </TableCell>
                  </tr>
                )}
              </tbody>
            </Table>
          </div>
        </TabPanel>
        <p className="t-s-caption m-0 flex gap-(--ml-space-8) text-(--ml-text-secondary)">
          <Icon name="info" size={14} className="mt-[1px] shrink-0" />
          {t("inst.req.queueNote")}
        </p>
      </section>
      <aside
        aria-label={shown ? shown.id : t("inst.req.selectPrompt")}
        className={cx(
          // 44px touch targets for the compact staff buttons on phones.
          "min-w-0 border-(--ml-border-staff) bg-(--ml-bg-base) p-(--ml-space-16) sm:p-(--ml-space-24) sm:pt-[20px] lg:border-l max-sm:[&_button]:min-h-[44px]",
          !selected && "max-lg:hidden",
        )}
      >
        {selected && (
          <Button
            variant="quiet"
            size="compact"
            icon="back"
            className="mb-(--ml-space-12) lg:hidden"
            onClick={() => select(null)}
          >
            {t("inst.req.backToQueue")}
          </Button>
        )}
        {shown ? (
          <RequestDetail
            key={shown.id}
            r={shown}
            now={now}
            onToast={toast.show}
            onAct={() => {
              if (!idParam) select(shown.id);
            }}
          />
        ) : (
          <p className="t-s-table m-0 text-(--ml-text-secondary)">{t("inst.req.selectPrompt")}</p>
        )}
      </aside>
      {toast.node}
    </div>
  );
}

function QueueRow({
  r,
  state,
  now,
  locale,
  t,
  active,
  onSelect,
}: {
  r: BloodRequest;
  state: DemoState;
  now: number;
  locale: Locale;
  t: TFunction;
  active: boolean;
  onSelect: () => void;
}) {
  const s = requestStatus(state, r, t);
  const p = progress(state, r.id);
  const open = isOpen(r);
  const urgentToday = open && r.urgency === "urgent" && dayKind(r.neededBy, now) === "today";
  const showDash =
    (r.status === "rejected" || r.status === "cancelled" || r.status === "expired") && p.confirmed === 0;
  return (
    <tr
      data-testid={`queue-${r.id}`}
      onClick={onSelect}
      className={cx("cursor-pointer", active ? "bg-(--ml-bg-brand-faint)" : "hover:bg-(--ml-bg-subtle)")}
    >
      <TableCell
        className={cx("h-[56px] py-(--ml-space-8)", active && "shadow-[inset_3px_0_0_var(--ml-bg-brand)]")}
      >
        <span className="flex items-center gap-(--ml-space-12)">
          <GroupTile group={r.group} />
          <span className="flex flex-col">
            <button
              type="button"
              aria-current={active ? "true" : undefined}
              onClick={(e) => {
                e.stopPropagation();
                onSelect();
              }}
              className="t-s-table-strong flex cursor-pointer items-center gap-[6px] text-left text-(--ml-text-primary) hover:underline"
            >
              {r.id}
              {r.urgency === "urgent" && open && (
                <Icon
                  name="alert"
                  size={14}
                  label={t("inst.urgent")}
                  className="text-(--ml-status-critical-fg)"
                />
              )}
            </button>
            <span className="t-s-caption text-(--ml-text-secondary)">
              {componentLabel(r.component, t)} · {unitsLabel(r.units, t)}
            </span>
          </span>
        </span>
      </TableCell>
      <TableCell>
        <span className="flex flex-col">
          <span>{dayTime(r.neededBy, now, locale, t)}</span>
          <span
            className={cx(
              "t-s-caption",
              urgentToday ? "text-(--ml-status-critical-fg)" : "text-(--ml-text-secondary)",
            )}
          >
            {open ? relativeUntil(r.neededBy, now, t) : t("inst.closedShort")}
          </span>
        </span>
      </TableCell>
      <TableCell>
        {/* Long statuses (1024 compact breakpoint, Bangla) wrap instead of being clipped. */}
        <StatusBadge tone={s.tone} className="whitespace-normal!">
          {s.label}
        </StatusBadge>
      </TableCell>
      <TableCell kind="numeric" className="pl-0 max-xl:hidden">
        {showDash ? "–" : `${formatNumber(p.confirmed, locale)} / ${formatNumber(r.units, locale)}`}
      </TableCell>
    </tr>
  );
}

// ---------------------------------------------------------------- detail

/** Figma 27:1271 / 27:1486: 440px staff dialogs with 14/20 body copy. */
const DIALOG =
  "w-[440px] [&_h2]:text-[20px] [&_h2]:leading-[28px] [&_.t-d-body]:text-[14px] [&_.t-d-body]:leading-[20px]";

type DialogKind =
  "verify" | "reject" | "cancel" | { confirm: DonorResponse } | { screening: DonorResponse } | null;

function Section({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div
      className={cx(
        "flex flex-col gap-(--ml-space-12) border-t border-(--ml-border-staff) pt-(--ml-space-16)",
        className,
      )}
    >
      <h3 className="t-s-label m-0 text-(--ml-text-secondary)">{title}</h3>
      {children}
    </div>
  );
}

function Defs({ items }: { items: [string, ReactNode][] }) {
  return (
    <dl className="m-0 grid grid-cols-2 gap-x-(--ml-space-16) gap-y-(--ml-space-8)">
      {items.map(([k, v]) => (
        <div key={k} className="flex flex-col gap-[2px]">
          <dt className="t-s-table text-(--ml-text-secondary)">{k}</dt>
          <dd className="t-s-table-strong m-0 text-(--ml-text-primary)">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

function RequestDetail({
  r,
  now,
  onToast,
  onAct,
}: {
  onAct: () => void;
  r: BloodRequest;
  now: number;
  onToast: (s: string, tone?: "success" | "info" | "critical") => void;
}) {
  const t = useT();
  const locale = useLocale();
  const state = useDemoState();
  const api = useApi();
  const inst = state.institutions.find((i) => i.id === r.institutionId);
  const [dialog, setDialog] = useState<DialogKind>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const runningRef = useRef(false);
  const [checks, setChecks] = useState([false, false, false]);
  const [rejectReason, setRejectReason] = useState<RejectReason | "">("");
  const [rejectError, setRejectError] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const open = isOpen(r);
  const p = progress(state, r.id);
  const responses = responsesFor(state, r.id).sort((a, b) => a.respondedAt - b.respondedAt);
  const group = displayGroup(r.group);
  const component = componentLabel(r.component, t);
  const time = (ts: number | undefined) => (ts ? clockTime(ts, locale, t) : "");
  const eligible = eligibleDonors(state, r).length;
  const nextRadius = RADIUS_OPTIONS.find((x) => x > r.radiusKm);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenu(false);
    };
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setMenu(false);
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, [menu]);

  const run = async (
    key: string,
    fn: () => Promise<{ ok: boolean; error?: { message: string } }>,
    success: string,
  ) => {
    // One action at a time: a fast double click (before `busy` re-renders) is ignored.
    if (runningRef.current) return false;
    runningRef.current = true;
    setBusy(key);
    onAct();
    const res = await fn();
    runningRef.current = false;
    setBusy(null);
    setDialog(null);
    if (res.ok) onToast(success);
    else onToast(res.error?.message ?? t("inst.error"), "critical");
    return res.ok;
  };

  const header = (
    <div className="flex items-start gap-(--ml-space-12)">
      <GroupTile group={r.group} size={48} />
      <div className="flex min-w-0 flex-1 flex-col gap-[2px]">
        <div className="flex flex-wrap items-center gap-(--ml-space-8)">
          <h2 className="t-s-page-title m-0 text-[22px] text-(--ml-text-primary)">{r.id}</h2>
          {open && r.urgency === "urgent" && (
            <Badge tone="critical" icon="alert">
              {t("inst.urgent")}
            </Badge>
          )}
          {r.status === "fulfilled" && (
            <Badge tone="success" showIcon={false}>
              {t("inst.status.fulfilled")}
            </Badge>
          )}
          {!open && r.status !== "fulfilled" && (
            <StatusBadge tone="neutral">{requestStatus(state, r, t).label}</StatusBadge>
          )}
        </div>
        <p
          className={cx(
            "t-s-table m-0",
            open && dayKind(r.neededBy, now) === "today"
              ? "text-(--ml-status-critical-fg)"
              : "text-(--ml-text-secondary)",
          )}
        >
          {open
            ? t("inst.req.neededBy", {
                when: lowerFirst(dayTime(r.neededBy, now, locale, t)),
                rel: relativeUntil(r.neededBy, now, t),
              })
            : r.status === "rejected"
              ? t("inst.req.rejectedLine", { time: time(r.closedAt) })
              : t("inst.req.closedLine", { time: time(r.closedAt) })}
        </p>
      </div>
      <div ref={menuRef} className="relative">
        <IconButton
          icon="more"
          label={t("inst.req.more")}
          variant="ghost"
          size="compact"
          aria-haspopup="menu"
          aria-expanded={menu}
          onClick={() => setMenu((m) => !m)}
        />
        {menu && (
          <div
            role="menu"
            className="shadow-ml-2 absolute top-[36px] right-0 z-20 flex min-w-[200px] flex-col rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base) py-(--ml-space-4)"
          >
            {open && (
              <button
                role="menuitem"
                type="button"
                className="t-s-table cursor-pointer px-(--ml-space-12) py-(--ml-space-8) text-left text-(--ml-status-critical-fg) hover:bg-(--ml-bg-subtle)"
                onClick={() => {
                  setMenu(false);
                  setDialog("cancel");
                }}
              >
                {t("inst.req.cancelRequest")}
              </button>
            )}
            <a
              role="menuitem"
              href="/institution/inventory/"
              className="t-s-table px-(--ml-space-12) py-(--ml-space-8) text-(--ml-text-primary) no-underline hover:bg-(--ml-bg-subtle)"
            >
              {t("inst.req.viewInventory")}
            </a>
          </div>
        )}
      </div>
    </div>
  );

  const activity = (
    <Section title={t("inst.req.activity")}>
      {/* Figma 27:455 / 27:886 list the three most recent events. */}
      <ul className="m-0 flex list-none flex-col gap-[10px] p-0">
        {[...r.events]
          .reverse()
          .slice(0, 3)
          .map((e, i) => (
            <li key={i} className="flex gap-[10px]">
              <span className="t-s-numeric w-[56px] shrink-0 text-(--ml-text-secondary)">{time(e.at)}</span>
              <span className="t-s-table text-(--ml-text-primary)">{e.text}</span>
            </li>
          ))}
      </ul>
    </Section>
  );

  const dialogs = (
    <>
      <ConfirmDialog
        className={DIALOG}
        open={dialog === "verify"}
        onClose={() => setDialog(null)}
        tone={null}
        title={t("inst.req.verifyTitle", { id: r.id })}
        confirmLabel={t("inst.req.verify")}
        cancelLabel={t("inst.cancel")}
        loading={busy === "verify"}
        onConfirm={() =>
          void run(
            "verify",
            () => api.verifyBloodRequest(r.id),
            t("inst.req.verifiedToast", { id: r.id, n: eligible }),
          )
        }
      >
        <p className="m-0">
          {t("inst.req.verifyBody", {
            group,
            component: component.toLowerCase(),
            units: unitsLabel(r.units, t),
            km: r.radiusKm,
            n: eligible,
          })}
        </p>
        <p className="t-s-table m-0 mt-(--ml-space-12) flex gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-bg-subtle) px-(--ml-space-12) py-(--ml-space-8)">
          <Icon name="shield" size={16} className="mt-[1px] shrink-0" />
          {t("inst.req.verifyRecord", { time: clockTime(now, locale, t) })}
        </p>
      </ConfirmDialog>
      <Dialog
        className={DIALOG}
        open={dialog === "reject"}
        onClose={() => setDialog(null)}
        tone={null}
        role="alertdialog"
        title={t("inst.req.rejectTitle", { id: r.id })}
        actions={
          <>
            <Button variant="secondary" size="compact" onClick={() => setDialog(null)}>
              {t("inst.cancel")}
            </Button>
            <Button
              variant="danger"
              size="compact"
              icon="close"
              loading={busy === "reject"}
              onClick={() => {
                if (!rejectReason) {
                  setRejectError(t("inst.req.rejectError"));
                  return;
                }
                void run(
                  "reject",
                  () => api.rejectBloodRequest(r.id, translate("en", `inst.reason.${rejectReason}`)),
                  t("inst.req.rejectedToast", { id: r.id }),
                );
              }}
            >
              {t("inst.req.rejectConfirm")}
            </Button>
          </>
        }
      >
        <p className="m-0 mb-(--ml-space-12)">{t("inst.req.rejectBody")}</p>
        <SelectField
          label={t("inst.req.rejectReason")}
          value={rejectReason}
          placeholder={t("inst.adj.reasonPlaceholder")}
          error={rejectError ?? undefined}
          onChange={(e) => {
            setRejectReason(e.target.value as RejectReason);
            setRejectError(null);
          }}
        >
          {REJECT_REASONS.map((k) => (
            <option key={k} value={k}>
              {t(`inst.reason.${k}`)}
            </option>
          ))}
        </SelectField>
      </Dialog>
      <ConfirmDialog
        className={DIALOG}
        open={dialog === "cancel"}
        onClose={() => setDialog(null)}
        tone="critical"
        title={t("inst.req.cancelTitle", { id: r.id })}
        confirmLabel={t("inst.req.cancelConfirm")}
        cancelLabel={t("inst.req.keep")}
        confirmIcon="close"
        confirmVariant="danger"
        loading={busy === "cancel"}
        onConfirm={() =>
          void run(
            "cancel",
            () => api.cancelBloodRequest(r.id, "facility"),
            t("inst.req.cancelledToast", { id: r.id }),
          )
        }
      >
        {t("inst.req.cancelBody")}
      </ConfirmDialog>
      {dialog && typeof dialog === "object" && "confirm" in dialog && (
        <ConfirmDialog
          className={DIALOG}
          open
          onClose={() => setDialog(null)}
          tone={null}
          title={t("inst.req.confirmTitle", { id: dialog.confirm.donorId })}
          confirmLabel={t("inst.req.confirmCta")}
          cancelLabel={t("inst.cancel")}
          loading={busy === "confirm"}
          onConfirm={() =>
            void run(
              "confirm",
              () => api.confirmDonation(dialog.confirm.id),
              t("inst.req.confirmedToast", { id: dialog.confirm.donorId }),
            )
          }
        >
          {t("inst.req.confirmBody")}
        </ConfirmDialog>
      )}
      {dialog && typeof dialog === "object" && "screening" in dialog && (
        <Dialog
          className={DIALOG}
          open
          onClose={() => setDialog(null)}
          tone={null}
          title={t("inst.req.screeningTitle", { id: dialog.screening.donorId })}
          actions={
            <>
              <Button
                variant="secondary"
                size="compact"
                loading={busy === "defer"}
                onClick={() =>
                  void run(
                    "defer",
                    () => api.deferDonor(dialog.screening.id),
                    t("inst.req.deferredToast", { id: dialog.screening.donorId }),
                  )
                }
              >
                {t("inst.req.screeningDeferred")}
              </Button>
              <Button size="compact" icon="check" onClick={() => setDialog({ confirm: dialog.screening })}>
                {t("inst.req.screeningPassed")}
              </Button>
            </>
          }
        >
          {t("inst.req.screeningBody")}
        </Dialog>
      )}
    </>
  );

  if (r.status === "pending_verification") {
    const ready = checks.every(Boolean);
    return (
      <div data-testid="request-detail" className="flex flex-col gap-(--ml-space-16)">
        {header}
        <AlertBanner tone="info" title={t("inst.req.pendingTitle")}>
          {t("inst.req.pendingBody", { time: time(r.createdAt) })}
        </AlertBanner>
        <Section title={t("inst.req.secRequest")}>
          <Defs
            items={[
              [t("inst.req.fGroup"), t("inst.req.fGroupValue", { group })],
              [t("inst.req.fComponent"), component],
              [t("inst.req.fUnits"), formatNumber(r.units, locale)],
              [t("inst.req.fRequiredBy"), dayTime(r.neededBy, now, locale, t)],
              [t("inst.req.fRadius"), t("inst.req.fRadiusValue", { n: r.radiusKm })],
              [t("inst.req.fWard"), r.ward ?? t("inst.req.fWardNone")],
            ]}
          />
        </Section>
        <Section title={t("inst.req.secRequester")}>
          <Defs
            items={[
              [t("inst.req.fPatient"), t("inst.req.fPatientValue", { name: r.requester })],
              [
                t("inst.req.fRelation"),
                r.relation === "Family member" ? t("inst.req.relationFamily") : r.relation,
              ],
              [
                t("inst.req.fContact"),
                t(r.contact === "facility" ? "inst.req.contactFacility" : "inst.req.contactApp"),
              ],
              [t("inst.req.fId"), r.id],
            ]}
          />
        </Section>
        <Section title={t("inst.req.checklist")}>
          <fieldset className="m-0 flex flex-col gap-[10px] border-0 p-0">
            <legend className="sr-only">{t("inst.req.checklist")}</legend>
            {(["inst.req.check1", "inst.req.check2", "inst.req.check3"] as const).map((k, i) => (
              <Checkbox
                key={k}
                label={t(k, { facility: inst?.shortName ?? "" })}
                checked={checks[i]}
                onChange={(e) => setChecks((c) => c.map((v, j) => (j === i ? e.target.checked : v)))}
                aria-describedby={!ready ? "verify-hint" : undefined}
              />
            ))}
          </fieldset>
          <p className="t-s-caption m-0 flex gap-(--ml-space-8) text-(--ml-text-secondary)">
            <Icon name="info" size={14} className="mt-[1px] shrink-0" />
            {t("inst.req.verifyNote", { group, km: r.radiusKm })}
          </p>
          {!ready && (
            <p id="verify-hint" className="t-s-caption m-0 text-(--ml-text-secondary)">
              {t("inst.req.checklistHint")}
            </p>
          )}
        </Section>
        <div className="flex flex-wrap items-center gap-(--ml-space-8)">
          <Button variant="danger" size="compact" icon="close" onClick={() => setDialog("reject")}>
            {t("inst.req.reject")}
          </Button>
          <span className="flex-1" />
          <Button
            variant="secondary"
            size="compact"
            icon="phone"
            onClick={() => onToast(t("inst.req.callWardToast"), "info")}
          >
            {t("inst.req.callWard")}
          </Button>
          <Button size="compact" icon="check" disabled={!ready} onClick={() => setDialog("verify")}>
            {t("inst.req.verify")}
          </Button>
        </div>
        {dialogs}
      </div>
    );
  }

  if (r.status === "rejected" || r.status === "cancelled" || r.status === "expired") {
    const title =
      r.status === "rejected"
        ? t("inst.req.rejectedTitle", { reason: rejectShort(r.reason, t) ?? "" })
        : t(r.status === "cancelled" ? "inst.req.cancelledTitle" : "inst.req.expiredTitle");
    return (
      <div data-testid="request-detail" className="flex flex-col gap-(--ml-space-16)">
        {header}
        <AlertBanner tone="info" title={title}>
          {r.status === "rejected" ? t("inst.req.rejectedBody") : t("inst.req.stoppedBody")}
        </AlertBanner>
        {activity}
        <div className="flex justify-end">
          <Button size="compact" icon="lock" disabled>
            {t("inst.req.closed")}
          </Button>
        </div>
        {dialogs}
      </div>
    );
  }

  // searching (coordinating) or fulfilled
  const stock = state.bloodStock.find(
    (s) =>
      s.institutionId === r.institutionId &&
      s.group === r.group &&
      s.component === (r.component === "unknown" ? "red_cells" : r.component),
  );
  const approved = Math.min(
    p.confirmed,
    state.bloodAdjustments
      .filter((a) => a.kind === "approve" && a.stockId === stock?.id && a.at >= (r.verifiedAt ?? r.createdAt))
      .reduce((n, a) => n + a.units, 0),
  );
  const stats: [string, number, string][] = [
    [t("inst.req.statAccepted"), p.committed + p.confirmed, t("inst.req.statAcceptedMeta")],
    [t("inst.req.statScheduled"), p.scheduled, t("inst.req.statScheduledMeta")],
    [t("inst.req.statCollected"), p.confirmed, t("inst.req.statCollectedMeta")],
    [t("inst.req.statApproved"), approved, t("inst.req.statApprovedMeta")],
  ];
  const caption =
    r.status === "fulfilled"
      ? t("inst.req.progressDone")
      : p.confirmed === 0
        ? t("inst.req.progressNone")
        : t("inst.req.progressSome", { c: p.confirmed, r: r.units - p.confirmed });

  return (
    <div data-testid="request-detail" className="flex flex-col gap-(--ml-space-16)">
      {header}
      <div className="grid grid-cols-2 gap-(--ml-space-8) sm:grid-cols-4">
        {stats.map(([label, n, meta]) => (
          <div
            key={label}
            className="flex min-w-0 flex-col rounded-(--ml-radius-sm) border border-(--ml-border-staff) py-(--ml-space-8) pr-[4px] pl-[10px]"
          >
            <span className="t-s-caption truncate text-(--ml-text-secondary)">{label}</span>
            <span className="t-s-numeric-large text-(--ml-text-primary)">{formatNumber(n, locale)}</span>
            <span className="t-s-caption truncate text-(--ml-text-secondary)">{meta}</span>
          </div>
        ))}
      </div>
      <UnitsProgress
        confirmed={p.confirmed}
        required={r.units}
        label={t("inst.req.progressLabel")}
        caption={caption}
      />
      <Section title={t("inst.req.volunteers")}>
        {responses.length === 0 ? (
          <p className="t-s-table m-0 text-(--ml-text-secondary)">{t("inst.req.volunteersNone")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-(--ml-space-8) p-0">
            {responses.map((x) => (
              <VolunteerCard
                key={x.id}
                x={x}
                canAct={r.status === "searching"}
                busy={busy}
                time={time}
                onSchedule={() => {
                  const at = Math.ceil((now + 60 * 60_000) / (15 * 60_000)) * 15 * 60_000;
                  void run(
                    "schedule-" + x.id,
                    () => api.scheduleDonor(x.id, at),
                    t("inst.req.scheduledToast", { id: x.donorId, time: time(at) }),
                  );
                }}
                onDefer={() =>
                  void run(
                    "defer-" + x.id,
                    () => api.deferDonor(x.id),
                    t("inst.req.deferredToast", { id: x.donorId }),
                  )
                }
                onScreening={() => setDialog({ screening: x })}
                onConfirm={() => setDialog({ confirm: x })}
              />
            ))}
          </ul>
        )}
      </Section>
      {activity}
      <p className="t-s-caption m-0 flex gap-(--ml-space-8) text-(--ml-text-secondary)">
        <Icon name="info" size={14} className="mt-[1px] shrink-0" />
        {t("inst.req.donationNote")}
      </p>
      {r.status === "searching" ? (
        <div className="flex flex-wrap items-center gap-(--ml-space-8)">
          <Button variant="quiet" size="compact" className="mr-auto" onClick={() => setDialog("cancel")}>
            {t("inst.req.cancelRequest")}
          </Button>
          {nextRadius && (
            <Button
              variant="secondary"
              size="compact"
              icon="route"
              loading={busy === "expand"}
              onClick={() =>
                void run(
                  "expand",
                  () => api.expandRadius(r.id, nextRadius),
                  t("inst.req.expandedToast", { n: nextRadius }),
                )
              }
            >
              {t("inst.req.expand", { n: nextRadius })}
            </Button>
          )}
          <Button size="compact" icon="lock" disabled>
            {t("inst.req.closeNeeds", { n: r.units })}
          </Button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-(--ml-space-8)">
          <ButtonLink href="/institution/inventory/" variant="secondary" size="compact" icon="inventory">
            {t("inst.req.viewInventory")}
          </ButtonLink>
          <Button size="compact" icon="lock" disabled>
            {t("inst.req.closed")}
          </Button>
        </div>
      )}
      {dialogs}
    </div>
  );
}

function VolunteerCard({
  x,
  canAct,
  busy,
  time,
  onSchedule,
  onDefer,
  onScreening,
  onConfirm,
}: {
  x: DonorResponse;
  canAct: boolean;
  busy: string | null;
  time: (ts: number | undefined) => string;
  onSchedule: () => void;
  onDefer: () => void;
  onScreening: () => void;
  onConfirm: () => void;
}) {
  const t = useT();
  const [menu, setMenu] = useState(false);
  const parts: string[] = [];
  if (x.status === "declined") parts.push(t("inst.req.vDeclined", { time: time(x.respondedAt) }));
  else if (x.status === "withdrawn") parts.push(t("inst.req.vWithdrawn", { time: time(x.updatedAt) }));
  else {
    parts.push(t("inst.req.vAccepted", { time: time(x.respondedAt) }));
    if (x.appointmentAt && x.status === "scheduled")
      parts.push(t("inst.req.vAppointment", { time: time(x.appointmentAt) }));
    if (x.status === "donated") parts.push(t("inst.req.vDonated", { time: time(x.donatedAt) }));
    if (x.status === "deferred") parts.push(t("inst.req.vDeferred", { time: time(x.updatedAt) }));
    if (x.status === "released") parts.push(t("inst.req.vReleased", { time: time(x.updatedAt) }));
  }
  const badge = {
    accepted: { tone: "brand", key: "inst.req.rAccepted" },
    scheduled: { tone: "info", key: "inst.req.rScheduled" },
    donated: { tone: "success", key: "inst.req.rDonated" },
    deferred: { tone: "warning", key: "inst.req.rDeferred" },
    declined: { tone: "neutral", key: "inst.req.rDeclined" },
    withdrawn: { tone: "neutral", key: "inst.req.rWithdrawn" },
    released: { tone: "neutral", key: "inst.req.rReleased" },
  } as const;
  const b = badge[x.status];
  const committed = x.status === "accepted" || x.status === "scheduled";
  return (
    <li
      data-testid={`volunteer-${x.donorId}`}
      className="flex flex-col gap-(--ml-space-12) rounded-(--ml-radius-md) border border-(--ml-border-staff) p-(--ml-space-12)"
    >
      <div className="flex items-start gap-(--ml-space-12)">
        <span
          aria-hidden
          className="t-s-label flex size-[36px] shrink-0 items-center justify-center rounded-full bg-(--ml-bg-muted) text-(--ml-text-secondary)"
        >
          D•
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="t-s-table-strong text-(--ml-text-primary)">
            {t("inst.req.volunteer", { id: x.donorId })}
          </span>
          <span className="t-s-table text-(--ml-text-secondary)">{parts.join(" · ")}</span>
        </span>
        <StatusBadge tone={b.tone}>{t(b.key)}</StatusBadge>
      </div>
      {canAct && committed && (
        <div className="flex flex-wrap items-center justify-end gap-(--ml-space-8)">
          <div className="relative">
            <IconButton
              icon="more"
              label={t("inst.req.vMore", { id: x.donorId })}
              variant="outline"
              size="compact"
              aria-haspopup="menu"
              aria-expanded={menu}
              onClick={() => setMenu((m) => !m)}
            />
            {menu && (
              <div
                role="menu"
                className="shadow-ml-2 absolute right-0 bottom-[38px] z-20 flex min-w-[180px] flex-col rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base) py-(--ml-space-4)"
              >
                <button
                  role="menuitem"
                  type="button"
                  className="t-s-table cursor-pointer px-(--ml-space-12) py-(--ml-space-8) text-left text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)"
                  onClick={() => {
                    setMenu(false);
                    onDefer();
                  }}
                >
                  {t("inst.req.defer")}
                </button>
              </div>
            )}
          </div>
          {x.status === "accepted" ? (
            <Button
              variant="secondary"
              size="compact"
              icon="calendar"
              loading={busy === "schedule-" + x.id}
              onClick={onSchedule}
            >
              {t("inst.req.schedule")}
            </Button>
          ) : (
            <Button variant="secondary" size="compact" icon="edit" onClick={onScreening}>
              {t("inst.req.recordScreening")}
            </Button>
          )}
          <Button size="compact" icon="check" onClick={onConfirm}>
            {t("inst.req.confirmDonation")}
          </Button>
        </div>
      )}
    </li>
  );
}
