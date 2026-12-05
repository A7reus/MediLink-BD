"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useId, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { PatientPage, PatientPageHeader } from "@/components/shell/Page";
import { useHideTabBar } from "@/components/shell/PatientShell";
import { Badge } from "@/components/ui/Badge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button, ButtonLink } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { OptionCard } from "@/components/ui/OptionCard";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { Sheet } from "@/components/ui/Sheet";
import { Skeleton, SkeletonCard } from "@/components/ui/Skeleton";
import { TotalsRow } from "@/components/ui/TotalsRow";
import { formatBDT } from "@/domain/core";
import { quote } from "@/domain/medicine/orders";
import { pharmacyListings, pharmacyResult, type PharmacyListing } from "@/domain/medicine/search";
import type { Fulfilment, MedicineVariant, Pharmacy } from "@/domain/types";
import { formatNumber, useLocale, useT, type Locale, type TFunction } from "@/i18n";
import {
  ageLabel,
  areaShortLabel,
  clockLabel,
  descriptorLabel,
  aerialDistanceLabel,
  distanceLabel,
  etaLabel,
  localMoney,
  medicineName,
  quantityLabel,
  shortPharmacyName,
  unitLabel,
  variantTitle,
} from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useMediaQuery, WEB_QUERY } from "@/lib/use-media-query";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { checkoutHref, MAP_RADIUS, pharmacyHref, resultsHref, resultsStateHref } from "../routes";
import { MapSnippet } from "./MapSnippet";

type SheetKind = "more" | "directions" | "call" | "hours";
const LOW_STOCK = 5;
/** Rows in the mobile "Also in stock here" list before "Show all". */
const ALSO_ROWS = 4;

/** Stable fake 4-digit suffix for the demo phone number. */
const demoPhone = (id: string) =>
  String([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9000, 7) + 1000);

const money = (paisa: number, locale: Locale) => localMoney(formatBDT(paisa), locale);

function parseQty(raw: string | null): number | null {
  if (raw === null || !/^\d+$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 ? n : null;
}

/** Second line of a product row (28:3038 list / 28:3534 table). */
function listingNote(l: PharmacyListing, t: TFunction, locale: Locale, web: boolean, selected: boolean) {
  const v = l.variant;
  if (v.coldChain) return t("pharmacy.coldChain");
  if (v.rx) return web && l.available > 0 ? t("pharmacy.rxReview") : t("pharmacy.rxRequired");
  const ownGeneric = !v.name.toLowerCase().startsWith(v.generic.toLowerCase());
  if (web) {
    if (selected) return t("pharmacy.genericYourSearch");
    return ownGeneric ? descriptorLabel(v.generic, locale) : t("pharmacy.generic");
  }
  const per = t("results.perUnit", { unit: unitLabel(v.unit, 1, locale) });
  return ownGeneric ? `${descriptorLabel(v.generic, locale)} · ${per}` : per;
}

/**
 * U04 Pharmacy details — mobile 28:3038 (default) / 28:3205 (insufficient stock), web 28:3534.
 * URL: `?id=<pharmacyId>[&variant=<id>&qty=<n>][&fulfilment=pickup|courier]` (see `../routes.ts`).
 * Availability, price and "Updated N min ago" are live from the shared store; Continue only
 * navigates to checkout (F06), which re-checks stock and price.
 */
export function PharmacyScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow(30_000);
  const web = useMediaQuery(WEB_QUERY);
  const ids = useId();
  const [sheet, setSheet] = useState<SheetKind | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [qtyValid, setQtyValid] = useState(true);

  const id = params.get("id") ?? "";
  const pharmacy = state.pharmacies.find((p) => p.id === id) ?? null;
  const variant = state.variants.find((v) => v.id === params.get("variant")) ?? null;
  const qty = parseQty(params.get("qty")) ?? 1;
  const result = pharmacy && variant ? pharmacyResult(state, pharmacy.id, variant.id, qty, now) : null;
  const courierOk = !!result?.courierEligible;
  const fParam = params.get("fulfilment");
  const fulfilment: Fulfilment =
    fParam === "pickup"
      ? "pickup"
      : fParam === "courier" && courierOk
        ? "courier"
        : courierOk
          ? "courier"
          : "pickup";

  useHideTabBar(hydrated && !!pharmacy);

  const replace = (p: { variant?: string; qty?: number; fulfilment?: Fulfilment }) =>
    router.replace(
      pharmacyHref(id, {
        variant: p.variant ?? variant?.id,
        qty: p.qty ?? qty,
        fulfilment: p.fulfilment ?? (fParam === "pickup" || fParam === "courier" ? fulfilment : undefined),
      }),
      { scroll: false },
    );

  const resultsBack = variant
    ? resultsHref({ variant: variant.id, qty, radius: MAP_RADIUS })
    : "/patient/results/";

  // ---------------------------------------------------------------- loading
  if (!hydrated) {
    return (
      <PatientPage>
        <div data-testid="screen-patient-pharmacy" className="flex flex-col gap-(--ml-space-16)" aria-busy>
          <PatientPageHeader title={t("pharmacy.title")} backHref="history" />
          <div className="flex items-center gap-(--ml-space-12)">
            <Skeleton className="size-[52px] rounded-(--ml-radius-lg)" />
            <div className="flex flex-1 flex-col gap-(--ml-space-8)">
              <Skeleton className="h-[24px] w-3/4" />
              <Skeleton className="h-[14px] w-1/2" />
            </div>
          </div>
          <SkeletonCard className="h-[260px]" />
          <SkeletonCard className="h-[180px]" />
        </div>
      </PatientPage>
    );
  }

  // ---------------------------------------------------------------- not found
  if (!pharmacy) {
    return (
      <PatientPage>
        <div data-testid="screen-patient-pharmacy" className="flex flex-col items-center">
          <div className="w-full">
            <PatientPageHeader title={t("pharmacy.title")} backHref={resultsBack} />
          </div>
          <EmptyState
            title={t("pharmacy.notFoundTitle")}
            actions={
              <ButtonLink href={resultsBack} icon="back" variant="secondary">
                {t("pharmacy.backToResults")}
              </ButtonLink>
            }
          >
            {t("pharmacy.notFoundBody")}
          </EmptyState>
        </div>
      </PatientPage>
    );
  }

  // ---------------------------------------------------------------- derived
  const listings = pharmacyListings(state, pharmacy.id, now);
  const unit = variant?.unit ?? "tablet";
  const available = result?.available ?? 0;
  const enough = !!result && available >= qty;
  const q = result && variant ? quote(state, pharmacy.id, variant.id, qty, fulfilment, now) : null;
  const canContinue = !!q && enough && qtyValid && (q?.unitPrice ?? 0) > 0;
  const qtyText = quantityLabel(qty, unit, locale);
  const name = pharmacy.name;
  const shortName = shortPharmacyName(name);
  const area = areaShortLabel(state.profile.area, locale);
  const km = distanceLabel(pharmacy.distanceKm, locale);
  const aerial = aerialDistanceLabel(pharmacy.distanceKm, locale);
  // Figma writes the full time ("11:00 pm"); Bangla uses the spoken form.
  const closes = locale === "en" ? pharmacy.closesAt : clockLabel(pharmacy.closesAt, locale);
  const href = canContinue
    ? checkoutHref({ pharmacy: pharmacy.id, variant: variant!.id, qty, fulfilment })
    : null;
  const pickVariant = (v: MedicineVariant) => {
    setShowAll(false);
    replace({ variant: v.id, qty: 1, fulfilment: undefined });
  };

  // ---------------------------------------------------------------- pieces
  const openLine = (
    <span
      className={cx(
        "t-m-caption flex items-center gap-[6px]",
        pharmacy.openNow ? "text-(--ml-status-success-fg)" : "text-(--ml-text-secondary)",
      )}
    >
      <Icon name="clock" size={16} />
      {pharmacy.openNow ? t("pharmacy.openCloses", { time: closes }) : t("pharmacy.closed")}
    </span>
  );

  const stockBanner = result && variant && (
    <div
      data-testid="stock-banner"
      className={cx(
        "flex flex-wrap items-center gap-x-(--ml-space-8) gap-y-(--ml-space-2) rounded-(--ml-radius-md) px-(--ml-space-12) py-(--ml-space-8) lg:rounded-[10px] lg:px-[14px] lg:py-[10px]",
        enough ? "bg-(--ml-status-success-bg)" : "bg-(--ml-status-warning-bg)",
      )}
    >
      <Icon
        name={enough ? "check" : "alert"}
        size={web ? 18 : 16}
        className={enough ? "text-(--ml-status-success-fg)" : "text-(--ml-status-warning-fg)"}
      />
      <p
        className={cx(
          "t-m-label-strong m-0 min-w-0 flex-1",
          enough ? "text-(--ml-status-success-fg)" : "text-(--ml-status-warning-fg)",
        )}
      >
        {enough
          ? web
            ? t("pharmacy.enoughFor", {
                qty: quantityLabel(available, unit, locale),
                n: formatNumber(qty, locale),
              })
            : t("results.available", { qty: quantityLabel(available, unit, locale) })
          : available > 0
            ? t("results.partial", { n: available, qty: qtyText })
            : t("results.none")}
      </p>
      {web && (
        <p className="t-m-caption m-0 whitespace-nowrap text-(--ml-text-secondary)">
          {result.stale
            ? t("results.outdated")
            : t("pharmacy.stockUpdated", { age: ageLabel(result.updatedMinutesAgo, locale) })}
        </p>
      )}
    </div>
  );

  const errorId = `${ids}-qty-error`;
  const insufficient = !!result && !enough && variant && (
    <div className="flex flex-col gap-(--ml-space-8)" data-testid="insufficient">
      <p id={errorId} className="t-m-caption m-0 text-(--ml-status-critical-fg)">
        {available > 0
          ? t("pharmacy.cantFill", { name: shortName, qty: qtyText, n: formatNumber(available, locale) })
          : t("pharmacy.cantFillNone", { name: shortName })}
      </p>
      <div className="flex gap-(--ml-space-8)">
        {available > 0 && (
          <Button
            variant="secondary"
            size="compact"
            className="min-w-0 flex-1"
            onClick={() => replace({ qty: available })}
          >
            {t("pharmacy.useN", { qty: quantityLabel(available, unit, locale) })}
          </Button>
        )}
        <ButtonLink
          href={resultsHref({ variant: variant.id, qty, radius: MAP_RADIUS })}
          variant="secondary"
          size="compact"
          icon="list"
          className="min-w-0 flex-1"
        >
          {t("pharmacy.seeFull")}
        </ButtonLink>
      </div>
    </div>
  );

  const stepper = variant && result && (
    <QuantityStepper
      value={qty}
      onChange={(n) => replace({ qty: n })}
      unit={unitLabel(unit, qty, locale)}
      min={1}
      max={Math.max(1, enough ? available : qty)}
      label={t("pharmacy.quantityOf", { name: medicineName(variant, locale) })}
      locale={locale}
      onValidityChange={setQtyValid}
      describedBy={enough ? `${ids}-qty-limit` : errorId}
      className={cx(
        !enough &&
          "outline-2 -outline-offset-2 outline-(--ml-status-critical-fg) [&_input]:text-(--ml-status-critical-fg)",
      )}
    />
  );
  const qtyLimit = enough && (
    <span id={`${ids}-qty-limit`} className="sr-only">
      {t("pharmacy.qtyLimit", { qty: quantityLabel(available, unit, locale) })}
    </span>
  );

  const courierNote = !variant
    ? ""
    : courierOk
      ? web
        ? t("pharmacy.courierEligible", { eta: etaLabel(pharmacy.courier!.eta, locale, true) })
        : etaLabel(pharmacy.courier!.eta, locale)
      : variant.coldChain && pharmacy.courier?.available
        ? t("pharmacy.courierColdChain")
        : t("pharmacy.courierNone");
  const fulfilmentGroup = result && enough && (
    <fieldset className="m-0 flex min-w-0 flex-1 flex-col gap-[6px] border-0 p-0 lg:gap-[6px]">
      <legend className="t-m-label-strong lg:t-m-label mb-(--ml-space-8) p-0 text-(--ml-text-primary) lg:mb-[6px] lg:text-(--ml-text-secondary)">
        {t("pharmacy.fulfilment")}
      </legend>
      <div className="flex flex-col gap-(--ml-space-8) lg:flex-row lg:items-start lg:gap-(--ml-space-12)">
        <OptionCard
          name={`${ids}-fulfilment`}
          value="pickup"
          checked={fulfilment === "pickup"}
          onChange={() => replace({ fulfilment: "pickup" })}
          icon="pickup"
          title={t("pharmacy.pickup")}
          description={t(web ? "pharmacy.pickupHoldWeb" : "pharmacy.pickupHold", {
            h: pharmacy.pickupHoldHours,
          })}
          meta={t("pharmacy.free")}
          className="lg:flex-1"
        />
        <OptionCard
          name={`${ids}-fulfilment`}
          value="courier"
          checked={fulfilment === "courier"}
          disabled={!courierOk}
          onChange={() => replace({ fulfilment: "courier" })}
          icon="delivery"
          title={t(web ? "pharmacy.courierWeb" : "pharmacy.courier")}
          description={courierNote}
          meta={courierOk ? money(pharmacy.courier!.fee, locale) : undefined}
          className="lg:flex-1"
        />
      </div>
    </fieldset>
  );

  const priceBlock = result && variant && (
    <div className="flex shrink-0 flex-col items-end">
      <p className="t-m-h3 lg:t-d-h2 m-0 text-(--ml-text-primary)">
        {result.price === null ? "—" : money(result.price, locale)}
      </p>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">
        {t("results.perUnit", { unit: unitLabel(unit, 1, locale) })}
      </p>
    </div>
  );

  /** The requested medicine, or a prompt when none / not listed here. */
  const requestCard = (
    <section
      aria-labelledby={`${ids}-req`}
      data-testid="request-card"
      className={cx(
        "flex flex-col gap-(--ml-space-12) rounded-(--ml-radius-lg) bg-(--ml-bg-base) p-(--ml-space-16) lg:gap-(--ml-space-16) lg:rounded-(--ml-radius-xl) lg:p-(--ml-space-24)",
        result && !enough
          ? "border border-(--ml-status-warning-border)"
          : "border-2 border-(--ml-border-brand)",
      )}
    >
      {variant && result ? (
        <>
          <div className="flex items-start gap-(--ml-space-12)">
            <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
              <p className="t-m-caption m-0 text-(--ml-text-secondary)">
                {web ? t("pharmacy.yourRequest") : t("pharmacy.searchedFor")}
              </p>
              <h2 id={`${ids}-req`} className="t-m-body-strong lg:t-d-h2 m-0 text-(--ml-text-primary)">
                {variantTitle(variant, locale)}
              </h2>
              {variant.rx && (
                <span className="flex flex-wrap items-center gap-(--ml-space-8) pt-(--ml-space-4)">
                  <Badge tone="warning" showIcon={false}>
                    {t("pharmacy.rx")}
                  </Badge>
                  <span className="t-m-caption text-(--ml-text-secondary)">{t("pharmacy.rxReview")}</span>
                </span>
              )}
            </div>
            {priceBlock}
          </div>
          {stockBanner}
          {!web && (
            <p className="t-m-caption m-0 text-(--ml-text-secondary)">
              {result.stale
                ? t("results.outdated")
                : t("results.updated", { age: ageLabel(result.updatedMinutesAgo, locale) })}
            </p>
          )}
          {web ? (
            <div className="flex items-center gap-(--ml-space-24)">
              <div className="flex shrink-0 flex-col gap-[6px] self-center">
                <span className="t-m-label text-(--ml-text-secondary)" aria-hidden>
                  {t("pharmacy.quantity")}
                </span>
                {stepper}
                {qtyLimit}
              </div>
              {fulfilmentGroup}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-(--ml-space-12)">
                <span className="t-m-label-strong text-(--ml-text-primary)" aria-hidden>
                  {t("pharmacy.quantity")}
                </span>
                {stepper}
                {qtyLimit}
              </div>
              {fulfilmentGroup}
            </>
          )}
          {insufficient}
        </>
      ) : (
        <div className="flex items-start gap-(--ml-space-12)">
          <Icon name="medicine" size={24} className="text-(--ml-icon-brand)" />
          <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
            <h2 id={`${ids}-req`} className="t-m-h3 m-0 text-(--ml-text-primary)">
              {variant ? variantTitle(variant, locale) : t("pharmacy.chooseFirst")}
            </h2>
            <p className="t-m-caption m-0 text-(--ml-text-secondary)" data-testid="choose-prompt">
              {variant
                ? `${t("pharmacy.notListed")}. ${t("pharmacy.choosePrompt")}`
                : t("pharmacy.choosePrompt")}
            </p>
          </div>
        </div>
      )}
    </section>
  );

  const pinLabel = shortName;
  const map = (
    <MapSnippet
      id={pharmacy.id}
      position={pharmacy.geo}
      pinLabel={pinLabel}
      label={t("pharmacy.mapAlt", { name })}
      distance={aerialDistanceLabel(pharmacy.distanceKm, locale)}
      openHref={resultsStateHref({
        variant: variant?.id,
        qty,
        radius: MAP_RADIUS,
        view: "map",
        selected: pharmacy.id,
      })}
      className={web ? "h-[240px]" : "h-[160px]"}
    />
  );

  const stickySummary =
    !variant || !result
      ? t("pharmacy.chooseFirst")
      : !enough
        ? t("pharmacy.notEnough", { qty: qtyText })
        : q &&
          [
            t("pharmacy.stickyTotal", {
              n: formatNumber(qty, locale),
              price: money(q.unitPrice, locale),
              total: money(q.medicine, locale),
            }),
            fulfilment === "courier"
              ? t("pharmacy.stickyCourier", { fee: money(q.courierFee, locale) })
              : t("pharmacy.stickyPickup"),
          ].join(" · ");
  const continueButton = href ? (
    <ButtonLink href={href} icon="arrow-right" fullWidth data-testid="reserve-continue">
      {t("pharmacy.reserve")}
    </ButtonLink>
  ) : (
    <Button icon="arrow-right" fullWidth disabled data-testid="reserve-continue">
      {result && !enough ? t("pharmacy.reserveUnavailable") : t("pharmacy.reserve")}
    </Button>
  );

  const sheets = (
    <PharmacySheets
      kind={sheet}
      onClose={() => setSheet(null)}
      onOpen={setSheet}
      t={t}
      pharmacy={pharmacy}
      area={area}
      km={km}
      closes={closes}
    />
  );

  // ================================================================ web (28:3534)
  if (web) {
    return (
      <PatientPage className="pb-(--ml-space-64) lg:max-w-[1248px]">
        <div
          data-testid="screen-patient-pharmacy"
          className="flex flex-col gap-(--ml-space-16) pt-(--ml-space-24)"
        >
          <Breadcrumbs
            items={[
              { label: t("nav.medicines"), href: "/patient/medicines/" },
              { label: t("results.crumb"), href: resultsBack },
              { label: name },
            ]}
          />
          <div className="flex items-start gap-(--ml-space-32)">
            <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-24)">
              <div className="flex items-center gap-(--ml-space-16)">
                <span className="flex size-[64px] shrink-0 items-center justify-center rounded-[14px] bg-(--ml-bg-brand-subtle)">
                  <Icon name="pharmacy" size={32} className="text-(--ml-icon-brand)" />
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-4)">
                  <h1 className="t-d-h1 m-0 text-(--ml-text-primary)">{name}</h1>
                  <div className="flex flex-wrap items-center gap-x-(--ml-space-16) gap-y-(--ml-space-4)">
                    {pharmacy.verified && (
                      <span className="t-m-caption flex items-center gap-[6px] text-(--ml-text-brand-strong)">
                        <Icon name="shield" size={16} />
                        {t("pharmacy.verified")}
                      </span>
                    )}
                    <span className="t-m-caption text-(--ml-text-secondary)">
                      {t("pharmacy.rating", { rating: formatNumber(pharmacy.rating, locale) })}
                    </span>
                    {openLine}
                  </div>
                </div>
                <Button variant="secondary" size="compact" icon="phone" onClick={() => setSheet("call")}>
                  {t("pharmacy.callMock")}
                </Button>
              </div>
              {requestCard}
              <section aria-labelledby={`${ids}-avail`} className="flex flex-col gap-(--ml-space-12)">
                <div className="flex items-center gap-(--ml-space-12)">
                  <h2 id={`${ids}-avail`} className="t-d-h3 m-0 min-w-0 flex-1 text-(--ml-text-primary)">
                    {t("pharmacy.availableTitle")}
                  </h2>
                  <p className="t-m-caption m-0 text-(--ml-text-tertiary)">{t("pharmacy.demoData")}</p>
                </div>
                <InventoryTable
                  t={t}
                  locale={locale}
                  listings={listings}
                  selectedId={result ? variant?.id : undefined}
                  onAdd={pickVariant}
                />
              </section>
            </div>
            <aside className="flex w-[360px] shrink-0 flex-col gap-(--ml-space-16) xl:w-[400px]">
              <section
                aria-labelledby={`${ids}-sum`}
                className="shadow-ml-1 flex flex-col gap-(--ml-space-12) rounded-(--ml-radius-xl) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-24)"
                data-testid="order-summary"
              >
                <h2 id={`${ids}-sum`} className="t-d-h3 m-0 text-(--ml-text-primary)">
                  {t("pharmacy.orderSummary")}
                </h2>
                {q && variant && enough ? (
                  <dl className="m-0 flex flex-col gap-(--ml-space-12)">
                    <SummaryRow
                      label={t("pharmacy.lineItem", {
                        name: medicineName(variant, locale),
                        n: formatNumber(qty, locale),
                      })}
                      value={money(q.medicine, locale)}
                    />
                    <SummaryRow
                      label={
                        fulfilment === "courier" ? t("pharmacy.courierDelivery") : t("pharmacy.pickupLine")
                      }
                      value={fulfilment === "courier" ? money(q.courierFee, locale) : t("pharmacy.free")}
                    />
                    <SummaryRow label={t("pharmacy.serviceFee")} value={money(q.serviceFee, locale)} />
                    <TotalsRow
                      emphasis="total"
                      label={<span className="t-m-label-strong">{t("pharmacy.total")}</span>}
                      value={<span className="t-d-h3">{money(q.total, locale)}</span>}
                      className="items-center pb-0!"
                    />
                  </dl>
                ) : (
                  <p className="t-m-label m-0 text-(--ml-status-critical-fg)" data-testid="summary-blocked">
                    {stickySummary}
                  </p>
                )}
                <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("pharmacy.noHidden")}</p>
                {continueButton}
                <p className="t-m-caption m-0 text-center text-(--ml-text-secondary)">
                  {t("pharmacy.rechecked")}
                </p>
              </section>
              <section
                aria-label={t("pharmacy.location")}
                className="overflow-hidden rounded-(--ml-radius-xl) border border-(--ml-border-default) bg-(--ml-bg-base)"
              >
                {map}
                <div className="flex flex-col gap-(--ml-space-8) p-(--ml-space-16)">
                  <p className="t-m-label m-0 flex items-start gap-(--ml-space-8) text-(--ml-text-primary)">
                    <Icon name="location" size={18} className="shrink-0 text-(--ml-icon-secondary)" />
                    {t("pharmacy.addressFrom", { address: pharmacy.address, km: aerial, area })}
                  </p>
                  <div className="flex items-center gap-(--ml-space-8)">
                    <Button
                      variant="secondary"
                      size="compact"
                      icon="route"
                      onClick={() => setSheet("directions")}
                    >
                      {t("pharmacy.directionsMock")}
                    </Button>
                    <Button variant="quiet" size="compact" icon="clock" onClick={() => setSheet("hours")}>
                      {t("pharmacy.hours")}
                    </Button>
                  </div>
                </div>
              </section>
            </aside>
          </div>
        </div>
        {sheets}
      </PatientPage>
    );
  }

  // ================================================================ mobile / tablet (28:3038 / 28:3205)
  const others = listings.filter((l) => l.variant.id !== variant?.id || !result);
  const inStock = others.filter((l) => l.available > 0);
  const shown = showAll || !result ? others : inStock.slice(0, ALSO_ROWS);
  return (
    <PatientPage>
      <div data-testid="screen-patient-pharmacy" className="flex flex-col gap-(--ml-space-16)">
        <PatientPageHeader
          title={t("pharmacy.title")}
          backHref="history"
          className="pb-0!"
          roleSwitcher={false}
          actions={
            <IconButton
              icon="more"
              label={t("pharmacy.more")}
              variant="ghost"
              className="-mr-[8px]"
              onClick={() => setSheet("more")}
            />
          }
        />
        <div className="-mt-(--ml-space-4) flex flex-col gap-(--ml-space-8)">
          <div className="flex items-center gap-(--ml-space-12)">
            <span className="flex size-[52px] shrink-0 items-center justify-center rounded-(--ml-radius-lg) bg-(--ml-bg-brand-subtle)">
              <Icon name="pharmacy" size={28} className="text-(--ml-icon-brand)" />
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <h2 className="t-m-h1 m-0 text-(--ml-text-primary)" data-testid="pharmacy-name">
                {name}
              </h2>
              <span className="t-m-caption flex items-center gap-[6px] text-(--ml-text-secondary)">
                <Icon name="shield" size={14} className="text-(--ml-icon-brand)" />
                {t("pharmacy.verifiedRating", { rating: formatNumber(pharmacy.rating, locale) })}
              </span>
            </div>
          </div>
          <span className="t-m-caption flex items-center gap-[6px] text-(--ml-text-secondary)">
            <Icon name="location" size={16} className="shrink-0" />
            {t("pharmacy.addressDistance", { address: pharmacy.address, km: aerial })}
          </span>
          {openLine}
        </div>

        {requestCard}

        <section aria-labelledby={`${ids}-loc`} className="flex flex-col gap-(--ml-space-8)">
          <h2 id={`${ids}-loc`} className="t-m-label-strong m-0 text-(--ml-text-secondary)">
            {t("pharmacy.location")}
          </h2>
          <div className="overflow-hidden rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base)">
            {map}
            <div className="flex justify-end gap-(--ml-space-4) px-(--ml-space-8) py-(--ml-space-4)">
              <Button variant="quiet" size="compact" icon="route" onClick={() => setSheet("directions")}>
                {t("pharmacy.directions")}
              </Button>
              <Button variant="quiet" size="compact" icon="phone" onClick={() => setSheet("call")}>
                {t("pharmacy.call")}
              </Button>
            </div>
          </div>
        </section>

        <section aria-labelledby={`${ids}-also`} className="flex flex-col">
          <h2
            id={`${ids}-also`}
            className="t-m-label-strong m-0 border-b border-(--ml-border-default) pb-(--ml-space-8) text-(--ml-text-secondary)"
          >
            {result ? t("pharmacy.alsoInStock") : t("pharmacy.inStockHere")}
          </h2>
          <ul className="m-0 list-none p-0" data-testid="also-in-stock">
            {shown.map((l) => (
              <ListingRow
                key={l.variant.id}
                listing={l}
                t={t}
                locale={locale}
                onSelect={!result ? () => pickVariant(l.variant) : undefined}
              />
            ))}
          </ul>
          {result && !showAll && others.length > shown.length && (
            <Button variant="quiet" size="compact" className="self-start" onClick={() => setShowAll(true)}>
              {t("pharmacy.showAll", { n: others.length })}
            </Button>
          )}
        </section>

        {/* Sticky action (tab bar hidden while mounted). */}
        <div aria-hidden className="h-[112px]" />
        <div
          className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-(--ml-space-8) border-t border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-20) pt-(--ml-space-12) pb-[max(24px,env(safe-area-inset-bottom))] sm:px-(--ml-space-24)"
          data-testid="sticky-action"
        >
          <p
            role="status"
            className={cx(
              "t-m-caption m-0 truncate",
              result && !enough ? "text-(--ml-status-critical-fg)" : "text-(--ml-text-secondary)",
            )}
          >
            {stickySummary}
          </p>
          {continueButton}
        </div>
      </div>
      {sheets}
    </PatientPage>
  );
}

// ---------------------------------------------------------------- pieces

function SummaryRow({ label, value }: { label: ReactNode; value: ReactNode }) {
  return (
    <div className="t-m-label flex items-start justify-between gap-(--ml-space-12)">
      <dt className="text-(--ml-text-secondary)">{label}</dt>
      <dd className="m-0 text-right text-(--ml-text-primary)">{value}</dd>
    </div>
  );
}

function ListingRow({
  listing: l,
  t,
  locale,
  onSelect,
}: {
  listing: PharmacyListing;
  t: TFunction;
  locale: Locale;
  onSelect?: () => void;
}) {
  const v = l.variant;
  const low = l.available > 0 && l.available <= LOW_STOCK;
  const body = (
    <>
      <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
        <span className="flex flex-wrap items-center gap-(--ml-space-8)">
          <span className="t-m-label-strong text-(--ml-text-primary)">{variantTitle(v, locale)}</span>
          {v.rx && (
            <Badge tone="warning" showIcon={false}>
              {t("pharmacy.rx")}
            </Badge>
          )}
        </span>
        <span className="t-m-caption text-(--ml-text-secondary)">
          {listingNote(l, t, locale, false, false)}
        </span>
      </span>
      <span className="flex shrink-0 flex-col items-end gap-(--ml-space-2)">
        <span className="t-m-label-strong text-(--ml-text-primary)">
          {l.price === null ? "—" : money(l.price, locale)}
        </span>
        <span
          className={cx(
            "t-m-caption",
            l.available <= 0
              ? "text-(--ml-text-tertiary)"
              : low
                ? "text-(--ml-status-warning-fg)"
                : "text-(--ml-text-secondary)",
          )}
        >
          {l.available > 0
            ? t("pharmacy.inStockN", { n: formatNumber(l.available, locale) })
            : t("pharmacy.outOfStock")}
        </span>
      </span>
    </>
  );
  const row =
    "flex w-full items-center gap-(--ml-space-12) border-b border-(--ml-border-default) py-(--ml-space-12) text-left";
  return (
    <li>
      {onSelect && l.available > 0 ? (
        <button
          type="button"
          onClick={onSelect}
          aria-label={t("pharmacy.addLabel", { name: variantTitle(v, locale) })}
          className={cx(row, "cursor-pointer bg-transparent hover:bg-(--ml-bg-subtle)")}
        >
          {body}
        </button>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

function InventoryTable({
  t,
  locale,
  listings,
  selectedId,
  onAdd,
}: {
  t: TFunction;
  locale: Locale;
  listings: PharmacyListing[];
  selectedId?: string;
  onAdd: (v: MedicineVariant) => void;
}) {
  const rows = selectedId
    ? [
        ...listings.filter((l) => l.variant.id === selectedId),
        ...listings.filter((l) => l.variant.id !== selectedId),
      ]
    : listings;
  const th = "t-m-caption h-[36px] px-(--ml-space-16) whitespace-nowrap text-(--ml-text-secondary) uppercase";
  const td = "h-[56px] border-t border-(--ml-border-default) px-(--ml-space-16) t-m-label";
  return (
    <div className="overflow-hidden rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base)">
      <table
        className="w-full border-collapse text-left text-(--ml-text-primary)"
        data-testid="inventory-table"
      >
        <caption className="sr-only">{t("pharmacy.availableTitle")}</caption>
        <thead className="bg-(--ml-bg-subtle)">
          <tr>
            <th scope="col" className={th}>
              {t("pharmacy.colProduct")}
            </th>
            <th scope="col" className={cx(th, "w-[120px]")}>
              {t("pharmacy.colUnit")}
            </th>
            <th scope="col" className={cx(th, "text-right")}>
              {t("pharmacy.colPrice")}
            </th>
            <th scope="col" className={cx(th, "w-[140px] text-right")}>
              {t("pharmacy.colAvailable")}
            </th>
            <th scope="col" className={cx(th, "w-[120px]")}>
              <span className="sr-only">{t("pharmacy.colAction")}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((l) => {
            const v = l.variant;
            const sel = v.id === selectedId;
            const low = l.available > 0 && l.available <= LOW_STOCK;
            return (
              <tr
                key={v.id}
                className={sel ? "bg-(--ml-bg-brand-faint)" : undefined}
                data-testid={`row-${v.id}`}
              >
                <th scope="row" className={cx(td, "font-[inherit]")}>
                  <span className="flex flex-col gap-(--ml-space-2)">
                    <span className="flex items-center gap-[6px]">
                      <span className="t-m-label-strong">{variantTitle(v, locale)}</span>
                      {v.rx && (
                        <Badge tone="warning" showIcon={false}>
                          {t("pharmacy.rx")}
                        </Badge>
                      )}
                    </span>
                    <span className="t-m-caption text-(--ml-text-secondary)">
                      {listingNote(l, t, locale, true, sel)}
                    </span>
                  </span>
                </th>
                <td className={td}>{unitLabel(v.unit, 1, locale)}</td>
                <td className={cx(td, "text-right")}>{l.price === null ? "—" : money(l.price, locale)}</td>
                <td
                  className={cx(
                    td,
                    "text-right",
                    l.available <= 0
                      ? "t-m-caption text-(--ml-text-tertiary)"
                      : sel
                        ? "text-(--ml-status-success-fg)"
                        : low
                          ? "text-(--ml-status-warning-fg)"
                          : undefined,
                  )}
                >
                  {l.available > 0 ? formatNumber(l.available, locale) : t("pharmacy.outOfStock")}
                </td>
                <td className={td}>
                  {sel ? (
                    <Badge tone="brand" showIcon={false}>
                      {t("pharmacy.selected")}
                    </Badge>
                  ) : (
                    <Button
                      variant="quiet"
                      size="compact"
                      icon="plus"
                      disabled={l.available <= 0}
                      aria-label={t("pharmacy.addLabel", { name: variantTitle(v, locale) })}
                      onClick={() => onAdd(v)}
                    >
                      {t("pharmacy.add")}
                    </Button>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PharmacySheets({
  kind,
  onClose,
  onOpen,
  t,
  pharmacy,
  area,
  km,
  closes,
}: {
  kind: SheetKind | null;
  onClose: () => void;
  onOpen: (k: SheetKind) => void;
  t: TFunction;
  pharmacy: Pharmacy;
  area: string;
  km: string;
  closes: string;
}) {
  const body = "flex flex-col gap-(--ml-space-16) px-(--ml-space-20) pb-(--ml-space-24)";
  return (
    <>
      <Sheet open={kind === "more"} onClose={onClose} title={t("pharmacy.moreTitle")}>
        <div className={cx(body, "gap-(--ml-space-8)")}>
          <Button variant="secondary" icon="route" fullWidth onClick={() => onOpen("directions")}>
            {t("pharmacy.directionsMock")}
          </Button>
          <Button variant="secondary" icon="phone" fullWidth onClick={() => onOpen("call")}>
            {t("pharmacy.callMock")}
          </Button>
          <Button variant="secondary" icon="clock" fullWidth onClick={() => onOpen("hours")}>
            {t("pharmacy.hours")}
          </Button>
        </div>
      </Sheet>
      <Sheet open={kind === "directions"} onClose={onClose} title={t("pharmacy.directionsTitle")}>
        <div className={body} data-testid="directions-sheet">
          <MapSnippet
            id={pharmacy.id}
            position={pharmacy.geo}
            pinLabel={shortPharmacyName(pharmacy.name)}
            label={t("pharmacy.mapAlt", { name: pharmacy.name })}
            className="h-[220px] rounded-(--ml-radius-lg)"
          />
          <p className="t-m-body m-0 text-(--ml-text-secondary)">
            {t("pharmacy.directionsBody", { area, name: pharmacy.name, km })}
          </p>
          <Button onClick={onClose}>{t("results.done")}</Button>
        </div>
      </Sheet>
      <Sheet open={kind === "call"} onClose={onClose} title={t("pharmacy.contactTitle")}>
        <div className={body} data-testid="call-sheet">
          <p className="t-m-body-strong m-0 text-(--ml-text-primary)">
            {t("pharmacy.phoneDemo", { n: demoPhone(pharmacy.id) })}
          </p>
          <p className="t-m-body m-0 text-(--ml-text-secondary)">{t("pharmacy.contactBody")}</p>
          <Button icon="phone" disabled>
            {t("pharmacy.callDisabled")}
          </Button>
          <Button variant="secondary" onClick={onClose}>
            {t("results.done")}
          </Button>
        </div>
      </Sheet>
      <Sheet open={kind === "hours"} onClose={onClose} title={t("pharmacy.hoursTitle")}>
        <div className={body} data-testid="hours-sheet">
          <p className="t-m-body-strong m-0 text-(--ml-text-primary)">
            {t("pharmacy.hoursToday", { time: closes })}
          </p>
          <p className="t-m-body m-0 text-(--ml-text-secondary)">{t("pharmacy.hoursEveryday")}</p>
          <Button onClick={onClose}>{t("results.done")}</Button>
        </div>
      </Sheet>
    </>
  );
}
