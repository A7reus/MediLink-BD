"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { StaffPage } from "@/components/shell/Page";
import { Icon } from "@/components/icons/Icon";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Table, TableCell, TableHeaderCell } from "@/components/ui/DataDisplay";
import { DemoTag } from "@/components/ui/DemoTag";
import { Dialog } from "@/components/ui/Dialog";
import { Field } from "@/components/ui/Field";
import { useFlashOnChange, useListPresence } from "@/components/ui/motion";
import { RadioGroup } from "@/components/ui/Radio";
import { Skeleton } from "@/components/ui/Skeleton";
import { Tabs } from "@/components/ui/Tabs";
import { Timeline, type TimelineStatus } from "@/components/ui/Timeline";
import { Toast, ToastRegion } from "@/components/ui/Toast";
import { formatBDT } from "@/domain/core";
import { canTransition, type OrderAction, orderTotal } from "@/domain/medicine/orders";
import { expiryEnd, isSellable, stockLevel } from "@/domain/medicine/stock";
import type { DemoState, Order, OrderStatus } from "@/domain/types";
import { MY_PHARMACY_ID } from "@/mock/seed";
import { formatNumber, localizeDigits, type MessageKey, useLocale, useT } from "@/i18n";
import { medicineName, quantityLabel, unitLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import { FilterSelect, HintRow, slotLabel, timeLabel, useFlash } from "../shared";
import {
  ageLabel,
  courierRefFor,
  deliveryEta,
  eventAt,
  maskName,
  type MethodFilter,
  pickupSlot,
  queue,
  type QueueTab,
  shortName,
  tabCounts,
} from "./orders-model";

const TABS: QueueTab[] = ["open", "rx", "ready", "completed", "cancelled"];
const STATUS_TONE: Record<OrderStatus, BadgeTone> = {
  reserved: "info",
  rx_review: "warning",
  accepted: "neutral",
  ready: "info",
  dispatched: "warning",
  completed: "success",
  cancelled: "neutral",
  rejected: "neutral",
  expired: "neutral",
};
const shortProduct = (name: string) => name.replace(/\s+\d.*$/, "");

/** P04 Online orders — 31:2477 reserved · 31:2871 accepted · 31:3221 dispatched · 31:3566 completed · 31:3681 reject. */
export function OrdersScreen() {
  const t = useT();
  const locale = useLocale();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow(30_000);
  const params = useSearchParams();
  const router = useRouter();
  const [tab, setTab] = useState<QueueTab>("open");
  const [method, setMethod] = useState<MethodFilter>("all");
  const [q, setQ] = useState("");

  const counts = tabCounts(state, MY_PHARMACY_ID);
  const list = useMemo(
    () => queue(state, MY_PHARMACY_ID, { tab, method, q, now }),
    [state, tab, method, q, now],
  );
  // Orders leaving / entering a queue after an action animate; tab, method or search switches don't.
  const filterKey = `${tab}|${method}|${q}`;
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  const filterChanged = filterKey !== lastFilterKey;
  if (filterChanged) setLastFilterKey(filterKey);
  const rows = useListPresence(list, (o) => o.id, { enabled: hydrated && !filterChanged });
  const paramId = params.get("id");
  const selected =
    (paramId ? state.orders.find((o) => o.id === paramId && o.pharmacyId === MY_PHARMACY_ID) : list[0]) ??
    null;

  return (
    <StaffPage className="gap-0 p-0 sm:p-0 xl:flex-row max-sm:[&_button]:min-h-[44px] max-sm:[&_button]:min-w-[44px] max-sm:[&_select]:min-h-[44px]">
      <section
        data-testid="screen-pharmacy-orders"
        className="flex min-w-0 flex-1 flex-col gap-(--ml-space-12) p-(--ml-space-16) sm:px-(--ml-space-20)"
      >
        <h2 className="sr-only">{t("staff.onlineOrders")}</h2>
        <div className="flex flex-wrap items-center gap-(--ml-space-8)">
          <Field
            fieldType="search"
            label={t("ord.searchLabel")}
            hideLabel
            placeholder={t("ord.searchPlaceholder")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="w-full sm:w-[300px] [&_input]:text-[14px] sm:[&>div]:h-[36px]"
          />
          <FilterSelect
            label={t("ord.methodLabel")}
            display={t("ord.method", {
              value: method === "all" ? t("ord.method.all") : t(`ord.method.${method}`),
            })}
            value={method}
            options={(["all", "courier", "pickup"] as const).map((m) => ({
              value: m,
              label: t(`ord.method.${m}`),
            }))}
            onChange={setMethod}
          />
          <span className="flex-1" />
          <DemoTag label={t("ord.demoOrders").toUpperCase()} />
        </div>

        <Tabs
          aria-label={t("ord.tabsLabel")}
          idBase="ord"
          value={tab}
          onChange={setTab}
          className="border-b border-(--ml-border-staff)"
          items={TABS.map((k) => ({
            value: k,
            label: t(`ord.tab.${k}` as MessageKey),
            count: hydrated ? formatNumber(counts[k], locale) : "–",
          }))}
        />

        <div
          role="tabpanel"
          id={`ord-panel-${tab}`}
          aria-labelledby={`ord-tab-${tab}`}
          className="overflow-hidden rounded-(--ml-radius-md) border border-(--ml-border-staff) bg-(--ml-bg-base)"
        >
          <Table caption={t("ord.tableCaption")}>
            <thead>
              <tr>
                <TableHeaderCell>{t("ord.col.order")}</TableHeaderCell>
                <TableHeaderCell className="w-[150px]">{t("ord.col.items")}</TableHeaderCell>
                <TableHeaderCell className="w-[96px]">{t("ord.col.method")}</TableHeaderCell>
                <TableHeaderCell className="w-[130px]">{t("ord.col.status")}</TableHeaderCell>
                <TableHeaderCell align="right" className="w-[64px]">
                  {t("ord.col.age")}
                </TableHeaderCell>
              </tr>
            </thead>
            <tbody>
              {!hydrated &&
                Array.from({ length: 4 }, (_, i) => (
                  <tr key={i}>
                    <td
                      colSpan={5}
                      className="h-[48px] border-b border-(--ml-border-staff) px-(--ml-space-12)"
                    >
                      <Skeleton className="h-[16px] w-full" />
                    </td>
                  </tr>
                ))}
              {hydrated &&
                rows.map(({ key, item: o, props }) => {
                  const v = state.variants.find((x) => x.id === o.items[0]?.variantId);
                  const isSel = o.id === selected?.id;
                  return (
                    <tr
                      key={key}
                      {...props}
                      data-testid={props["data-list-motion"] === "exit" ? undefined : `order-row-${o.id}`}
                      onClick={() => router.push(`/pharmacy/orders/?id=${o.id}`, { scroll: false })}
                      className={cx(
                        "cursor-pointer [&>*]:h-[48px]",
                        isSel ? "bg-(--ml-bg-brand-faint)" : "hover:bg-(--ml-bg-staff-subtle)",
                      )}
                    >
                      <TableCell rowHeader kind="strong">
                        <Link
                          href={`/pharmacy/orders/?id=${o.id}`}
                          scroll={false}
                          aria-current={isSel ? "true" : undefined}
                          className="text-(--ml-text-primary) hover:underline max-sm:inline-flex max-sm:min-h-[44px] max-sm:items-center"
                        >
                          {o.id}
                        </Link>
                      </TableCell>
                      <TableCell>
                        {t("ord.items", {
                          name: v ? shortProduct(medicineName(v, locale)) : "",
                          qty: formatNumber(o.items[0]?.qty ?? 0, locale),
                        })}
                      </TableCell>
                      <TableCell>{t(`ord.method.${o.fulfilment}`)}</TableCell>
                      <TableCell>
                        <Badge tone={STATUS_TONE[o.status]} showIcon={false}>
                          {t(`ord.st.${o.status}` as MessageKey)}
                        </Badge>
                      </TableCell>
                      <TableCell kind="numeric" className="text-(--ml-text-secondary)">
                        {localizeDigits(ageLabel(o.placedAt, now), locale)}
                      </TableCell>
                    </tr>
                  );
                })}
              {hydrated && list.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="t-s-table px-(--ml-space-12) py-(--ml-space-24) text-center text-(--ml-text-secondary)"
                  >
                    {t("ord.empty")}
                  </td>
                </tr>
              )}
            </tbody>
          </Table>
        </div>
        <HintRow icon="info" tone="muted" className="bg-transparent px-0">
          {t("ord.note")}
        </HintRow>
      </section>

      <aside
        aria-label={selected ? selected.id : t("ord.selectPrompt")}
        className="flex w-full flex-col border-t border-(--ml-border-staff) bg-(--ml-bg-base) xl:w-[520px] xl:shrink-0 xl:border-t-0 xl:border-l"
      >
        {!hydrated ? (
          <div className="p-(--ml-space-24)">
            <Skeleton className="h-[120px] w-full" />
          </div>
        ) : selected ? (
          <OrderDetail key={selected.id} order={selected} state={state} now={now} />
        ) : (
          <p className="t-s-table m-0 p-(--ml-space-24) text-(--ml-text-secondary)">
            {paramId ? t("ord.notFound", { id: paramId }) : t("ord.selectPrompt")}
          </p>
        )}
      </aside>
    </StaffPage>
  );
}

type PendingAction = OrderAction["type"] | null;

function OrderDetail({ order: o, state, now }: { order: Order; state: DemoState; now: number }) {
  const t = useT();
  const locale = useLocale();
  const api = useApi();
  const router = useRouter();
  const [busy, setBusy] = useState<PendingAction>(null);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useFlash();
  const [rejectOpen, setRejectOpen] = useState(false);

  const item = o.items[0];
  const v = state.variants.find((x) => x.id === item.variantId)!;
  const qtyText = quantityLabel(item.qty, v.unit, locale);
  const owner = shortName(state.account.owner);
  const total = orderTotal(o);
  const fee = formatBDT(o.courierFee);
  const ref = o.courierRef ?? courierRefFor(o.id);
  const fefo = state.batches
    .filter((b) => b.pharmacyId === o.pharmacyId && b.variantId === v.id && isSellable(b, now))
    .sort((a, b) => (expiryEnd(a.expiry) ?? Infinity) - (expiryEnd(b.expiry) ?? Infinity))[0];
  const level = stockLevel(state, o.pharmacyId, v.id, now);
  const n = (x: number) => formatNumber(x, locale);
  const time = (ts?: number) => (ts ? timeLabel(ts, locale) : t("ord.tl.pending"));
  const acceptedAt = eventAt(o, "accepted");
  const dispatchedAt = eventAt(o, "dispatched");
  const completedAt = eventAt(o, "completed");
  const readyAt = eventAt(o, "ready");
  const isToday = new Date(o.placedAt).toDateString() === new Date(now).toDateString();
  const day = isToday
    ? t("ord.today")
    : new Date(o.placedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short" });
  const patient = o.customer === "me" ? maskName(state.profile.name) : o.customer.masked;
  const phone = o.customer === "me" ? state.profile.phone : o.customer.contact.replace(/^Via app · /, "");
  const failed = o.status === "rejected" || o.status === "cancelled" || o.status === "expired";

  const statusFlash = useFlashOnChange(o.status);
  // One action at a time: a double click or a second key press can't send it twice.
  const inFlight = useRef(false);
  const run = async (action: OrderAction) => {
    if (inFlight.current) return false;
    inFlight.current = true;
    setBusy(action.type);
    setError(null);
    const res = await api.transitionOrder(o.id, action);
    inFlight.current = false;
    setBusy(null);
    if (!res.ok) {
      setError(res.error.message);
      return false;
    }
    setToast(t(`ord.done.${action.type}` as MessageKey, { id: o.id, ref: courierRefFor(o.id) }));
    return true;
  };

  // ---------------------------------------------------------------- timeline
  type Step = { status: TimelineStatus; title: string; time?: string };
  const steps: Step[] = [
    {
      status: o.status === "reserved" ? "current" : "done",
      title: t("ord.tl.reserved", { qty: qtyText }),
      time: time(o.placedAt),
    },
  ];
  if (o.rx.required) {
    steps.push(
      o.rx.status === "approved"
        ? { status: "done", title: t("ord.tl.rxApproved", { owner }), time: time(acceptedAt) }
        : o.status === "rx_review"
          ? { status: "current", title: t("ord.tl.rxReview"), time: o.rx.document }
          : { status: "upcoming", title: t("ord.tl.rxReview"), time: t("ord.tl.pending") },
    );
  }
  if (!o.rx.required || o.rx.status !== "approved") {
    steps.push(
      acceptedAt
        ? { status: "done", title: t("ord.tl.accepted", { owner }), time: time(acceptedAt) }
        : { status: "upcoming", title: t("ord.tl.accept"), time: t("ord.tl.pending") },
    );
  }
  if (o.fulfilment === "courier") {
    steps.push(
      dispatchedAt
        ? { status: "done", title: t("ord.tl.dispatched", { ref }), time: time(dispatchedAt) }
        : o.status === "accepted"
          ? {
              status: "current",
              title: t("ord.tl.pack"),
              time: t("ord.tl.pickupSlot", { slot: slotLabel(pickupSlot(acceptedAt ?? now), locale) }),
            }
          : { status: "upcoming", title: t("ord.tl.dispatchVia"), time: t("ord.tl.pending") },
    );
  } else {
    steps.push(
      readyAt
        ? { status: "done", title: t("ord.tl.ready"), time: time(readyAt) }
        : o.status === "accepted"
          ? { status: "current", title: t("ord.tl.markReady"), time: t("ord.tl.pending") }
          : { status: "upcoming", title: t("ord.tl.markReady"), time: t("ord.tl.pending") },
    );
  }
  steps.push(
    completedAt
      ? { status: "done", title: t("ord.tl.completed", { total: formatBDT(total) }), time: time(completedAt) }
      : o.status === "dispatched"
        ? {
            status: "current",
            title: t("ord.tl.deliver"),
            time: t("ord.tl.eta", { slot: slotLabel(deliveryEta(dispatchedAt ?? now), locale) }),
          }
        : o.status === "ready"
          ? { status: "current", title: t("ord.tl.collect"), time: t("ord.tl.pending") }
          : { status: "upcoming", title: t("ord.tl.complete"), time: t("ord.tl.pending") },
  );
  const shownSteps: Step[] = failed
    ? [
        ...steps.filter((s) => s.status === "done"),
        {
          status: "failed",
          title:
            o.status === "rejected"
              ? t("ord.tl.rejected", { reason: o.reason ?? "" })
              : t(o.status === "cancelled" ? "ord.tl.cancelled" : "ord.tl.expired"),
          time: time(o.timeline[o.timeline.length - 1]?.at),
        },
      ]
    : steps;

  // ---------------------------------------------------------------- hint
  let hint: string;
  if (o.status === "reserved") hint = t("ord.hint.reserved");
  else if (o.status === "rx_review") hint = t("ord.hint.rx");
  else if (o.status === "accepted")
    hint = t(o.fulfilment === "courier" ? "ord.hint.acceptedCourier" : "ord.hint.acceptedPickup");
  else if (o.status === "ready" || o.status === "dispatched")
    hint = t("ord.hint.toComplete", { qty: qtyText });
  else if (o.status === "completed")
    hint = t("ord.hint.completed", {
      from: n(level.onHand + item.qty),
      to: n(level.onHand),
      rFrom: n(level.reserved + item.qty),
      rTo: n(level.reserved),
      available: n(level.available),
    });
  else hint = t("ord.hint.released", { qty: qtyText });

  // ---------------------------------------------------------------- courier / pickup card
  let deliveryLine: string;
  if (o.fulfilment === "courier") {
    deliveryLine =
      o.status === "completed"
        ? t("ord.courierDelivered", { ref, fee, time: time(completedAt) })
        : o.status === "dispatched"
          ? t("ord.courierTransit", { ref, fee })
          : o.status === "accepted"
            ? t("ord.courierBooked", { ref, fee, slot: slotLabel(pickupSlot(acceptedAt ?? now), locale) })
            : failed
              ? t("ord.courierNone")
              : t("ord.courierPending");
  } else {
    deliveryLine =
      o.status === "completed"
        ? t("ord.pickupDone", { time: time(completedAt) })
        : o.status === "ready"
          ? t("ord.pickupReady", { time: time(o.holdExpiresAt) })
          : t("ord.pickupHold", { time: time(o.holdExpiresAt) });
  }

  const actionButtons = () => {
    const b = (action: OrderAction["type"]) => busy === action;
    const anyBusy = busy !== null;
    if (canTransition(o, "accept") || canTransition(o, "approve_rx")) {
      const rx = o.status === "rx_review";
      return (
        <>
          <Button
            variant="danger"
            size="compact"
            icon="close"
            disabled={anyBusy}
            onClick={() => setRejectOpen(true)}
          >
            {t(rx ? "ord.rejectRx" : "ord.reject")}
          </Button>
          <Button
            size="compact"
            icon="check"
            loading={b(rx ? "approve_rx" : "accept")}
            disabled={anyBusy && !b(rx ? "approve_rx" : "accept")}
            onClick={() => run({ type: rx ? "approve_rx" : "accept" })}
          >
            {t(rx ? "ord.approveRx" : "ord.accept")}
          </Button>
        </>
      );
    }
    if (o.status === "accepted") {
      const next = o.fulfilment === "courier" ? "dispatch" : "ready";
      return (
        <>
          <Button
            variant="secondary"
            size="compact"
            icon="close"
            disabled={anyBusy}
            onClick={() => setRejectOpen(true)}
          >
            {t("ord.cancelRelease")}
          </Button>
          <Button
            size="compact"
            icon={next === "dispatch" ? "delivery" : "pickup"}
            loading={b(next)}
            disabled={anyBusy && !b(next)}
            onClick={() => run({ type: next })}
          >
            {t(next === "dispatch" ? "ord.dispatch" : "ord.ready")}
          </Button>
        </>
      );
    }
    if (canTransition(o, "complete")) {
      return (
        <Button size="compact" icon="check" loading={b("complete")} onClick={() => run({ type: "complete" })}>
          {t("ord.complete")}
        </Button>
      );
    }
    return (
      <ButtonLink
        href={`/pharmacy/inventory/?q=${encodeURIComponent(v.generic)}`}
        variant="secondary"
        size="compact"
        icon="inventory"
      >
        {t("ord.viewInventory")}
      </ButtonLink>
    );
  };

  return (
    <div
      data-testid="order-detail"
      className="flex min-h-full flex-1 flex-col gap-(--ml-space-16) px-(--ml-space-24) py-(--ml-space-20)"
    >
      <div className="flex items-start gap-(--ml-space-12)">
        <div className="flex min-w-0 flex-1 flex-col">
          <h3 className="t-s-page-title m-0 text-(--ml-text-primary)">{o.id}</h3>
          <p className="t-s-caption m-0 mt-[2px] text-(--ml-text-secondary)">
            {t("ord.placed", { day, time: time(o.placedAt) })}
          </p>
        </div>
        <span className="mt-[4px] rounded-(--ml-radius-xs)" {...statusFlash}>
          <Badge tone={STATUS_TONE[o.status]} showIcon={false}>
            <span data-testid="detail-status" aria-live="polite">
              {t(`ord.st.${o.status}` as MessageKey)}
            </span>
          </Badge>
        </span>
      </div>

      <dl className="m-0 grid grid-cols-3 gap-(--ml-space-16)">
        {(
          [
            ["ord.patient", patient],
            ["ord.contact", t("ord.contactValue", { phone })],
            ["ord.payment", t(o.payment === "cod" ? "ord.pay.cod" : "ord.pay.wallet")],
          ] as const
        ).map(([k, val]) => (
          <div key={k} className="flex min-w-0 flex-col gap-[2px]">
            <dt className="t-s-caption text-(--ml-text-secondary)">{t(k)}</dt>
            <dd className="t-s-table-strong m-0 text-(--ml-text-primary)">{val}</dd>
          </div>
        ))}
      </dl>

      <div className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-(--ml-border-staff) p-(--ml-space-12)">
        <div className="flex items-baseline justify-between gap-(--ml-space-12)">
          <span className="t-s-table-strong text-(--ml-text-primary)">
            {t("ord.line", {
              name: medicineName(v, locale),
              unit: unitLabel(v.unit, 1, locale),
              batch: fefo?.batchNo ?? "—",
            })}
          </span>
          <span className="t-s-numeric whitespace-nowrap text-(--ml-text-secondary)">
            {n(item.qty)} × {formatBDT(item.unitPrice)}{" "}
            <span className="text-(--ml-text-primary)">{formatBDT(item.qty * item.unitPrice)}</span>
          </span>
        </div>
        {o.fulfilment === "courier" && (
          <div className="t-s-table flex justify-between text-(--ml-text-secondary)">
            <span>{t("ord.courierMock")}</span>
            <span className="t-s-numeric text-(--ml-text-primary)">{fee}</span>
          </div>
        )}
        <div className="t-s-table flex justify-between text-(--ml-text-secondary)">
          <span>{t("ord.total")}</span>
          <span className="t-s-numeric text-(--ml-text-primary)">{formatBDT(total)}</span>
        </div>
      </div>

      {o.rx.required ? (
        <div className="flex gap-(--ml-space-12) rounded-(--ml-radius-md) bg-(--ml-bg-staff) p-(--ml-space-12)">
          <div
            aria-hidden
            className="relative flex h-[72px] w-[56px] shrink-0 items-center justify-center overflow-hidden rounded-(--ml-radius-sm) border border-(--ml-border-default) bg-(--ml-bg-base)"
          >
            <Icon name="prescription" size={22} className="text-(--ml-icon-secondary)" />
            <span className="t-s-caption absolute -rotate-30 font-semibold text-(--ml-status-critical-fg)/70">
              {t("ord.rxSample")}
            </span>
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="t-s-table-strong text-(--ml-text-primary)">
              {t("ord.rxTitle", {
                status: t(`ord.rx.${o.rx.status === "not_required" ? "pending" : o.rx.status}` as MessageKey),
              })}
            </span>
            <span className="t-s-caption text-(--ml-text-secondary)">{o.rx.document}</span>
            <span className="t-s-caption text-(--ml-text-secondary)">{t("ord.rxSampleNote")}</span>
          </div>
        </div>
      ) : (
        <p className="t-s-table m-0 flex items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) bg-(--ml-bg-staff) px-[10px] py-(--ml-space-8) text-(--ml-text-primary)">
          <Icon name="prescription" size={16} className="text-(--ml-icon-secondary)" />
          {t("ord.rxNotRequired")}
        </p>
      )}

      <div className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-sm) border border-(--ml-border-staff) p-(--ml-space-12)">
        <span className="t-s-table-strong flex items-center gap-(--ml-space-8) text-(--ml-text-primary)">
          <Icon
            name={o.fulfilment === "courier" ? "delivery" : "pickup"}
            size={16}
            className="text-(--ml-icon-brand)"
          />
          {t(o.fulfilment === "courier" ? "ord.courierTitle" : "ord.pickupTitle")}
        </span>
        {o.address && (
          <span className="t-s-caption text-(--ml-text-secondary)">
            {t("ord.addressDemo", { line: o.customer === "me" ? state.profile.address : o.address.line })}
          </span>
        )}
        <span data-testid="delivery-line" className="t-s-caption text-(--ml-text-secondary)">
          {deliveryLine}
        </span>
      </div>

      <section aria-labelledby={`tl-${o.id}`} className="flex flex-col gap-(--ml-space-8)">
        <h4 id={`tl-${o.id}`} className="t-s-table-header m-0 text-(--ml-text-secondary)">
          {t("ord.statusHeading")}
        </h4>
        <Timeline steps={shownSteps} />
      </section>

      <HintRow>{hint}</HintRow>
      {error && (
        <p role="alert" className="t-s-table m-0 text-(--ml-status-critical-fg)">
          {error}
        </p>
      )}

      <div className="mt-auto flex flex-wrap justify-end gap-(--ml-space-8) pt-(--ml-space-16)">
        {actionButtons()}
      </div>

      <RejectDialog
        open={rejectOpen}
        order={o}
        unitText={unitLabel(v.unit, item.qty, locale)}
        busy={busy === "reject" || busy === "reject_rx"}
        onClose={() => setRejectOpen(false)}
        onConfirm={async (reason) => {
          const ok = await run(
            o.status === "rx_review" ? { type: "reject_rx", reason } : { type: "reject", reason },
          );
          if (ok) {
            setRejectOpen(false);
            router.replace(`/pharmacy/orders/?id=${o.id}`, { scroll: false });
          }
        }}
      />
      {toast && (
        <ToastRegion className="lg:bottom-[88px]">
          <Toast tone="success" actionLabel={t("inv.sale.dismiss")} onAction={() => setToast(null)}>
            {toast}
          </Toast>
        </ToastRegion>
      )}
    </div>
  );
}

const REASONS = ["stock", "address", "closing", "other"] as const;
const RX_REASONS = ["rxUnclear", "rxMismatch", "other"] as const;

function RejectDialog({
  open,
  order,
  unitText,
  busy,
  onClose,
  onConfirm,
}: {
  open: boolean;
  order: Order;
  unitText: string;
  busy: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const rx = order.status === "rx_review";
  const options = rx ? RX_REASONS : REASONS;
  const [choice, setChoice] = useState<string>(options[0]);
  const [other, setOther] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const keepRef = useRef<HTMLButtonElement>(null);
  const confirm = () => {
    const reason = choice === "other" ? other.trim() : t(`ord.reason.${choice}` as MessageKey);
    if (!reason) return setErr(t("ord.otherError"));
    onConfirm(reason);
  };
  return (
    <Dialog
      open={open}
      onClose={onClose}
      tone={null}
      role="alertdialog"
      title={t("ord.rejectTitle", { id: order.id })}
      initialFocusRef={keepRef}
      className="w-[460px]"
      actions={
        <>
          <Button ref={keepRef} variant="secondary" size="compact" onClick={onClose}>
            {t("ord.keep")}
          </Button>
          <Button variant="danger" size="compact" icon="close" loading={busy} onClick={confirm}>
            {t("ord.rejectConfirm")}
          </Button>
        </>
      }
    >
      <p className="t-s-table m-0">
        {t("ord.rejectBody", {
          count: formatNumber(order.items[0]?.qty ?? 0, locale),
          unit: unitText,
        })}
      </p>
      <RadioGroup
        name={`reject-${order.id}`}
        legend={<span className="t-s-caption text-(--ml-text-secondary)">{t("ord.reasonLegend")}</span>}
        className="mt-(--ml-space-16) flex flex-col gap-(--ml-space-8) text-(--ml-text-primary)"
        options={options.map((o) => ({ value: o, label: t(`ord.reason.${o}` as MessageKey) }))}
        value={choice}
        onChange={(v) => {
          setChoice(v);
          setErr(null);
        }}
      />
      {choice === "other" && (
        <Field
          label={t("ord.otherLabel")}
          value={other}
          error={err ?? undefined}
          onChange={(e) => {
            setOther(e.target.value);
            setErr(null);
          }}
          className="mt-(--ml-space-8)"
        />
      )}
    </Dialog>
  );
}
