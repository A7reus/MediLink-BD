"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/icons/Icon";
import { PatientPage, PatientPageHeader } from "@/components/shell/Page";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog, Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { useFlashOnChange, useListPresence } from "@/components/ui/motion";
import { TimelineStep } from "@/components/ui/Timeline";
import { Toast, ToastRegion, type ToastTone } from "@/components/ui/Toast";
import { canTransition, myOrders, orderBucket, orderTotal, type OrderBucket } from "@/domain/medicine/orders";
import type { Order } from "@/domain/types";
import { formatNumber, useLocale, useT, type Locale, type MessageKey, type TFunction } from "@/i18n";
import { areaShortLabel, dayTimeLabel, timeLabel, unitLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useMediaQuery, WEB_QUERY } from "@/lib/use-media-query";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import {
  checkoutHref,
  MAP_RADIUS,
  ordersHref,
  pharmacyHref,
  resultsHref,
  searchHref,
  type OrdersTab,
} from "../routes";
import { clearOrdersFlash, peekOrdersFlash } from "./flash";
import {
  demoPhoneSuffix,
  eventAt,
  etaWindow,
  methodLabel,
  money,
  orderContext,
  orderName,
  orderQty,
  orderSteps,
  paymentLine,
  pharmacyShort,
  pickupCode,
  STATUS_TONE,
  stepKey,
  type Step,
  type OrderContext,
  type ViewOpts,
} from "./order-view";

const TABS: OrdersTab[] = ["active", "completed", "cancelled"];
const TAB_LABEL: Record<OrdersTab, MessageKey> = {
  active: "orders.tabActive",
  completed: "orders.tabCompleted",
  cancelled: "orders.tabCancelled",
};
const TOAST_MS = 10_000;
/** Patient-sized hit area (≥ 44 px) around the 34 px compact buttons used inside order cards. */
const HIT = "relative after:absolute after:inset-x-0 after:-inset-y-[5px] after:content-['']";

type ToastState = { tone: ToastTone; text: string; action?: { label: string; run: () => void } };
type DialogState = { kind: "cancel" | "contact" | "courier" | "help"; orderId: string } | null;

const parseTab = (raw: string | null): OrdersTab | null =>
  raw && (TABS as string[]).includes(raw) ? (raw as OrdersTab) : null;

/**
 * U06 Orders — mobile list/tracking 28:4569 (reserved), 28:4696 (dispatched), 28:4789 (cancelled,
 * hold released), 28:4891 (empty), 39:5309 (completed), 35:1354 (prescription rejected); web split
 * view 28:5164 (reserved) / 28:5424 (completed). URL `?id=<orderId>[&tab=…]` (see `../routes.ts`).
 * Status, timeline and holds come from the shared store, so pharmacy-portal transitions and other
 * tabs update this screen live (announced politely).
 */
export function OrdersScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow(15_000);
  const web = useMediaQuery(WEB_QUERY);
  const api = useApi();

  const id = params.get("id");
  const tabParam = parseTab(params.get("tab"));
  const mine = useMemo(() => myOrders(state), [state]);
  const focus = id ? (mine.find((o) => o.id === id) ?? null) : null;

  const [toast, setToast] = useState<ToastState | null>(() => {
    const flash = peekOrdersFlash(id);
    if (!flash) return null;
    return { tone: flash.kind === "placed" ? "success" : "info", text: "", action: undefined };
  });
  const [flashKind] = useState(() => peekOrdersFlash(id)?.kind ?? null);
  const [dialog, setDialog] = useState<DialogState>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [announcement, setAnnouncement] = useState("");
  const [localChange, setLocalChange] = useState<string | null>(null);
  const [seen, setSeen] = useState<Record<string, Order["status"]> | null>(null);

  useEffect(() => clearOrdersFlash(), []);
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Live status: announce changes made elsewhere (pharmacy portal, another tab, hold expiry).
  if (hydrated) {
    const current = Object.fromEntries(mine.map((o) => [o.id, o.status]));
    if (seen === null) setSeen(current);
    else if (mine.some((o) => seen[o.id] !== o.status)) {
      const changed = mine.filter((o) => seen[o.id] && seen[o.id] !== o.status && o.id !== localChange);
      if (changed.length)
        setAnnouncement(
          changed
            .map((o) =>
              t("orders.announce", { id: o.id, status: t(`orders.status.${o.status}` as MessageKey) }),
            )
            .join(" "),
        );
      setSeen(current);
      if (localChange) setLocalChange(null);
    }
  }

  const ctxOf = (o: Order) => orderContext(state, o);
  const opts: ViewOpts = { t, locale, now, web };

  // The placed toast text needs the order (available after hydration).
  const toastView: ToastState | null =
    toast && flashKind && !toast.text && focus
      ? flashKind === "placed"
        ? {
            tone: "success",
            text: t(focus.rx.required ? "orders.toastReview" : "orders.toastPlaced", {
              qty: orderQty(ctxOf(focus), locale),
              pharmacy: pharmacyShort(ctxOf(focus)),
            }),
            action: { label: t("orders.toastView"), run: () => focusCard(focus.id) },
          }
        : { tone: "info", text: t("orders.toastExisting") }
      : toast && toast.text
        ? toast
        : null;

  async function confirmCancel(orderId: string) {
    const order = mine.find((o) => o.id === orderId);
    // Synchronous guard: a fast double press on "Cancel order" transitions once.
    if (!order || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setLocalChange(orderId);
    const res = await api.transitionOrder(orderId, { type: "cancel" });
    busyRef.current = false;
    setBusy(false);
    setDialog(null);
    if (!res.ok) {
      setToast({ tone: "critical", text: t("orders.cancelFailed") });
      return;
    }
    const c = ctxOf(order);
    setToast({
      tone: "info",
      text: t("orders.toastCancelled", { qty: orderQty(c, locale), pharmacy: pharmacyShort(c) }),
      action: { label: t("orders.toastUndo"), run: () => void undo(orderId) },
    });
    if (id !== orderId) router.replace(ordersHref({ id: orderId }), { scroll: false });
    focusCard(orderId);
  }

  async function undo(orderId: string) {
    const order = mine.find((o) => o.id === orderId);
    if (busyRef.current) return;
    busyRef.current = true;
    setLocalChange(orderId);
    const res = await api.transitionOrder(orderId, { type: "reinstate" });
    busyRef.current = false;
    if (!res.ok || !order) {
      setToast({ tone: "critical", text: t("orders.undoFailed") });
      return;
    }
    setToast({ tone: "success", text: t("orders.toastRestored", { qty: orderQty(ctxOf(order), locale) }) });
  }

  const actions: CardActions = {
    cancel: (o) => setDialog({ kind: "cancel", orderId: o.id }),
    contact: (o) => setDialog({ kind: "contact", orderId: o.id }),
    courier: (o) => setDialog({ kind: "courier", orderId: o.id }),
    help: (o) => setDialog({ kind: "help", orderId: o.id }),
  };

  const title = t("orders.title");
  const live = (
    <p aria-live="polite" className="sr-only" data-testid="orders-live">
      {announcement}
    </p>
  );

  // ---------------------------------------------------------------- loading
  if (!hydrated) {
    return (
      <PatientPage>
        <div data-testid="screen-patient-orders" className="flex flex-col gap-(--ml-space-16)" aria-busy>
          <PatientPageHeader title={title} large />
          <Skeleton className="h-[44px] w-full" />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </PatientPage>
    );
  }

  const dialogs = (
    <OrderDialogs
      dialog={dialog}
      busy={busy}
      t={t}
      locale={locale}
      ctx={(oid) => {
        const o = state.orders.find((x) => x.id === oid);
        return o ? ctxOf(o) : null;
      }}
      onClose={() => setDialog(null)}
      onCancel={(oid) => void confirmCancel(oid)}
    />
  );

  // ---------------------------------------------------------------- unknown id
  if (id && !focus) {
    return (
      <PatientPage>
        <div data-testid="screen-patient-orders" className="flex flex-col">
          <PatientPageHeader title={title} large backHref={ordersHref()} />
          <div
            className="flex justify-center rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base)"
            data-testid="order-not-found"
          >
            <EmptyState
              title={t("orders.notFoundTitle")}
              actions={
                <ButtonLink href={ordersHref()} icon="order">
                  {t("orders.viewAll")}
                </ButtonLink>
              }
            >
              {t("orders.notFoundBody", { id })}
            </EmptyState>
          </div>
        </div>
      </PatientPage>
    );
  }

  const counts = { active: 0, completed: 0, cancelled: 0 } as Record<OrderBucket, number>;
  for (const o of mine) counts[orderBucket(o)]++;
  const tabItems = TABS.map((v) => ({
    value: v,
    label: t(TAB_LABEL[v]),
    count: formatNumber(counts[v], locale),
  }));

  // ================================================================ web (28:5164 / 28:5424)
  if (web) {
    const tab = tabParam ?? (focus ? orderBucket(focus) : "active");
    const list = mine.filter((o) => orderBucket(o) === tab);
    const selected = focus ?? list[0] ?? null;
    return (
      <PatientPage className="pb-(--ml-space-64) lg:max-w-[1248px]">
        <div
          data-testid="screen-patient-orders"
          className="flex flex-col gap-(--ml-space-20) pt-(--ml-space-32)"
        >
          <h1 className="t-d-h1 m-0 text-(--ml-text-primary)">{title}</h1>
          <div className="flex items-start gap-(--ml-space-24)">
            <div className="flex w-[400px] shrink-0 flex-col gap-(--ml-space-12) xl:w-[460px]">
              <Tabs
                idBase="orders-web"
                aria-label={t("orders.tabsLabel")}
                items={tabItems}
                value={tab}
                onChange={(v) => router.replace(ordersHref({ tab: v }), { scroll: false })}
                className="border-b border-(--ml-border-default)"
              />
              {TABS.map((v) => (
                <TabPanel key={v} idBase="orders-web" value={v} hidden={v !== tab} className="outline-none">
                  {v === tab &&
                    (list.length === 0 && !focus ? (
                      <EmptyState
                        title={emptyTitle(tab, t)}
                        actions={
                          <ButtonLink href={searchHref()} icon="search">
                            {t("orders.findMedicine")}
                          </ButtonLink>
                        }
                      >
                        {tab === "active" ? t("orders.emptyBody") : t("orders.emptyOtherBody")}
                      </EmptyState>
                    ) : (
                      <ul
                        className="m-0 flex list-none flex-col gap-(--ml-space-12) p-0"
                        data-testid="orders-list"
                      >
                        {(focus && !list.includes(focus) ? [focus, ...list] : list).map((o) => (
                          <li key={o.id}>
                            <WebOrderRow
                              c={ctxOf(o)}
                              t={t}
                              locale={locale}
                              selected={o.id === selected?.id}
                              href={ordersHref({ id: o.id, tab: tabParam ?? undefined })}
                            />
                          </li>
                        ))}
                      </ul>
                    ))}
                </TabPanel>
              ))}
              <p className="t-m-caption m-0 text-(--ml-text-tertiary)">{t("orders.historyNote")}</p>
            </div>
            {selected && (
              <div
                key={selected.id}
                className="flex min-w-0 flex-1"
                data-motion={flashKind && selected.id === id ? "card" : undefined}
              >
                <WebOrderDetail c={ctxOf(selected)} opts={opts} actions={actions} />
              </div>
            )}
          </div>
          {live}
        </div>
        <ToastRegion>{toastView && <ToastView toast={toastView} />}</ToastRegion>
        {dialogs}
      </PatientPage>
    );
  }

  // ================================================================ mobile: rejected (35:1354)
  if (focus && focus.status === "rejected") {
    return (
      <PatientPage>
        <div data-testid="screen-patient-orders" className="flex flex-col">
          <PatientPageHeader
            title={t("orders.detailTitle", { id: focus.id })}
            backHref={ordersHref()}
            className="pb-(--ml-space-4)!"
          />
          <RejectedDetail c={ctxOf(focus)} opts={opts} actions={actions} />
          {live}
        </div>
        {dialogs}
      </PatientPage>
    );
  }

  // ================================================================ mobile list / tracking
  const tab = tabParam ?? "active";
  const inTab = mine.filter((o) => orderBucket(o) === tab);
  const expanded = focus ? [focus] : tab === "active" ? inTab : [];
  const latestPast = mine.find((o) => orderBucket(o) !== "active" && o.id !== focus?.id);
  const rows =
    tab === "active"
      ? latestPast && !(focus && orderBucket(focus) === "cancelled")
        ? [latestPast]
        : []
      : inTab.filter((o) => o.id !== focus?.id);
  const empty = tab === "active" ? expanded.length === 0 : expanded.length === 0 && rows.length === 0;

  return (
    <PatientPage>
      <div data-testid="screen-patient-orders" className="flex flex-col">
        <PatientPageHeader title={title} large className="pb-(--ml-space-8)!" />
        <div className="-mx-(--ml-space-20) border-b border-(--ml-border-default) px-(--ml-space-20) sm:-mx-(--ml-space-24) sm:px-(--ml-space-24)">
          <Tabs
            idBase="orders"
            aria-label={t("orders.tabsLabel")}
            items={tabItems}
            value={tab}
            onChange={(v) => router.replace(ordersHref({ tab: v }), { scroll: false })}
          />
        </div>
        {TABS.map((v) => (
          <TabPanel key={v} idBase="orders" value={v} hidden={v !== tab} className="outline-none">
            {v === tab && (
              <div className="flex flex-col gap-(--ml-space-12) pt-(--ml-space-16) pb-(--ml-space-24)">
                {toastView && <ToastView toast={toastView} className="w-full" />}
                {empty ? (
                  <div className="flex flex-col items-center gap-(--ml-space-12)" data-testid="orders-empty">
                    <EmptyState title={emptyTitle(tab, t)} className="max-w-none">
                      {tab === "active" ? t("orders.emptyBody") : t("orders.emptyOtherBody")}
                    </EmptyState>
                    <ButtonLink href={searchHref()} icon="search" fullWidth>
                      {t("orders.findMedicine")}
                    </ButtonLink>
                  </div>
                ) : (
                  <>
                    {expanded.map((o) => (
                      <div key={o.id} data-motion={flashKind && o.id === id ? "card" : undefined}>
                        <OrderCard c={ctxOf(o)} opts={opts} actions={actions} />
                      </div>
                    ))}
                    {rows.length > 0 && (
                      <section aria-labelledby="orders-earlier" className="flex flex-col gap-(--ml-space-12)">
                        {(tab === "active" || expanded.length > 0) && (
                          <h2 id="orders-earlier" className="t-m-label-strong m-0 text-(--ml-text-secondary)">
                            {t("orders.earlier")}
                          </h2>
                        )}
                        <ul
                          className="m-0 flex list-none flex-col gap-(--ml-space-12) p-0"
                          data-testid="orders-list"
                        >
                          {rows.map((o) => (
                            <li key={o.id}>
                              <MobileOrderRow c={ctxOf(o)} t={t} locale={locale} tab={tabParam} />
                            </li>
                          ))}
                        </ul>
                      </section>
                    )}
                  </>
                )}
              </div>
            )}
          </TabPanel>
        ))}
        {live}
      </div>
      {dialogs}
    </PatientPage>
  );
}

// ---------------------------------------------------------------- helpers

function focusCard(orderId: string) {
  window.setTimeout(() => {
    const el = document.getElementById(`order-${orderId}`);
    el?.focus({ preventScroll: true });
    el?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, 50);
}

const emptyTitle = (tab: OrdersTab, t: TFunction) =>
  tab === "active"
    ? t("orders.emptyTitle")
    : tab === "completed"
      ? t("orders.emptyCompleted")
      : t("orders.emptyCancelled");

type CardActions = {
  cancel: (o: Order) => void;
  contact: (o: Order) => void;
  courier: (o: Order) => void;
  help: (o: Order) => void;
};

/** Status chip: a short in-place highlight when the pharmacy (or the patient) changes the status. */
function StatusBadge({ order, t }: { order: Order; t: TFunction }) {
  const hydrated = useHydrated();
  const flash = useFlashOnChange(order.status, { enabled: hydrated });
  return (
    <span className="inline-flex shrink-0 rounded-(--ml-radius-xs)" data-testid="order-status" {...flash}>
      <Badge tone={STATUS_TONE[order.status]} showIcon={false}>
        {t(`orders.status.${order.status}` as MessageKey)}
      </Badge>
    </span>
  );
}

/**
 * Order timeline (Figma 16:1349 steps). A step whose status or title changes — the pharmacy
 * accepts, dispatches, completes — rises into place once; earlier steps stay put. Keyed per order
 * by the caller, so opening another order never animates. Static under reduced motion.
 */
function OrderTimeline({ steps, label }: { steps: Step[]; label: string }) {
  const hydrated = useHydrated();
  // Steps are rebuilt every render: track them by value (string keys), not by object identity.
  const byKey = new Map(steps.map((step) => [stepKey(step), step]));
  const rows = useListPresence([...byKey.keys()], (k) => k, { enabled: hydrated }).filter(
    (r) => r.phase !== "exit" && byKey.has(r.key),
  );
  return (
    <ol aria-label={label} className="m-0 flex list-none flex-col p-0" data-testid="order-timeline">
      {rows.map(({ key, phase }, i) => (
        <TimelineStep
          key={key}
          {...byKey.get(key)!}
          showConnector={i < rows.length - 1}
          className={cx(
            phase === "enter" && "animate-[ml-rise-in_var(--ml-dur-card)_var(--ml-ease-out)_both]",
          )}
        />
      ))}
    </ol>
  );
}

function ToastView({ toast, className }: { toast: ToastState; className?: string }) {
  return (
    <Toast
      tone={toast.tone}
      actionLabel={toast.action?.label}
      onAction={toast.action?.run}
      className={className}
    >
      <span data-testid="orders-toast">{toast.text}</span>
    </Toast>
  );
}

const searchAgainHref = (c: OrderContext) =>
  resultsHref({ variant: c.order.items[0].variantId, qty: c.order.items[0].qty, radius: MAP_RADIUS });
const orderAgainHref = (c: OrderContext) =>
  pharmacyHref(c.order.pharmacyId, {
    variant: c.order.items[0].variantId,
    qty: c.order.items[0].qty,
    fulfilment: c.order.fulfilment,
  });
const retryHref = (c: OrderContext) =>
  checkoutHref({
    pharmacy: c.order.pharmacyId,
    variant: c.order.items[0].variantId,
    qty: c.order.items[0].qty,
    fulfilment: c.order.fulfilment,
  });

/** Bordered note box inside a card (mock courier / pickup). */
function InfoBox({
  icon,
  title,
  body,
  testId,
}: {
  icon: IconName;
  title: string;
  body: string;
  testId?: string;
}) {
  return (
    <div
      className="flex items-center gap-(--ml-space-8) rounded-(--ml-radius-md) border border-(--ml-border-default) px-(--ml-space-12) py-[10px]"
      data-testid={testId}
    >
      <Icon name={icon} size={18} className="text-(--ml-icon-brand)" />
      <div className="flex min-w-0 flex-1 flex-col">
        <p className="t-m-caption-strong m-0 text-(--ml-text-primary)">{title}</p>
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">{body}</p>
      </div>
    </div>
  );
}

function rxLine(c: OrderContext, t: TFunction): string | null {
  const rx = c.order.rx;
  if (!rx.required || !rx.document) return null;
  if (rx.status === "pending") return t("orders.rxPending", { file: rx.document });
  if (rx.status === "approved") return t("orders.rxApproved", { file: rx.document });
  return null;
}

// ---------------------------------------------------------------- mobile card (28:4569 …)

function OrderCard({ c, opts, actions }: { c: OrderContext; opts: ViewOpts; actions: CardActions }) {
  const { t, locale } = opts;
  const o = c.order;
  const short = pharmacyShort(c);
  const headingId = `order-${o.id}-title`;
  const cancellable = canTransition(o, "cancel");
  const total = money(orderTotal(o), locale);
  const qty = orderQty(c, locale);
  const rx = rxLine(c, t);
  const showCourier = !!o.courierRef && (o.status === "dispatched" || o.status === "completed");
  const pickupActive =
    o.fulfilment === "pickup" && ["reserved", "accepted", "rx_review", "ready"].includes(o.status);
  const code = pickupCode(o.id);

  let footer: ReactNode;
  if (cancellable)
    footer = (
      <div className="flex items-start gap-(--ml-space-8)">
        <Button
          variant="secondary"
          size="compact"
          icon="close"
          className={cx("flex-1", HIT)}
          onClick={() => actions.cancel(o)}
        >
          {t("orders.cancel")}
        </Button>
        <Button
          variant="quiet"
          size="compact"
          icon="phone"
          className={cx("flex-1", HIT)}
          onClick={() => actions.contact(o)}
        >
          {t("orders.contactPharmacy")}
        </Button>
      </div>
    );
  else if (o.status === "dispatched" || o.status === "ready")
    footer = (
      <div className="flex flex-col gap-[6px]">
        <div className="flex items-start gap-(--ml-space-8)">
          <Button variant="secondary" size="compact" icon="lock" disabled className="flex-1">
            {t("orders.cancel")}
          </Button>
          <Button
            variant="quiet"
            size="compact"
            icon="phone"
            className={cx("flex-1", HIT)}
            onClick={() => (o.status === "dispatched" ? actions.courier(o) : actions.contact(o))}
          >
            {o.status === "dispatched" ? t("orders.contactCourier") : t("orders.contactPharmacy")}
          </Button>
        </div>
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">
          {o.status === "dispatched" ? t("orders.noCancelDispatched") : t("orders.noCancelReady")}
        </p>
      </div>
    );
  else if (o.status === "completed")
    footer = (
      <div className="flex flex-col gap-(--ml-space-8)">
        <ButtonLink
          href={orderAgainHref(c)}
          variant="quiet"
          size="compact"
          icon="phone"
          fullWidth
          className={HIT}
        >
          {t("orders.orderAgain")}
        </ButtonLink>
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">
          {t(
            o.payment === "wallet"
              ? "orders.completedWallet"
              : o.fulfilment === "courier"
                ? "orders.completedCourier"
                : "orders.completedPickup",
            {
              total,
              qty,
              pharmacy: short,
              n: formatNumber(o.items[0].qty, locale),
              unit: c.variant ? unitLabel(c.variant.unit, o.items[0].qty, locale) : "",
            },
          )}
        </p>
      </div>
    );
  else
    footer = (
      <ButtonLink href={searchAgainHref(c)} size="compact" icon="search" fullWidth className={HIT}>
        {t("orders.searchAgain")}
      </ButtonLink>
    );

  return (
    <article
      id={`order-${o.id}`}
      tabIndex={-1}
      aria-labelledby={headingId}
      data-testid="order-card"
      data-status={o.status}
      className="focus-visible:shadow-ml-focus flex flex-col gap-[14px] rounded-(--ml-radius-lg) border-2 border-(--ml-border-brand) bg-(--ml-bg-base) p-(--ml-space-16) outline-none"
    >
      <div className="flex items-start gap-(--ml-space-8)">
        <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
          <h2 id={headingId} className="t-m-label-strong m-0 text-(--ml-text-primary)">
            {o.id}
          </h2>
          <p className="t-m-caption m-0 text-(--ml-text-secondary)">
            {t(o.fulfilment === "courier" ? "orders.subtitleCourier" : "orders.subtitlePickup", {
              pharmacy: c.pharmacy?.name ?? "",
            })}
          </p>
        </div>
        <StatusBadge key={o.id} order={o} t={t} />
      </div>
      <div className="flex items-center gap-(--ml-space-12) rounded-(--ml-radius-md) bg-(--ml-bg-subtle) px-(--ml-space-12) py-[10px]">
        <Icon name="medicine" size={20} className="text-(--ml-icon-brand)" />
        <p className="t-m-label m-0 min-w-0 flex-1 text-(--ml-text-primary)">
          {t("orders.itemLine", { name: orderName(c, locale), qty })}
        </p>
        <p className="t-m-label-strong m-0 shrink-0 text-(--ml-text-primary)">{total}</p>
      </div>
      <OrderTimeline key={o.id} steps={orderSteps(c, opts)} label={t("orders.timelineLabel", { id: o.id })} />
      {rx && (
        <p className="t-m-caption m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-secondary)">
          <Icon name="prescription" size={16} className="text-(--ml-icon-secondary)" />
          {rx}
        </p>
      )}
      {showCourier && (
        <InfoBox
          icon="delivery"
          title={t("orders.courierRef", { ref: o.courierRef! })}
          body={o.status === "completed" ? t("orders.courierSimDone") : t("orders.courierSim")}
          testId="courier-box"
        />
      )}
      {pickupActive && (
        <InfoBox
          icon="pickup"
          title={t("orders.pickupBox", { pharmacy: short, code })}
          body={
            o.holdExpiresAt
              ? o.status === "ready"
                ? t("orders.pickupReady", { code, time: timeLabel(o.holdExpiresAt, locale) })
                : t("orders.pickupUntil", { time: timeLabel(o.holdExpiresAt, locale) })
              : t("checkout.pickupReleased")
          }
          testId="pickup-box"
        />
      )}
      <p className="t-m-caption m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-secondary)">
        <Icon name="cash" size={16} className="text-(--ml-icon-secondary)" />
        {paymentLine(c, t, locale)}
      </p>
      {footer}
    </article>
  );
}

function rowDetail(c: OrderContext, t: TFunction, locale: Locale) {
  return t("orders.rowDetail", {
    name: orderName(c, locale),
    n: formatNumber(c.order.items[0].qty, locale),
    mode: c.order.fulfilment === "courier" ? t("orders.modeCourier") : t("orders.modePickup"),
  });
}

function MobileOrderRow({
  c,
  t,
  locale,
  tab,
}: {
  c: OrderContext;
  t: TFunction;
  locale: Locale;
  tab: OrdersTab | null;
}) {
  return (
    <Link
      href={ordersHref({ id: c.order.id, tab: tab ?? undefined })}
      className="flex items-center gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-[14px] text-(--ml-text-primary) no-underline hover:bg-(--ml-bg-subtle)"
      data-testid={`order-row-${c.order.id}`}
    >
      <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
        <span className="t-m-label-strong">
          {t("orders.rowTitle", { id: c.order.id, pharmacy: pharmacyShort(c) })}
        </span>
        <span className="t-m-caption text-(--ml-text-secondary)">{rowDetail(c, t, locale)}</span>
      </span>
      <StatusBadge key={c.order.id} order={c.order} t={t} />
    </Link>
  );
}

// ---------------------------------------------------------------- mobile rejected (35:1354)

function RejectedDetail({ c, opts, actions }: { c: OrderContext; opts: ViewOpts; actions: CardActions }) {
  const { t } = opts;
  const o = c.order;
  const short = pharmacyShort(c);
  const rxRejected = o.rx.status === "rejected";
  const reason = o.reason ?? "";
  return (
    <div
      id={`order-${o.id}`}
      tabIndex={-1}
      className="flex flex-col gap-[14px] pt-(--ml-space-8) pb-(--ml-space-24) outline-none"
      data-testid="order-rejected"
    >
      <StatusBadge key={o.id} order={o} t={t} />
      <div className="rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16)">
        <OrderTimeline
          key={o.id}
          steps={orderSteps(c, opts)}
          label={t("orders.timelineLabel", { id: o.id })}
        />
      </div>
      <AlertBanner
        tone="critical"
        title={
          rxRejected
            ? t("orders.rxRejectedTitle", { pharmacy: short })
            : t("orders.rejectedTitle", { pharmacy: short })
        }
      >
        {rxRejected ? t("orders.rxRejectedBody", { reason }) : t("orders.rejectedBody", { reason })}
      </AlertBanner>
      <Button variant="secondary" icon="phone" fullWidth onClick={() => actions.contact(o)}>
        {t("orders.contactPharmacyMock")}
      </Button>
      <ButtonLink href={ordersHref()} variant="quiet" fullWidth>
        {t("orders.backToOrders")}
      </ButtonLink>
    </div>
  );
}

// ---------------------------------------------------------------- web

function WebOrderRow({
  c,
  t,
  locale,
  selected,
  href,
}: {
  c: OrderContext;
  t: TFunction;
  locale: Locale;
  selected: boolean;
  href: string;
}) {
  return (
    <Link
      href={href}
      replace
      scroll={false}
      aria-current={selected ? "true" : undefined}
      data-testid={`order-row-${c.order.id}`}
      className={cx(
        "flex items-center gap-(--ml-space-12) rounded-(--ml-radius-lg) text-(--ml-text-primary) no-underline",
        selected
          ? "border-2 border-(--ml-border-brand) bg-(--ml-bg-brand-faint) p-(--ml-space-16)"
          : "border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16) hover:bg-(--ml-bg-subtle)",
      )}
    >
      <span className="flex size-[40px] shrink-0 items-center justify-center rounded-[10px] bg-(--ml-bg-subtle)">
        <Icon
          name={c.order.fulfilment === "courier" ? "delivery" : "pickup"}
          size={20}
          className="text-(--ml-icon-brand)"
        />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
        <span className="t-m-label-strong">
          {t("orders.rowTitle", { id: c.order.id, pharmacy: pharmacyShort(c) })}
        </span>
        <span className="t-m-caption text-(--ml-text-secondary)">{rowDetail(c, t, locale)}</span>
      </span>
      <StatusBadge key={c.order.id} order={c.order} t={t} />
    </Link>
  );
}

function WebOrderDetail({ c, opts, actions }: { c: OrderContext; opts: ViewOpts; actions: CardActions }) {
  const { t, locale, now } = opts;
  const o = c.order;
  const short = pharmacyShort(c);
  const qty = orderQty(c, locale);
  const code = pickupCode(o.id);
  const courier = o.fulfilment === "courier";
  const cancellable = canTransition(o, "cancel");
  const headingId = `order-${o.id}-title`;
  const when = placedWhen(o.placedAt, now, locale);

  const fulfilmentLines: string[] = [];
  if (courier) {
    if (o.address) fulfilmentLines.push(t("orders.addressDemo", { line: o.address.line }));
    if (["reserved", "accepted", "rx_review"].includes(o.status))
      fulfilmentLines.push(t("orders.courierBooked"));
    const dispatchedAt = eventAt(o, "dispatched");
    if (o.status === "dispatched" && dispatchedAt !== undefined) {
      const eta = etaWindow(dispatchedAt);
      fulfilmentLines.push(
        t("orders.courierOnWay", {
          ref: o.courierRef ?? "",
          from: timeLabel(eta.from, locale),
          to: timeLabel(eta.to, locale),
        }),
      );
    }
    const completedAt = eventAt(o, "completed");
    if (o.status === "completed" && completedAt !== undefined && o.courierRef)
      fulfilmentLines.push(
        t("orders.deliveredAt", { time: timeLabel(completedAt, locale), ref: o.courierRef }),
      );
  } else {
    fulfilmentLines.push(t("orders.pickupAddress", { address: c.pharmacy?.address ?? "", code }));
    if (o.holdExpiresAt && ["reserved", "accepted", "rx_review"].includes(o.status))
      fulfilmentLines.push(t("orders.pickupUntil", { time: timeLabel(o.holdExpiresAt, locale) }));
    if (o.holdExpiresAt && o.status === "ready")
      fulfilmentLines.push(t("orders.pickupReady", { code, time: timeLabel(o.holdExpiresAt, locale) }));
  }

  let info: { icon: IconName; text: string } | null = null;
  if (cancellable)
    info = {
      icon: "info",
      text: t(courier ? "orders.infoCancelCourier" : "orders.infoCancelPickup", {
        qty,
        n: formatNumber(o.items[0].qty, locale),
        unit: c.variant ? unitLabel(c.variant.unit, o.items[0].qty, locale) : "",
      }),
    };
  else if (o.status === "dispatched") info = { icon: "info", text: t("orders.noCancelDispatched") };
  else if (o.status === "ready") info = { icon: "info", text: t("orders.noCancelReady") };
  else if (o.status === "completed") info = { icon: "inventory", text: t("orders.infoCompleted") };
  else if (o.status === "cancelled") info = { icon: "info", text: t("orders.infoCancelled", { qty }) };
  else if (o.status === "expired") info = { icon: "info", text: t("orders.infoExpired", { qty }) };

  const rx = rxLine(c, t);
  const rejected = o.status === "rejected";
  const rxRejected = o.rx.status === "rejected";

  let primary: ReactNode;
  if (cancellable)
    primary = (
      <Button variant="secondary" size="compact" icon="close" onClick={() => actions.cancel(o)}>
        {t("orders.cancel")}
      </Button>
    );
  else if (o.status === "dispatched" || o.status === "ready")
    primary = (
      <Button variant="secondary" size="compact" icon="lock" disabled>
        {t("orders.cancel")}
      </Button>
    );
  else if (o.status === "completed")
    primary = (
      <ButtonLink href={orderAgainHref(c)} variant="secondary" size="compact" icon="refresh">
        {t("orders.orderAgain")}
      </ButtonLink>
    );
  else if (rejected && rxRejected)
    primary = (
      <>
        <ButtonLink href={retryHref(c)} variant="secondary" size="compact" icon="upload">
          {t("orders.reupload")}
        </ButtonLink>
        <ButtonLink href={searchAgainHref(c)} variant="quiet" size="compact" icon="search">
          {t("orders.findAnother")}
        </ButtonLink>
      </>
    );
  else
    primary = (
      <ButtonLink href={searchAgainHref(c)} variant="secondary" size="compact" icon="search">
        {rejected ? t("orders.findAnother") : t("orders.searchAgain")}
      </ButtonLink>
    );

  return (
    <section
      id={`order-${o.id}`}
      tabIndex={-1}
      aria-labelledby={headingId}
      data-testid="order-detail"
      data-status={o.status}
      className="flex min-w-0 flex-1 flex-col gap-(--ml-space-20) rounded-(--ml-radius-xl) border border-(--ml-border-default) bg-(--ml-bg-base) p-[28px] outline-none"
    >
      <div className="flex items-start gap-(--ml-space-12)">
        <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-4)">
          <h2 id={headingId} className="t-d-h2 m-0 text-(--ml-text-primary)">
            {o.id}
          </h2>
          <p className="t-m-caption m-0 text-(--ml-text-secondary)">
            {t("orders.placedMeta", {
              pharmacy: c.pharmacy?.name ?? "",
              area: areaShortLabel(c.pharmacy?.area ?? "", locale),
              when,
            })}
          </p>
        </div>
        <StatusBadge key={o.id} order={o} t={t} />
      </div>
      <div className="flex items-start gap-(--ml-space-24)">
        <div className="flex min-w-0 flex-1 flex-col">
          <p className="t-m-label-strong m-0 pb-(--ml-space-8) text-(--ml-text-secondary)">
            {t("orders.statusHeading")}
          </p>
          <OrderTimeline
            key={o.id}
            steps={orderSteps(c, opts)}
            label={t("orders.timelineLabel", { id: o.id })}
          />
        </div>
        <div className="flex w-[300px] shrink-0 flex-col gap-(--ml-space-12) xl:w-[340px]">
          <div
            className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-lg) bg-(--ml-bg-subtle) p-(--ml-space-16)"
            data-testid="fulfilment-box"
          >
            <p className="t-m-label-strong m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-primary)">
              <Icon name={courier ? "delivery" : "pickup"} size={18} className="text-(--ml-icon-brand)" />
              {courier ? t("checkout.courier") : t("checkout.pickupAt", { name: short })}
            </p>
            {fulfilmentLines.map((line) => (
              <p key={line} className="t-m-caption m-0 text-(--ml-text-secondary)">
                {line}
              </p>
            ))}
          </div>
          <dl className="m-0 flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-lg) border border-(--ml-border-default) p-(--ml-space-16)">
            <DetailRow
              label={t("orders.lineItem", {
                name: orderName(c, locale),
                n: formatNumber(o.items[0].qty, locale),
              })}
              value={money(o.items[0].qty * o.items[0].unitPrice, locale)}
            />
            <DetailRow
              label={courier ? t("checkout.courierLine") : t("checkout.pickupLine")}
              value={money(o.courierFee, locale)}
            />
            <DetailRow label={t("checkout.serviceFee")} value={money(o.serviceFee, locale)} />
            <div className="flex items-start justify-between gap-(--ml-space-12) border-t border-(--ml-border-default) pt-(--ml-space-8)">
              <dt className="t-m-label-strong text-(--ml-text-primary)">
                {t("orders.totalWith", { method: methodLabel(o, t) })}
              </dt>
              <dd className="t-d-h3 m-0 text-(--ml-text-primary)">{money(orderTotal(o), locale)}</dd>
            </div>
          </dl>
        </div>
      </div>
      {rejected && (
        <AlertBanner
          tone="critical"
          title={
            rxRejected
              ? t("orders.rxRejectedTitle", { pharmacy: short })
              : t("orders.rejectedTitle", { pharmacy: short })
          }
        >
          {rxRejected
            ? t("orders.rxRejectedBody", { reason: o.reason ?? "" })
            : t("orders.rejectedBody", { reason: o.reason ?? "" })}
        </AlertBanner>
      )}
      {rx && (
        <p className="t-m-caption m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-secondary)">
          <Icon name="prescription" size={16} className="text-(--ml-icon-secondary)" />
          {rx}
        </p>
      )}
      {info && (
        <p className="t-m-caption m-0 flex items-center gap-(--ml-space-8) rounded-(--ml-radius-md) bg-(--ml-bg-subtle) px-(--ml-space-12) py-[10px] text-(--ml-text-secondary)">
          <Icon
            name={info.icon}
            size={16}
            className={info.icon === "inventory" ? "text-(--ml-icon-brand)" : "text-(--ml-icon-secondary)"}
          />
          {info.text}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-(--ml-space-8)">
        {primary}
        <Button
          variant="quiet"
          size="compact"
          icon="phone"
          onClick={() => (o.status === "dispatched" ? actions.courier(o) : actions.contact(o))}
        >
          {o.status === "dispatched" ? t("orders.contactCourier") : t("orders.contactPharmacyMock")}
        </Button>
        <span className="flex-1" />
        <Button variant="quiet" size="compact" icon="help" onClick={() => actions.help(o)}>
          {t("orders.help")}
        </Button>
      </div>
    </section>
  );
}

/** "today 11:31 am" (lower-case in running text, 28:5164); "11 Nov, 8:18 pm" for older orders. */
function placedWhen(ts: number, now: number, locale: Locale) {
  const label = dayTimeLabel(ts, now, locale);
  return locale === "en" ? label.charAt(0).toLowerCase() + label.slice(1) : label;
}

function DetailRow({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="t-m-label flex items-start justify-between gap-(--ml-space-12)">
      <dt className="text-(--ml-text-secondary)">{label}</dt>
      <dd className="m-0 text-right text-(--ml-text-primary)">{value}</dd>
    </div>
  );
}

// ---------------------------------------------------------------- dialogs

function OrderDialogs({
  dialog,
  busy,
  t,
  locale,
  ctx,
  onClose,
  onCancel,
}: {
  dialog: DialogState;
  busy: boolean;
  t: TFunction;
  locale: Locale;
  ctx: (orderId: string) => OrderContext | null;
  onClose: () => void;
  onCancel: (orderId: string) => void;
}) {
  const ids = useId();
  const c = dialog ? ctx(dialog.orderId) : null;
  const close = (
    <Button variant="secondary" size="compact" onClick={onClose}>
      {t("shell.close")}
    </Button>
  );
  return (
    <>
      <ConfirmDialog
        open={dialog?.kind === "cancel" && !!c}
        onClose={onClose}
        tone="critical"
        title={t("orders.cancelTitle")}
        cancelLabel={t("orders.keep")}
        confirmLabel={t("orders.cancel")}
        confirmIcon="close"
        confirmVariant="danger"
        loading={busy}
        onConfirm={() => dialog && onCancel(dialog.orderId)}
      >
        {c && t("orders.cancelBody", { qty: orderQty(c, locale), pharmacy: c.pharmacy?.name ?? "" })}
      </ConfirmDialog>
      <Dialog
        open={dialog?.kind === "contact" && !!c}
        onClose={onClose}
        tone="info"
        title={c ? t("orders.contactTitle", { pharmacy: c.pharmacy?.name ?? "" }) : ""}
        actions={close}
      >
        <span id={`${ids}-contact`}>{t("orders.contactBody")}</span>{" "}
        {c && t("pharmacy.phoneDemo", { n: demoPhoneSuffix(c.order.pharmacyId) })}
      </Dialog>
      <Dialog
        open={dialog?.kind === "courier" && !!c}
        onClose={onClose}
        tone="info"
        title={t("orders.contactCourierTitle")}
        actions={close}
      >
        {c && t("orders.contactCourierBody", { ref: c.order.courierRef ?? "" })}
      </Dialog>
      <Dialog
        open={dialog?.kind === "help" && !!c}
        onClose={onClose}
        tone="info"
        title={t("orders.helpTitle")}
        actions={close}
      >
        {t("orders.helpBody")}
      </Dialog>
    </>
  );
}
