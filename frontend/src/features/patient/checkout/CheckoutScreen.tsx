"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { PatientPage, PatientPageHeader } from "@/components/shell/Page";
import { useHideTabBar } from "@/components/shell/PatientShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button, ButtonLink } from "@/components/ui/Button";
import { DemoTag } from "@/components/ui/DemoTag";
import { Dialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { Field, SelectField } from "@/components/ui/Field";
import { OptionCard } from "@/components/ui/OptionCard";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";
import { Upload } from "@/components/ui/Upload";
import { AnimatedNumber } from "@/components/ui/motion";
import { AREAS } from "@/domain/areas";
import { quote } from "@/domain/medicine/orders";
import type { Fulfilment, MedicineVariant } from "@/domain/types";
import { formatNumber, useLocale, useT, type TFunction } from "@/i18n";
import {
  areaLabel,
  areaShortLabel,
  etaLabel,
  genericName,
  quantityLabel,
  shortPharmacyName,
  timeLabel,
  unitLabel,
  variantTitle,
} from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { DURATION, usePresence } from "@/lib/motion";
import { useMediaQuery, WEB_QUERY } from "@/lib/use-media-query";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import { setOrdersFlash } from "../orders/flash";
import { money } from "../orders/order-view";
import { checkoutHref, MAP_RADIUS, ordersHref, pharmacyHref, resultsHref, searchHref } from "../routes";
import {
  type AddressForm,
  demoAvailable,
  finishRxUpload,
  newClientToken,
  parseCheckoutParams,
  RX_UPLOAD_MS,
  type RxUpload,
  SAMPLE_PRESCRIPTIONS,
  startRxUpload,
  submitOutcome,
  validateAddress,
} from "./checkout-model";

type Payment = "cod" | "wallet";

/** "Paracetamol" for running text in EN (Figma 28:3763 capitalises it at sentence start). */
const genericTitle = (v: MedicineVariant, locale: "en" | "bn") =>
  locale === "en" ? v.generic : genericName(v.generic, locale);

/** Round up to 5 minutes for "until about 1:30 pm". */
const aboutTime = (ts: number) => Math.ceil(ts / 300_000) * 300_000;

/**
 * U05 Checkout — mobile 28:3763 (courier + COD) / 28:3899 (pickup), web 28:4103 / 28:4392 (Rx
 * pending review), revalidation 35:1276 (stock changed; also price changed).
 * URL: `?pharmacy=&variant=&qty=&fulfilment=pickup|courier[&demo=stock-changed]` (see `../routes.ts`).
 * Nothing is held until "Confirm": the quote is live from the shared store, and `createOrder`
 * re-checks stock and price with a per-mount idempotency token.
 */
export function CheckoutScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow(30_000);
  const web = useMediaQuery(WEB_QUERY);
  const api = useApi();
  const ids = useId();

  const p = parseCheckoutParams(params);
  const pharmacy = state.pharmacies.find((x) => x.id === p.pharmacy) ?? null;
  const variant = state.variants.find((x) => x.id === p.variant) ?? null;
  const qty = p.qty;
  const probe = pharmacy && variant && qty ? quote(state, pharmacy.id, variant.id, qty, "pickup", now) : null;
  const courierOk = !!probe?.courierEligible;
  const fulfilment: Fulfilment = p.fulfilment === "pickup" ? "pickup" : courierOk ? "courier" : "pickup";
  const q = pharmacy && variant && qty ? quote(state, pharmacy.id, variant.id, qty, fulfilment, now) : null;
  const valid = !!(q && q.unitPrice > 0 && pharmacy && variant && qty);

  // ---------------------------------------------------------------- local state
  const [payment, setPayment] = useState<Payment>("cod");
  const [form, setForm] = useState<AddressForm | null>(null);
  const [touched, setTouched] = useState(false);
  const [upload, setUpload] = useState<RxUpload>({ status: "idle" });
  const prescription = upload.status === "done" ? upload.file : null;
  /** Set once the patient switches pickup ⇄ courier, so only that change animates (not page load). */
  const [switched, setSwitched] = useState(false);
  const [rxError, setRxError] = useState(false);
  const [sampleOpen, setSampleOpen] = useState(false);
  const [walletOpen, setWalletOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  /** Set once the order exists: our own hold must not flip the page into "stock changed". */
  const [leaving, setLeaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Unit price the patient saw when the page settled; a different live price → revalidation. */
  const [seenPrice, setSeenPrice] = useState<number | null>(null);
  const tokenRef = useRef<string | null>(null);
  const busyRef = useRef(false);

  // Settle derived state once the persisted world is available (adjust-during-render pattern).
  if (hydrated && form === null) {
    const pr = state.profile;
    setForm({ recipient: pr.name, phone: pr.phone, line: pr.address, area: pr.area });
  }
  if (hydrated && valid && seenPrice === null) setSeenPrice(q!.unitPrice);

  const shownAvailable = q ? (p.demoStockChanged ? demoAvailable(qty!, q.available) : q.available) : 0;
  const stockChanged = valid && !leaving && shownAvailable < qty!;
  const priceChanged = valid && !leaving && !stockChanged && seenPrice !== null && q!.unitPrice !== seenPrice;
  const revalidation = stockChanged || priceChanged;

  useHideTabBar(hydrated && valid && !revalidation);

  // Simulated prescription upload: an explicit short operation with a visible state.
  const uploading = upload.status === "uploading";
  useEffect(() => {
    if (!uploading) return;
    const id = window.setTimeout(() => setUpload((u) => finishRxUpload(u, p.demoUploadFails)), RX_UPLOAD_MS);
    return () => window.clearTimeout(id);
  }, [uploading, p.demoUploadFails]);

  // Courier address fields slide out before the pickup details come in (values stay in `form`).
  const address = usePresence(fulfilment === "courier", DURATION.toastExit);

  const errors = form && fulfilment === "courier" ? validateAddress(form) : {};
  const showErrors = touched;
  const rxMissing = !!variant?.rx && !prescription;

  const replace = (patch: { qty?: number; fulfilment?: Fulfilment }) => {
    if (patch.fulfilment && patch.fulfilment !== fulfilment) setSwitched(true);
    router.replace(
      checkoutHref({
        pharmacy: pharmacy!.id,
        variant: variant!.id,
        qty: patch.qty ?? qty!,
        fulfilment: patch.fulfilment ?? fulfilment,
      }),
      { scroll: false },
    );
  };

  async function submit() {
    if (busyRef.current || !valid || !form) return;
    busyRef.current = true;
    setBusy(true);
    setError(null);
    tokenRef.current ??= newClientToken();
    const result = await api.createOrder({
      clientToken: tokenRef.current,
      pharmacyId: pharmacy!.id,
      variantId: variant!.id,
      qty: qty!,
      fulfilment,
      payment,
      address:
        fulfilment === "courier"
          ? {
              recipient: form.recipient.trim(),
              phone: form.phone.trim(),
              line: form.line.trim(),
              area: form.area,
            }
          : undefined,
      prescription: variant!.rx ? (prescription ?? undefined) : undefined,
      expectedUnitPrice: seenPrice ?? q!.unitPrice,
    });
    const outcome = submitOutcome(result);
    if (outcome.kind === "placed" || outcome.kind === "existing") {
      // Keep the button busy: the screen is leaving.
      setLeaving(true);
      setOrdersFlash({ kind: outcome.kind, orderId: outcome.orderId });
      router.push(ordersHref({ id: outcome.orderId }));
      return;
    }
    busyRef.current = false;
    setBusy(false);
    if (outcome.kind === "rx") setRxError(true);
    else if (outcome.kind === "error") setError(t(outcome.message));
    // "stock" / "price": the live quote already shows the revalidation state.
  }

  function attempt() {
    if (busyRef.current) return;
    setTouched(true);
    if (Object.keys(errors).length > 0) {
      setError(t("checkout.errFixFields"));
      const first = (["recipient", "phone", "line"] as const).find((k) => errors[k]);
      if (first) document.getElementById(`${ids}-${first}`)?.focus();
      return;
    }
    if (rxMissing) {
      setRxError(true);
      document.getElementById(`${ids}-rx`)?.focus();
      return;
    }
    setError(null);
    if (payment === "wallet") setWalletOpen(true);
    else void submit();
  }

  const title = t("checkout.title");

  // ---------------------------------------------------------------- loading
  if (!hydrated) {
    return (
      <PatientPage>
        <div data-testid="screen-patient-checkout" className="flex flex-col gap-(--ml-space-16)" aria-busy>
          <PatientPageHeader title={title} backHref="history" />
          <Skeleton className="h-[72px] w-full rounded-(--ml-radius-lg)" />
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </PatientPage>
    );
  }

  // ---------------------------------------------------------------- invalid link
  if (!valid) {
    return (
      <PatientPage>
        <div data-testid="screen-patient-checkout" className="flex flex-col">
          <PatientPageHeader title={title} backHref="history" />
          <div className="flex justify-center rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base)">
            <EmptyState
              title={t("checkout.invalidTitle")}
              actions={
                <ButtonLink href={searchHref()} icon="search">
                  {t("checkout.findMedicine")}
                </ButtonLink>
              }
            >
              {t("checkout.invalidBody")}
            </EmptyState>
          </div>
        </div>
      </PatientPage>
    );
  }

  const ph = pharmacy!;
  const v = variant!;
  const n = qty!;
  const quoteNow = q!;
  const short = shortPharmacyName(ph.name);
  const unit = v.unit;
  const qtyText = quantityLabel(n, unit, locale);
  const priceText = money(quoteNow.unitPrice, locale);
  const findAnotherHref = resultsHref({ variant: v.id, qty: n, radius: MAP_RADIUS });
  const crumbs = (
    <Breadcrumbs
      items={[
        { label: ph.name, href: pharmacyHref(ph.id) },
        {
          label: t("checkout.crumbReserve"),
          href: pharmacyHref(ph.id, { variant: v.id, qty: n, fulfilment }),
        },
        { label: title },
      ]}
    />
  );
  const webTitle = (
    <div className="flex flex-col gap-(--ml-space-4)">
      <h1 className="t-d-h1 m-0 text-(--ml-text-primary)">{title}</h1>
      <p className="t-d-body m-0 text-(--ml-text-secondary)">
        {t("checkout.subtitle", { pharmacy: ph.name, area: areaShortLabel(ph.area, locale) })}
      </p>
    </div>
  );

  // ================================================================ revalidation (35:1276)
  if (revalidation) {
    const body = stockChanged ? (
      <>
        <AlertBanner tone="warning" title={t("checkout.stockTitle")}>
          {shownAvailable > 0
            ? t("checkout.stockBody", {
                pharmacy: short,
                available: quantityLabel(shownAvailable, unit, locale),
                requested: formatNumber(n, locale),
              })
            : t("checkout.stockBodyNone", { pharmacy: short, requested: formatNumber(n, locale) })}
        </AlertBanner>
        <section
          aria-label={variantTitle(v, locale)}
          className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16)"
          data-testid="revalidation-card"
        >
          <h2 className="t-m-body-strong m-0 text-(--ml-text-primary)">{variantTitle(v, locale)}</h2>
          <dl className="m-0 flex flex-col gap-(--ml-space-8)">
            <Row label={t("checkout.youAsked")} value={qtyText} valueClass="t-m-label-strong" />
            <Row
              label={t("checkout.availableNow")}
              value={quantityLabel(shownAvailable, unit, locale)}
              valueClass="t-m-label-strong text-(--ml-status-warning-fg)!"
            />
          </dl>
        </section>
        {shownAvailable > 0 && (
          <Button icon="check" fullWidth onClick={() => replace({ qty: shownAvailable })}>
            {t("checkout.reserveInstead", { n: shownAvailable })}
          </Button>
        )}
      </>
    ) : (
      <>
        <AlertBanner tone="warning" title={t("checkout.priceTitle")}>
          {t("checkout.priceBody", { pharmacy: short, price: priceText, unit: unitLabel(unit, 1, locale) })}
        </AlertBanner>
        <section
          aria-label={variantTitle(v, locale)}
          className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16)"
          data-testid="revalidation-card"
        >
          <h2 className="t-m-body-strong m-0 text-(--ml-text-primary)">{variantTitle(v, locale)}</h2>
          <dl className="m-0 flex flex-col gap-(--ml-space-8)">
            <Row label={t("checkout.priceBefore")} value={money(seenPrice ?? 0, locale)} />
            <Row
              label={t("checkout.priceNow")}
              value={priceText}
              valueClass="text-(--ml-status-warning-fg)"
            />
            <Row label={t("checkout.newTotal")} value={money(quoteNow.total, locale)} />
          </dl>
        </section>
        <Button icon="check" fullWidth onClick={() => setSeenPrice(quoteNow.unitPrice)}>
          {t("checkout.acceptPrice", { total: money(quoteNow.total, locale) })}
        </Button>
      </>
    );
    return (
      <PatientPage>
        <div
          data-testid="screen-patient-checkout"
          className={cx("flex flex-col", web && "pt-(--ml-space-24)")}
        >
          {web ? (
            <div className="flex flex-col gap-(--ml-space-16) pb-(--ml-space-24)">
              {crumbs}
              {webTitle}
            </div>
          ) : (
            <PatientPageHeader title={title} backHref="history" className="pb-(--ml-space-12)!" />
          )}
          <div className="flex w-full max-w-[640px] flex-col gap-[14px]" data-testid="revalidation">
            {body}
            <ButtonLink href={findAnotherHref} variant="secondary" icon="search" fullWidth>
              {t("checkout.findAnother")}
            </ButtonLink>
            <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("checkout.nothingReserved")}</p>
          </div>
        </div>
      </PatientPage>
    );
  }

  // ---------------------------------------------------------------- shared pieces
  const totalText = money(quoteNow.total, locale);
  /** Amounts roll into place when quantity or fulfilment changes (DOM text is final at once). */
  const amount = (value: number) => (
    <AnimatedNumber value={value} format={(x) => money(x, locale)} enabled={hydrated} />
  );
  const methodText =
    payment === "wallet"
      ? t("checkout.methodWallet")
      : fulfilment === "courier"
        ? t("checkout.methodCod")
        : t("checkout.methodPickup");
  const confirmLabel = v.rx
    ? t("checkout.placeForReview")
    : fulfilment === "pickup"
      ? t("checkout.confirmReservation")
      : t("checkout.confirmOrder");
  const confirmButton = (
    <Button icon="check" fullWidth loading={busy} onClick={attempt} data-testid="checkout-confirm">
      {confirmLabel}
    </Button>
  );
  const errorLine = error && (
    <p role="alert" className="t-m-caption m-0 text-(--ml-status-critical-fg)" data-testid="checkout-error">
      {error}
    </p>
  );
  const busyLine = (
    <span className="sr-only" aria-live="polite">
      {busy ? t("checkout.placing") : ""}
    </span>
  );

  const courierDesc = courierOk
    ? t("checkout.courierDesc", { eta: etaLabel(ph.courier!.eta, locale, true) })
    : v.coldChain && ph.courier?.available
      ? t("checkout.courierColdChain")
      : t("checkout.courierNone");
  const fulfilmentNote = web
    ? t("checkout.noteWeb")
    : !courierOk
      ? v.coldChain
        ? t("checkout.noteColdChain", { generic: genericTitle(v, locale) })
        : t("checkout.noteNoCourier", { pharmacy: short })
      : fulfilment === "courier"
        ? t("checkout.noteEligible", { generic: genericTitle(v, locale) })
        : t("checkout.notePickup");

  const fulfilmentGroup = (
    <>
      <div
        role="radiogroup"
        aria-labelledby={`${ids}-h-fulfilment`}
        className="flex flex-col gap-(--ml-space-12) lg:flex-row lg:items-start"
      >
        <OptionCard
          name={`${ids}-fulfilment`}
          value="pickup"
          checked={fulfilment === "pickup"}
          onChange={() => replace({ fulfilment: "pickup" })}
          icon="pickup"
          title={t("checkout.pickupAt", { name: short })}
          description={t("checkout.pickupHeld", { h: ph.pickupHoldHours })}
          meta={t("checkout.free")}
          className="lg:flex-1"
        />
        <OptionCard
          name={`${ids}-fulfilment`}
          value="courier"
          checked={fulfilment === "courier"}
          disabled={!courierOk}
          onChange={() => replace({ fulfilment: "courier" })}
          icon="delivery"
          title={t("checkout.courier")}
          description={courierDesc}
          meta={courierOk ? money(ph.courier!.fee, locale) : undefined}
          className="lg:flex-1"
        />
      </div>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{fulfilmentNote}</p>
    </>
  );

  const setField = (k: keyof AddressForm) => (e: { target: { value: string } }) =>
    setForm((f) => (f ? { ...f, [k]: e.target.value } : f));
  const fieldError = (k: "recipient" | "phone" | "line") =>
    showErrors && errors[k] ? t(errors[k]!) : undefined;
  const recipientField = (
    <Field
      id={`${ids}-recipient`}
      label={t("checkout.recipient")}
      value={form?.recipient ?? ""}
      onChange={setField("recipient")}
      error={fieldError("recipient")}
      autoComplete="name"
      className="lg:flex-1"
    />
  );
  const phoneField = (
    <Field
      id={`${ids}-phone`}
      label={t("checkout.phone")}
      inputType="tel"
      value={form?.phone ?? ""}
      onChange={setField("phone")}
      helper={t("checkout.phoneHelper")}
      error={fieldError("phone")}
      autoComplete="tel"
      className="lg:flex-1"
    />
  );
  const lineField = (
    <Field
      id={`${ids}-line`}
      label={t("checkout.address")}
      value={form?.line ?? ""}
      onChange={setField("line")}
      error={fieldError("line")}
      autoComplete="street-address"
    />
  );
  const addressGroup = web ? (
    <>
      <div className="flex items-start gap-(--ml-space-16)">
        {recipientField}
        {phoneField}
      </div>
      {lineField}
      <SelectField
        id={`${ids}-area`}
        label={t("checkout.area")}
        value={form?.area ?? AREAS[0]}
        onChange={setField("area")}
      >
        {AREAS.map((a) => (
          <option key={a} value={a}>
            {areaLabel(a, locale)}
          </option>
        ))}
      </SelectField>
    </>
  ) : (
    <>
      {recipientField}
      {phoneField}
      {lineField}
    </>
  );

  // Step 2 swaps with the fulfilment choice. The courier fields leave first (inert while closing),
  // then the pickup details rise in; the entered address stays in `form` either way.
  const stepGap = web ? "gap-[14px]" : "gap-[10px]";
  const holdUntil = timeLabel(aboutTime(now + ph.pickupHoldHours * 3_600_000), locale);
  const pickupGroup = (
    <div
      className="flex flex-col gap-[6px] rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-[14px]"
      data-testid="pickup-details"
    >
      <p className="t-m-label-strong m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-primary)">
        <Icon name="store" size={18} className="text-(--ml-icon-brand)" />
        {t("checkout.pickupPlace", { pharmacy: ph.name, address: ph.address.split(",")[0] })}
      </p>
      <p className="t-m-caption m-0 flex items-center gap-(--ml-space-8) text-(--ml-status-warning-fg)">
        <Icon name="clock" size={18} />
        {t("checkout.pickupExpires", { h: ph.pickupHoldHours, time: holdUntil })}
      </p>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("checkout.pickupReleased")}</p>
    </div>
  );

  const secondStep: { key: string; title: string; body: ReactNode } = address.present
    ? {
        key: "address",
        title: t("checkout.stepAddress"),
        body: (
          <div
            data-testid="address-fields"
            data-motion={switched ? "card" : undefined}
            data-state={address.state}
            inert={address.state === "closed"}
            className={cx("flex flex-col", stepGap)}
          >
            {addressGroup}
          </div>
        ),
      }
    : {
        key: "pickup",
        title: t("checkout.stepPickup"),
        body: switched ? <div data-motion="card">{pickupGroup}</div> : pickupGroup,
      };

  const rxGroup = v.rx ? (
    <div className="flex flex-col gap-(--ml-space-12)">
      <AlertBanner tone="warning" title={t("checkout.rxTitle", { generic: genericTitle(v, locale) })}>
        {t("checkout.rxBody", { pharmacy: short })}
      </AlertBanner>
      {upload.status === "done" ? (
        <div data-motion="card" data-testid="rx-upload" data-upload={upload.status}>
          <Upload state="uploaded" title={upload.file} description={t("checkout.rxUploaded")} />
        </div>
      ) : upload.status === "uploading" ? (
        <div
          id={`${ids}-rx`}
          tabIndex={-1}
          role="status"
          data-testid="rx-upload"
          data-upload={upload.status}
          className="flex w-full items-center gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16) outline-none"
        >
          <span className="flex size-[40px] shrink-0 items-center justify-center rounded-(--ml-radius-md) border border-(--ml-border-default) bg-(--ml-bg-base)">
            <Icon
              name="refresh"
              size={20}
              className="animate-spin text-(--ml-icon-brand) motion-reduce:animate-none"
            />
          </span>
          <span className="t-m-label min-w-0 flex-1 text-(--ml-text-primary)">
            {t("checkout.rxUploading", { file: upload.file })}
          </span>
        </div>
      ) : upload.status === "error" ? (
        <div
          id={`${ids}-rx`}
          tabIndex={-1}
          data-motion="card"
          data-testid="rx-upload"
          data-upload={upload.status}
          className="flex w-full flex-col gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-status-critical-fg) bg-(--ml-bg-base) p-(--ml-space-16) outline-none"
        >
          <p
            role="alert"
            className="t-m-label m-0 flex items-start gap-(--ml-space-8) text-(--ml-status-critical-fg)"
          >
            <Icon name="alert" size={18} className="mt-[1px] shrink-0" />
            <span>
              <span className="t-m-label-strong block text-(--ml-text-primary)">{upload.file}</span>
              {t("checkout.rxUploadFailed")}
            </span>
          </p>
          <div className="flex flex-wrap gap-(--ml-space-8)">
            <Button
              size="compact"
              icon="refresh"
              data-testid="rx-retry"
              onClick={() => setUpload((u) => startRxUpload(u, upload.file))}
            >
              {t("checkout.rxRetry")}
            </Button>
            <Button variant="quiet" size="compact" icon="upload" onClick={() => setSampleOpen(true)}>
              {t("checkout.rxChange")}
            </Button>
          </div>
        </div>
      ) : (
        <div id={`${ids}-rx`} tabIndex={-1} className="outline-none">
          <Upload
            title={t("checkout.rxAdd")}
            description={t("checkout.rxAddHint")}
            onSelect={() => setSampleOpen(true)}
            className={cx(rxError && "border-(--ml-status-critical-fg)")}
          />
        </div>
      )}
      {rxError && !prescription && upload.status !== "error" && (
        <p
          role="alert"
          className="t-m-caption m-0 flex items-center gap-[6px] text-(--ml-status-critical-fg)"
        >
          <Icon name="alert" size={14} />
          {t(upload.status === "uploading" ? "checkout.rxUploadWait" : "checkout.rxMissing")}
        </p>
      )}
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("checkout.rxDisclaimer")}</p>
      {prescription && (
        <Button
          variant="quiet"
          size="compact"
          icon="upload"
          className="self-start"
          onClick={() => setSampleOpen(true)}
        >
          {t("checkout.rxChange")}
        </Button>
      )}
    </div>
  ) : (
    <p className="t-m-label m-0 flex items-center gap-[10px] rounded-(--ml-radius-lg) bg-(--ml-bg-subtle) p-(--ml-space-12) text-(--ml-text-primary)">
      <Icon name="check" size={18} className="text-(--ml-icon-brand)" />
      {t("checkout.rxNotRequired")}
    </p>
  );

  const codLabel = fulfilment === "courier" ? t("checkout.cod") : t("checkout.payAtPickup");
  const paymentGroup = web ? (
    <div
      role="radiogroup"
      aria-labelledby={`${ids}-h-payment`}
      className="flex items-start gap-(--ml-space-12)"
    >
      <OptionCard
        name={`${ids}-payment`}
        value="cod"
        checked={payment === "cod"}
        onChange={() => setPayment("cod")}
        icon="cash"
        title={codLabel}
        description={fulfilment === "courier" ? t("checkout.codDesc") : t("checkout.payAtPickupDesc")}
        className="flex-1"
      />
      <OptionCard
        name={`${ids}-payment`}
        value="wallet"
        checked={payment === "wallet"}
        onChange={() => setPayment("wallet")}
        icon="payment"
        title={t("checkout.wallet")}
        description={t("checkout.walletDesc")}
        className="flex-1"
      />
    </div>
  ) : (
    <>
      <SegmentedControl
        aria-label={t("checkout.paymentLabel")}
        options={[
          { value: "cod", label: codLabel, icon: "cash" },
          { value: "wallet", label: t("checkout.wallet"), icon: "payment" },
        ]}
        value={payment}
        onChange={setPayment}
        size="compact"
        className="flex w-full"
      />
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("checkout.noRealPayment")}</p>
    </>
  );

  const deliveryLine = fulfilment === "courier" ? t("checkout.courierLine") : t("checkout.pickupLine");
  const sampleDialog = (
    <SampleDialog
      open={sampleOpen}
      t={t}
      current={prescription}
      onClose={() => setSampleOpen(false)}
      onPick={(file) => {
        setUpload((u) => startRxUpload(u, file));
        setRxError(false);
        setSampleOpen(false);
      }}
    />
  );
  const walletDialog = (
    <Dialog
      open={walletOpen}
      onClose={() => setWalletOpen(false)}
      role="alertdialog"
      tone="info"
      title={t("checkout.walletTitle")}
      actions={
        <>
          <Button variant="secondary" size="compact" onClick={() => setWalletOpen(false)}>
            {t("checkout.walletBack")}
          </Button>
          <Button
            size="compact"
            icon="check"
            data-testid="wallet-confirm"
            onClick={() => {
              setWalletOpen(false);
              void submit();
            }}
          >
            {t("checkout.walletConfirm", { total: totalText })}
          </Button>
        </>
      }
    >
      {t("checkout.walletBody", { total: totalText })}
    </Dialog>
  );

  // ================================================================ web (28:4103 / 28:4392)
  if (web) {
    const sections: Array<{ key: string; title: string; body: ReactNode }> = [
      { key: "fulfilment", title: t("checkout.stepFulfilment"), body: fulfilmentGroup },
      secondStep,
      { key: "rx", title: t("checkout.stepRx"), body: rxGroup },
      { key: "payment", title: t("checkout.stepPayment"), body: paymentGroup },
    ];
    return (
      <PatientPage className="pb-(--ml-space-64) lg:max-w-[1248px]">
        <div
          data-testid="screen-patient-checkout"
          className="flex flex-col gap-(--ml-space-16) pt-(--ml-space-24)"
        >
          {crumbs}
          <div className="flex items-start gap-(--ml-space-32)">
            <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-16)">
              {webTitle}
              {sections.map((s, i) => (
                <section
                  key={s.key}
                  aria-labelledby={`${ids}-h-${s.key}`}
                  data-testid={`step-${s.key}`}
                  className="flex flex-col gap-[14px] rounded-(--ml-radius-xl) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-24)"
                >
                  <StepHeading id={`${ids}-h-${s.key}`} n={i + 1} title={s.title} web />
                  {s.body}
                </section>
              ))}
            </div>
            <aside
              aria-labelledby={`${ids}-sum`}
              data-testid="order-summary"
              className="shadow-ml-1 sticky top-[96px] flex w-[360px] shrink-0 flex-col gap-(--ml-space-12) rounded-(--ml-radius-xl) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-24) xl:w-[400px]"
            >
              <h2 id={`${ids}-sum`} className="t-d-h3 m-0 text-(--ml-text-primary)">
                {t("checkout.orderSummary")}
              </h2>
              <div className="flex items-start gap-(--ml-space-12)">
                <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
                  <span className="t-m-label-strong flex flex-wrap items-center gap-[6px] text-(--ml-text-primary)">
                    {variantTitle(v, locale)}
                    {v.rx && (
                      <Badge tone="warning" showIcon={false}>
                        {t("pharmacy.rx")}
                      </Badge>
                    )}
                  </span>
                  <span className="t-m-caption text-(--ml-text-secondary)">
                    {t("checkout.summaryQty", { n: formatNumber(n, locale), price: priceText })}
                  </span>
                </div>
                <span className="t-m-label text-(--ml-text-primary)">{money(quoteNow.medicine, locale)}</span>
              </div>
              <dl className="m-0 flex flex-col gap-(--ml-space-12) border-t border-(--ml-border-default) pt-(--ml-space-12)">
                <Row
                  label={deliveryLine}
                  value={fulfilment === "courier" ? amount(quoteNow.courierFee) : t("checkout.free")}
                />
                <Row label={t("checkout.serviceFee")} value={money(quoteNow.serviceFee, locale)} />
                <div className="flex items-start justify-between gap-(--ml-space-12) border-t border-(--ml-border-default) pt-(--ml-space-12)">
                  <dt className="t-m-label-strong text-(--ml-text-primary)">{t("checkout.total")}</dt>
                  <dd className="t-d-h2 m-0 text-(--ml-text-primary)" data-testid="checkout-total">
                    {amount(quoteNow.total)}
                  </dd>
                </div>
              </dl>
              {v.rx && (
                <p className="t-m-caption m-0 flex items-start gap-(--ml-space-8) rounded-(--ml-radius-md) bg-(--ml-status-warning-bg) px-(--ml-space-12) py-[10px] text-(--ml-text-primary)">
                  <Icon name="prescription" size={16} className="mt-[1px] text-(--ml-status-warning-fg)" />
                  {t("checkout.rxSummaryNote")}
                </p>
              )}
              {errorLine}
              {confirmButton}
              {busyLine}
              <p className="t-m-caption m-0 text-center text-(--ml-text-tertiary)">
                {t("checkout.reservesOnce")}
              </p>
            </aside>
          </div>
        </div>
        {sampleDialog}
        {walletDialog}
      </PatientPage>
    );
  }

  // ================================================================ mobile (28:3763 / 28:3899)
  const sections: Array<{ key: string; title: string; body: ReactNode }> = [
    { key: "fulfilment", title: t("checkout.stepFulfilment"), body: fulfilmentGroup },
    secondStep,
    { key: "rx", title: t("checkout.stepRx"), body: rxGroup },
    { key: "payment", title: t("checkout.stepPayment"), body: paymentGroup },
  ];
  return (
    <PatientPage>
      <div data-testid="screen-patient-checkout" className="flex flex-col">
        <PatientPageHeader
          title={title}
          backHref="history"
          roleSwitcher={false}
          actions={<DemoTag label={t("checkout.demo")} className="sm:hidden" />}
          className="pb-(--ml-space-12)!"
        />
        <div
          className="flex items-center gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-[14px]"
          data-testid="checkout-item"
        >
          <span className="flex size-[40px] shrink-0 items-center justify-center rounded-[10px] bg-(--ml-bg-brand-subtle)">
            <Icon name="medicine" size={22} className="text-(--ml-icon-brand)" />
          </span>
          <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
            <span className="t-m-label-strong flex flex-wrap items-center gap-[6px] text-(--ml-text-primary)">
              {variantTitle(v, locale)}
              {v.rx && (
                <Badge tone="warning" showIcon={false}>
                  {t("pharmacy.rx")}
                </Badge>
              )}
            </span>
            <span className="t-m-caption text-(--ml-text-secondary)">
              {t("checkout.itemDetail", { qty: qtyText, price: priceText, pharmacy: ph.name })}
            </span>
          </span>
          <span className="t-m-label-strong shrink-0 text-(--ml-text-primary)">
            {money(quoteNow.medicine, locale)}
          </span>
        </div>
        {sections.map((s, i) => (
          <section
            key={s.key}
            aria-labelledby={`${ids}-h-${s.key}`}
            data-testid={`step-${s.key}`}
            className="flex flex-col gap-[10px] pt-(--ml-space-20)"
          >
            <StepHeading id={`${ids}-h-${s.key}`} n={i + 1} title={s.title} />
            {s.body}
          </section>
        ))}
        <section aria-label={t("checkout.total")} className="pt-(--ml-space-20)">
          <dl className="m-0 flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16)">
            <Row
              label={t("checkout.medicineLine", { n: formatNumber(n, locale), price: priceText })}
              value={amount(quoteNow.medicine)}
            />
            <Row label={deliveryLine} value={amount(quoteNow.courierFee)} />
            <Row label={t("checkout.serviceFee")} value={money(quoteNow.serviceFee, locale)} />
            <div className="flex items-start justify-between gap-(--ml-space-12) border-t border-(--ml-border-default) pt-(--ml-space-8)">
              <dt className="t-m-body-strong text-(--ml-text-primary)">{t("checkout.total")}</dt>
              <dd className="t-m-h3 m-0 text-(--ml-text-primary)" data-testid="checkout-total">
                {amount(quoteNow.total)}
              </dd>
            </div>
          </dl>
        </section>

        {/* Sticky action (tab bar hidden while mounted). */}
        <div aria-hidden className="h-[150px]" />
        <div
          className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-(--ml-space-8) border-t border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-20) pt-(--ml-space-12) pb-[max(24px,env(safe-area-inset-bottom))] sm:px-(--ml-space-24)"
          data-testid="sticky-action"
        >
          {errorLine}
          <p className="t-m-label m-0 flex items-start justify-between gap-(--ml-space-12)">
            <span className="text-(--ml-text-secondary)">{t("checkout.total")}</span>
            <span className="t-m-label-strong text-(--ml-text-primary)" data-testid="sticky-total">
              {t("checkout.stickyTotal", { total: totalText, method: methodText })}
            </span>
          </p>
          {confirmButton}
          {busyLine}
        </div>
      </div>
      {sampleDialog}
      {walletDialog}
    </PatientPage>
  );
}

// ---------------------------------------------------------------- pieces

function StepHeading({ id, n, title, web }: { id: string; n: number; title: string; web?: boolean }) {
  return (
    <h2
      id={id}
      className={cx(
        "m-0 flex items-center text-(--ml-text-primary)",
        web ? "t-d-h3 gap-[10px]" : "t-m-h3 gap-(--ml-space-8)",
      )}
    >
      <span
        aria-hidden
        className={cx(
          "t-m-caption-strong flex shrink-0 items-center justify-center rounded-full bg-(--ml-bg-inverse) text-(--ml-text-on-brand)",
          web ? "size-[26px]" : "size-[22px]",
        )}
      >
        {n}
      </span>
      {title}
    </h2>
  );
}

function Row({ label, value, valueClass }: { label: ReactNode; value: ReactNode; valueClass?: string }) {
  return (
    <div className="t-m-label flex items-start justify-between gap-(--ml-space-12)">
      <dt className="text-(--ml-text-secondary)">{label}</dt>
      <dd className={cx("m-0 text-right text-(--ml-text-primary)", valueClass)}>{value}</dd>
    </div>
  );
}

function SampleDialog({
  open,
  t,
  current,
  onClose,
  onPick,
}: {
  open: boolean;
  t: TFunction;
  current: string | null;
  onClose: () => void;
  onPick: (file: string) => void;
}) {
  const name = useId();
  const [choice, setChoice] = useState<string>(current ?? SAMPLE_PRESCRIPTIONS[0].file);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      tone="info"
      title={t("checkout.sampleTitle")}
      actions={
        <>
          <Button variant="secondary" size="compact" onClick={onClose}>
            {t("checkout.walletBack")}
          </Button>
          <Button size="compact" icon="check" onClick={() => onPick(choice)} data-testid="sample-attach">
            {t("checkout.sampleUse")}
          </Button>
        </>
      }
    >
      <p className="m-0">{t("checkout.sampleBody")}</p>
      <div
        role="radiogroup"
        aria-label={t("checkout.sampleTitle")}
        className="mt-(--ml-space-12) flex flex-col gap-(--ml-space-8)"
      >
        {SAMPLE_PRESCRIPTIONS.map((s) => (
          <OptionCard
            key={s.file}
            name={name}
            value={s.file}
            checked={choice === s.file}
            onChange={() => setChoice(s.file)}
            icon="prescription"
            title={s.file}
            description={t(s.label)}
          />
        ))}
      </div>
    </Dialog>
  );
}
