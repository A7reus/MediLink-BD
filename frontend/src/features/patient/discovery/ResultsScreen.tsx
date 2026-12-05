"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { PatientPage, PatientPageHeader } from "@/components/shell/Page";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { SelectedMedicineSummary } from "@/components/ui/Commerce";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { PharmacyCard, type Availability } from "@/components/ui/PharmacyCard";
import { RadioGroup } from "@/components/ui/Radio";
import { RadiusSlider } from "@/components/ui/RadiusSlider";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Sheet, SheetHeader } from "@/components/ui/Sheet";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { formatBDT } from "@/domain/core";
import {
  resultsOverview,
  type PharmacyResult,
  type ResultsOverview,
  type StockQuery,
} from "@/domain/medicine/search";
import type { DemoState, MedicineVariant } from "@/domain/types";
import { formatNumber, useLocale, useT, type Locale, type TFunction } from "@/i18n";
import {
  ageLabel,
  areaLabel,
  areaShortLabel,
  distanceLabel,
  kmLabel,
  localMoney,
  medicineName,
  quantityLabel,
  shortPharmacyName,
  unitLabel,
  variantTitle,
} from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useMediaQuery, WEB_QUERY } from "@/lib/use-media-query";
import { clock } from "@/store/clock";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import {
  DEFAULT_RADIUS,
  MAP_RADIUS,
  parseResultsParams,
  pharmacyHref,
  resultsStateHref,
  searchHref,
  type ResultsFilter,
  type ResultsParams,
  type ResultsSort,
} from "../routes";
import { ResultsMap, type MapPinData } from "./ResultsMap";

/** Simulated stock round-trip (handoff: "U03 loading → results after 1 s"). */
export const RESULTS_LOAD_MS = 700;
/** Age of the cached results in the `?demo=error` scenario (34:3546). */
const DEMO_ERROR_AGE_MIN = 6;
const MIN = 60_000;

type Ctx = {
  t: TFunction;
  locale: Locale;
  variant: MedicineVariant;
  qty: number;
  allowPartial: boolean;
  /** Minutes since the cached results were fetched, when showing them after an error. */
  errorAge: number | null;
};

/** Card copy for one result (20:436 / 20:607 / 34:3546). */
function cardContent(r: PharmacyResult, c: Ctx) {
  const { t, locale, variant, qty } = c;
  const unit = variant.unit;
  const qtyText = quantityLabel(qty, unit, locale);
  let availability: Availability;
  let stockLabel: string;
  if (c.errorAge !== null) {
    availability = "stale";
    stockLabel =
      r.available > 0
        ? t("results.mayHaveChanged", { qty: quantityLabel(r.available, unit, locale) })
        : t("results.noneMayHaveChanged");
  } else if (r.level === "full") {
    availability = r.stale ? "stale" : "full";
    stockLabel = t("results.available", { qty: quantityLabel(r.available, unit, locale) });
  } else if (r.level === "partial") {
    availability = "partial";
    stockLabel = c.allowPartial
      ? t("results.partialAllowed", { n: r.available, qty: qtyText })
      : t("results.partial", { n: r.available, qty: qtyText });
  } else {
    availability = "none";
    stockLabel = r.stale
      ? t("results.noneSynced", { age: ageLabel(r.updatedMinutesAgo, locale) })
      : t("results.none");
  }
  const updated =
    c.errorAge !== null
      ? t("results.lastSynced", { age: ageLabel(c.errorAge, locale) })
      : r.stale
        ? t("results.outdated")
        : t("results.updated", { age: ageLabel(r.updatedMinutesAgo, locale) });
  return {
    name: r.pharmacy.name,
    verifiedLabel: t("home.verifiedDemo"),
    distance: t("results.distanceArea", {
      km: distanceLabel(r.pharmacy.distanceKm, locale),
      area: areaLabel(r.pharmacy.area, locale),
    }),
    price: r.price === null ? "—" : localMoney(formatBDT(r.price), locale),
    priceUnit: t("results.perUnit", { unit: unitLabel(unit, 1, locale) }),
    availability,
    stockLabel,
    pickupLabel: t("results.pickup"),
    delivery: r.courierEligible
      ? t("results.courier", { fee: localMoney(formatBDT(r.pharmacy.courier!.fee), locale) })
      : t("results.pickupOnly"),
    updated,
  };
}

/** Quantity U04 should open with: the request, or what a partial match can reserve. */
const detailQty = (r: PharmacyResult, c: Pick<Ctx, "qty" | "allowPartial">) =>
  c.allowPartial && r.level === "partial" ? r.available : c.qty;

function pinData(r: PharmacyResult, c: Ctx): MapPinData {
  const { t, locale, variant, qty } = c;
  const name = shortPharmacyName(r.pharmacy.name);
  const n = formatNumber(r.available, locale);
  const qtyText = quantityLabel(qty, variant.unit, locale);
  const type = r.level === "full" ? "full" : r.level === "partial" ? "partial" : "unavailable";
  const accessibleName =
    type === "full"
      ? t("results.pinFull", { name: r.pharmacy.name, qty: quantityLabel(r.available, variant.unit, locale) })
      : type === "partial"
        ? t("results.pinPartial", { name: r.pharmacy.name, n: r.available, qty: qtyText })
        : t("results.pinNone", { name: r.pharmacy.name });
  return {
    id: r.pharmacy.id,
    point: r.pharmacy.map,
    type,
    label: n,
    selectedLabel: t("results.pinLabelSelected", { name, n: r.available }),
    accessibleName,
    selectedAccessibleName: `${t("results.pinSelected", { name: r.pharmacy.name })} · ${accessibleName}`,
  };
}

const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/**
 * U03 Results — mobile list 20:436 / 20:607 / 33:2141, mobile map 20:609, loading 34:3362,
 * error + map unavailable 34:3546; web split list + map 21:553. Availability is recomputed from
 * the shared store on every change (POS sale, inventory adjustment, PO receipt, order hold in any
 * tab). URL: see `../routes.ts` (variant, qty, radius, view, sort, filter, selected, demo).
 */
export function ResultsScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow(30_000);
  const web = useMediaQuery(WEB_QUERY);
  const p = parseResultsParams(params);
  const variant = state.variants.find((v) => v.id === p.variant) ?? null;
  const qty = p.qty ?? 1;
  const radius = p.radius ?? DEFAULT_RADIUS;
  const allowPartial = p.filters.includes("partial");
  const { profile } = state;
  const liveId = useId();

  const href = (patch: Partial<ResultsParams> = {}) =>
    resultsStateHref({
      variant: variant?.id,
      qty,
      radius,
      view: p.view,
      sort: p.sort,
      filters: p.filters,
      selected: p.selected ?? undefined,
      ...patch,
    });
  const go = (patch: Partial<ResultsParams>) => router.replace(href(patch), { scroll: false });

  // U01 "View on map" (no variant): reopen the last search on the map, else prompt (below).
  const recent = (() => {
    const term = profile.recentSearches[0];
    const d = term ? profile.recentDetails?.[term.toLowerCase()] : undefined;
    return d && state.variants.some((v) => v.id === d.variantId) ? d : null;
  })();
  const redirecting = hydrated && !p.variant && !!recent;
  useEffect(() => {
    if (!hydrated || p.variant || !recent) return;
    router.replace(
      resultsStateHref({ variant: recent.variantId, qty: recent.qty, radius: MAP_RADIUS, view: p.view }),
      { scroll: false },
    );
  }, [hydrated, p.variant, p.view, recent, router]);

  // ---------------------------------------------------------------- loading (simulated round-trip)
  const key = `${variant?.id}|${qty}|${radius}`;
  const [ready, setReady] = useState<{ key: string; at: number } | null>(null);
  useEffect(() => {
    if (!hydrated || !variant) return;
    const id = window.setTimeout(() => setReady({ key, at: clock.now() }), RESULTS_LOAD_MS);
    return () => window.clearTimeout(id);
  }, [key, hydrated, variant]);

  // ---------------------------------------------------------------- error: offline / ?demo=error
  const [offline, setOffline] = useState(
    () => typeof navigator !== "undefined" && navigator.onLine === false,
  );
  const [retrying, setRetrying] = useState(false);
  const [mapFailed, setMapFailed] = useState(false);
  useEffect(() => {
    const off = () => setOffline(true);
    window.addEventListener("offline", off);
    return () => window.removeEventListener("offline", off);
  }, []);
  const error = p.demo === "error" || offline;
  const [snap, setSnap] = useState<{ state: DemoState; at: number } | null>(null);
  if (error && hydrated && !snap)
    setSnap({ state, at: p.demo === "error" ? now - DEMO_ERROR_AGE_MIN * MIN : (ready?.at ?? now) });
  if (!error && snap) setSnap(null);
  const errorAge = error && snap ? Math.max(1, Math.round((now - snap.at) / MIN)) : null;
  const loading =
    p.demo === "loading" || !hydrated || redirecting || (!!variant && ready?.key !== key && !error);

  const retry = () => {
    setRetrying(true);
    window.setTimeout(() => {
      setRetrying(false);
      if (!navigator.onLine) return;
      setOffline(false);
      if (p.demo === "error") go({});
    }, RESULTS_LOAD_MS);
  };

  // ---------------------------------------------------------------- results
  const data = error && snap ? snap.state : state;
  const query: StockQuery | null = variant
    ? {
        variantId: variant.id,
        qty,
        radiusKm: radius,
        filters: {
          pickup: p.filters.includes("pickup"),
          delivery: p.filters.includes("delivery"),
          openNow: p.filters.includes("open"),
        },
        sort: p.sort,
      }
    : null;
  const ov: ResultsOverview | null = query ? resultsOverview(data, query, now, DEFAULT_RADIUS) : null;
  const results = ov?.results ?? [];
  const selectedId =
    p.selected === "none"
      ? null
      : p.selected && results.some((r) => r.pharmacy.id === p.selected)
        ? p.selected
        : (results[0]?.pharmacy.id ?? null);

  // Live stock announcements (another tab or portal changed the shared store).
  const sig = results.map((r) => `${r.pharmacy.id}:${r.available}`).join(",");
  const [prev, setPrev] = useState<{ key: string; sig: string } | null>(null);
  const [live, setLive] = useState("");
  if (!loading && (prev?.key !== key || prev.sig !== sig)) {
    if (prev?.key === key && variant) {
      const changed = results.filter((r) => !prev.sig.split(",").includes(`${r.pharmacy.id}:${r.available}`));
      if (changed.length)
        setLive(
          t("results.updatedLive", {
            summary: changed
              .map((r) => `${r.pharmacy.name} ${quantityLabel(r.available, variant.unit, locale)}`)
              .join(", "),
          }),
        );
    }
    setPrev({ key, sig });
  }

  // Pin → card: scroll the selected card into view (web list).
  const fromPin = useRef(false);
  useEffect(() => {
    if (!fromPin.current || !selectedId) return;
    fromPin.current = false;
    document.getElementById(`card-${selectedId}`)?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  const [sortOpen, setSortOpen] = useState(false);

  // ---------------------------------------------------------------- no medicine chosen
  if (hydrated && !redirecting && !variant) {
    return (
      <PatientPage>
        <div data-testid="screen-patient-results" className="flex flex-col lg:pt-(--ml-space-32)">
          <PatientPageHeader title={t("results.title")} backHref="/patient/" />
          <EmptyState
            title={t("results.pickTitle")}
            illustration="search-empty"
            className="mx-auto"
            actions={
              <Button icon="search" onClick={() => router.push(searchHref())}>
                {t("results.pickCta")}
              </Button>
            }
          >
            {t("results.pickBody")}
          </EmptyState>
        </div>
      </PatientPage>
    );
  }

  const c: Ctx | null = variant ? { t, locale, variant, qty, allowPartial, errorAge } : null;
  const qtyText = variant ? quantityLabel(qty, variant.unit, locale) : "";
  const areaShort = areaShortLabel(profile.area, locale);
  const editHref = variant ? searchHref({ q: variant.name, variant: variant.id, qty, radius }) : searchHref();
  const count = results.length;
  const countText = t(`results.count.${count === 0 ? "none" : count === 1 ? "one" : "other"}`, {
    n: count,
    km: radius,
  });
  const sortName = t(`results.sort.${p.sort}`);
  const view = error || mapFailed ? "list" : p.view;

  const select = (id: string, source: "pin" | "card") => {
    if (id === selectedId) return;
    fromPin.current = source === "pin";
    go({ selected: id });
  };
  const open = (id: string) => {
    const r = results.find((x) => x.pharmacy.id === id);
    if (!r || !variant) return;
    router.push(pharmacyHref(id, { variant: variant.id, qty: detailQty(r, { qty, allowPartial }) }));
  };

  // ---------------------------------------------------------------- shared pieces
  const chips = (
    <div role="group" aria-label={t("results.filters")} className="flex items-center gap-(--ml-space-8)">
      {(
        [
          ["full", t("results.filterFull")],
          ["pickup", t("results.filterPickup")],
          ["delivery", t("results.filterDelivery")],
          ["open", t("results.filterOpen")],
        ] as const
      ).map(([f, label]) => {
        const on = f === "full" ? !allowPartial : p.filters.includes(f);
        return (
          <Chip
            key={f}
            selected={on}
            icon={on ? "check" : undefined}
            onClick={() =>
              go({
                filters: toggle<ResultsFilter>(p.filters, f === "full" ? "partial" : f),
                selected: undefined,
              })
            }
          >
            {label}
          </Chip>
        );
      })}
      <Chip
        icon="sort"
        aria-pressed={undefined}
        aria-haspopup="dialog"
        onClick={() => setSortOpen(true)}
        data-testid="sort-chip"
      >
        {t("results.sortChip", { sort: sortName })}
      </Chip>
    </div>
  );

  const loadingBlock = (
    <div className="flex flex-col gap-(--ml-space-12)" data-testid="results-loading">
      <p
        role="status"
        className="t-m-caption m-0 -mb-(--ml-space-4) flex items-center gap-(--ml-space-8) text-(--ml-text-secondary)"
      >
        <Icon name="refresh" size={16} className="text-(--ml-icon-secondary) motion-safe:animate-spin" />
        {t("results.loading")}
      </p>
      {[0, 1, 2].map((i) => (
        <SkeletonCard key={i} label={t("results.loadingCard")} className="h-[126px] gap-(--ml-space-12)" />
      ))}
    </div>
  );

  const errorBlock = errorAge !== null && (
    <div className="flex flex-col gap-(--ml-space-12)" data-testid="results-error">
      <AlertBanner tone="critical" title={t("results.errorTitle")}>
        {t("results.errorBody", { n: errorAge })}
      </AlertBanner>
      <Button variant="secondary" icon="refresh" fullWidth loading={retrying} onClick={retry}>
        {t("results.retry")}
      </Button>
      {!web && <MapUnavailable t={t} />}
    </div>
  );

  const banners = ov && variant && !error && (
    <>
      {ov.expandedFrom !== null && (
        <AlertBanner
          tone="info"
          title={t("results.expandedTitle", { from: ov.expandedFrom, km: radius })}
          className={cx(web && "px-(--ml-space-16)")}
        >
          {t("results.expandedBody", { from: ov.expandedFrom, qty: qtyText })}{" "}
          {(() => {
            const courier = ov.all.find((r) => r.level === "full" && r.courierEligible);
            if (!courier) return null;
            return web
              ? t("results.expandedCourierWeb", { name: shortPharmacyName(courier.pharmacy.name) })
              : t("results.expandedCourier");
          })()}
        </AlertBanner>
      )}
      {ov.fullCount === 0 && (
        <NoFullMatch
          t={t}
          title={t("results.noFullTitle", { km: radius, qty: qtyText })}
          body={[
            ov.bestPartial
              ? t("results.noFullBest", {
                  name: shortPharmacyName(ov.bestPartial.pharmacy.name),
                  n: ov.bestPartial.available,
                })
              : "",
            ov.suggestedRadius ? t("results.noFullBody") : t("results.noFullBodyMax"),
          ]
            .filter(Boolean)
            .join(" ")}
          onChangeQty={() => router.push(editHref)}
          suggestedRadius={ov.suggestedRadius}
          onWiden={(km) => go({ radius: km, selected: undefined })}
        />
      )}
    </>
  );

  const cards = c && (
    <div className="flex flex-col gap-(--ml-space-12)">
      {count === 0 && ov && ov.all.length > 0 ? (
        <EmptyState
          title={t("results.noMatchFilters")}
          illustration={null}
          className="max-w-none rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base)"
          actions={
            <Button variant="secondary" onClick={() => go({ filters: [], selected: undefined })}>
              {t("results.clearFilters")}
            </Button>
          }
        >
          {t("results.noMatchFiltersBody")}
        </EmptyState>
      ) : (
        <ul className="m-0 flex list-none flex-col gap-(--ml-space-12) p-0" data-testid="results-list">
          {results.map((r) => (
            <li key={r.pharmacy.id}>
              <PharmacyCard
                id={`card-${r.pharmacy.id}`}
                data-testid={`card-${r.pharmacy.id}`}
                {...cardContent(r, c)}
                selected={web && r.pharmacy.id === selectedId}
                href={pharmacyHref(r.pharmacy.id, { variant: c.variant.id, qty: detailQty(r, c) })}
                onFocus={web ? () => select(r.pharmacy.id, "card") : undefined}
                onMouseEnter={web ? () => select(r.pharmacy.id, "card") : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const hasPartial = results.some((r) => r.level === "partial");
  const footnote =
    c && !error && count > 0
      ? web
        ? hasPartial && !allowPartial
          ? t("results.footnoteWeb", { n: qty, unit: unitLabel(c.variant.unit, 1, locale) })
          : t("results.footnoteDemo")
        : allowPartial && hasPartial
          ? t("results.footnotePartial")
          : hasPartial && ov && ov.fullCount > 0
            ? t("results.footnote", { n: qty, unit: unitLabel(c.variant.unit, 1, locale) })
            : null
      : null;
  const footnoteEl = footnote && (
    <p className="t-m-caption m-0 flex items-start gap-(--ml-space-8) pt-(--ml-space-4) text-(--ml-text-secondary)">
      <Icon name="info" size={16} className="mt-px shrink-0 text-(--ml-icon-secondary)" />
      <span className="min-w-0 flex-1">{footnote}</span>
    </p>
  );

  const pins = c ? results.map((r) => pinData(r, c)) : [];
  const mapProps = {
    pins,
    selectedId,
    onSelect: (id: string) => select(id, "pin"),
    onOpen: open,
    radiusKm: radius,
    expandedFromKm: ov?.expandedFrom ?? null,
    youLabel: t("results.you", { area: areaShort }),
    label: t("results.mapLabel", { area: areaShort }),
    onUnavailable: () => setMapFailed(true),
  };

  const viewToggle = (
    <SegmentedControl<"list" | "map">
      aria-label={t("results.view")}
      value={view}
      onChange={(v) => go({ view: v })}
      options={[
        { value: "list", label: t("results.list"), icon: "list" },
        { value: "map", label: t("results.map"), icon: "map" },
      ]}
    />
  );

  const sortSheet = (
    <Sheet open={sortOpen} onClose={() => setSortOpen(false)} title={t("results.sortTitle")}>
      <div className="flex flex-col gap-(--ml-space-20) px-(--ml-space-20) pb-(--ml-space-24)">
        <RadioGroup<ResultsSort>
          name="results-sort"
          legend={t("results.sortBy")}
          value={p.sort}
          onChange={(s) => go({ sort: s })}
          options={(["availability", "distance", "price"] as const).map((s) => ({
            value: s,
            label: t(`results.sortOption.${s}`),
          }))}
        />
        <RadiusSlider
          value={radius as 2 | 5 | 10 | 20}
          onChange={(km) => go({ radius: km, selected: undefined })}
          label={t("results.radius")}
          formatKm={(km) => kmLabel(km, locale)}
          formatNumber={(n) => formatNumber(n, locale)}
        />
        <Button onClick={() => setSortOpen(false)}>{t("results.done")}</Button>
      </div>
    </Sheet>
  );

  const liveRegion = (
    <div id={liveId} role="status" aria-live="polite" className="sr-only" data-testid="results-live">
      {loading ? "" : `${countText}. ${live}`}
    </div>
  );

  const medicineTitle = variant ? variantTitle(variant, locale) : "";

  // ================================================================ web (≥ 1024): 21:553
  if (web) {
    return (
      <div
        data-testid="screen-patient-results"
        className="-mb-[96px] flex h-[calc(100dvh-72px)] min-h-[560px] flex-col"
      >
        <h1 className="sr-only">{t("results.title")}</h1>
        {liveRegion}
        <div className="flex flex-col gap-(--ml-space-12) border-b border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-32) py-(--ml-space-16)">
          <Breadcrumbs
            items={[
              { label: t("nav.home"), href: "/patient/" },
              { label: t("nav.medicines"), href: "/patient/medicines/" },
              { label: t("results.crumb") },
            ]}
          />
          <div className="flex flex-wrap items-center gap-(--ml-space-16)">
            {variant && (
              <QuerySummary
                t={t}
                medicine={medicineTitle}
                qty={qtyText}
                area={areaLabel(profile.area, locale)}
                radius={kmLabel(radius, locale)}
                onEdit={() => router.push(editHref)}
                onRadius={() => setSortOpen(true)}
              />
            )}
            <span className="min-w-0 flex-1" />
            {!error && chips}
          </div>
        </div>
        <div className="flex min-h-0 flex-1">
          <div className="flex w-[440px] shrink-0 flex-col gap-(--ml-space-12) overflow-y-auto border-r border-(--ml-border-default) bg-(--ml-bg-patient) pt-(--ml-space-20) pr-(--ml-space-24) pb-[96px] pl-(--ml-space-32) xl:w-[520px]">
            {!loading && !error && (
              <div className="flex items-center gap-(--ml-space-12)">
                <h2
                  className="t-d-h3 m-0 min-w-0 flex-1 text-(--ml-text-primary)"
                  data-testid="results-count"
                >
                  {countText}
                </h2>
                <p className="t-m-caption m-0 whitespace-nowrap text-(--ml-text-secondary)">
                  {t("results.sortedBy", { sort: sortName })}
                </p>
              </div>
            )}
            {loading ? (
              loadingBlock
            ) : (
              <>
                {errorBlock}
                {banners}
                {cards}
                {footnoteEl}
              </>
            )}
          </div>
          <div className="relative min-w-0 flex-1">
            {error || mapFailed ? (
              <div className="flex h-full items-center justify-center p-(--ml-space-32)">
                <MapUnavailable t={t} className="w-full max-w-[480px]" />
              </div>
            ) : (
              variant &&
              !loading && (
                <ResultsMap
                  {...mapProps}
                  initial="fit"
                  className="h-full"
                  controlsClassName="right-[15px] top-1/2 -translate-y-1/2"
                  overlay={
                    <Legend
                      t={t}
                      qty={qtyText}
                      className="absolute top-(--ml-space-16) right-(--ml-space-16) z-[4]"
                    />
                  }
                />
              )
            )}
          </div>
        </div>
        {sortSheet}
      </div>
    );
  }

  // ================================================================ mobile / tablet: map (20:609)
  const summary = variant && (
    <SelectedMedicineSummary
      medicine={medicineTitle}
      query={t("results.summaryQuery", {
        qty: qtyText,
        area: areaShort,
        km: kmLabel(radius, locale).replace(" ", "\u00a0"),
      })}
      onEdit={() => router.push(editHref)}
      editLabel={t("results.edit")}
    />
  );

  if (view === "map" && variant && !loading) {
    const selected = results.find((r) => r.pharmacy.id === selectedId) ?? null;
    const sheet = (
      <section
        aria-labelledby={`${liveId}-sheet`}
        className="shadow-ml-3 rounded-t-[16px] bg-(--ml-bg-base)"
        data-testid="map-sheet"
      >
        <SheetHeader
          titleId={`${liveId}-sheet`}
          title={
            selected
              ? t("results.selectedPharmacy")
              : t(`results.nearArea.${count === 1 ? "one" : "other"}`, { n: count, area: areaShort })
          }
          onClose={selected ? () => go({ selected: "none" }) : undefined}
          closeLabel={t("results.clearSelection")}
        />
        {selected && c && (
          <div className="px-(--ml-space-16) pb-(--ml-space-16)">
            <PharmacyCard
              data-testid={`sheet-card-${selected.pharmacy.id}`}
              {...cardContent(selected, c)}
              selected
              href={pharmacyHref(selected.pharmacy.id, {
                variant: c.variant.id,
                qty: detailQty(selected, c),
              })}
            />
          </div>
        )}
      </section>
    );
    return (
      <div
        data-testid="screen-patient-results"
        className="flex min-h-[520px] flex-1 flex-col max-sm:-mb-(--ml-space-16)"
      >
        <h1 className="sr-only">{t("results.title")}</h1>
        {liveRegion}
        <ResultsMap
          {...mapProps}
          initial="selected"
          className="min-h-[520px] flex-1"
          insets={{ t: 139, r: 0, b: selected ? 236 : 64, l: 0 }}
          edgeCluster
          edgeLabel={(hidden) =>
            t("results.edgeCluster", { n: hidden.length, labels: hidden.map((h) => h.label).join(" · ") })
          }
          edgeAccessibleName={(hidden) => t("results.edgeClusterLabel", { n: hidden.length })}
          controlsClassName="right-[9px] top-[239px]"
          overlay={
            <div className="pointer-events-none absolute inset-x-0 top-0 z-[4] flex flex-col gap-(--ml-space-8) px-(--ml-space-12) pt-(--ml-space-24)">
              <div className="pointer-events-auto flex items-center gap-(--ml-space-8)">
                <IconButton
                  icon="back"
                  label={t("shell.back")}
                  className="bg-(--ml-bg-base)"
                  onClick={() => go({ view: "list" })}
                />
                <SelectedMedicineSummary
                  className="min-w-0 flex-1"
                  medicine={medicineName(variant, locale)}
                  query={t("results.summaryQueryMap", { qty: qtyText, km: kmLabel(radius, locale) })}
                  onEdit={() => router.push(editHref)}
                  editLabel={t("results.edit")}
                />
              </div>
              <div className="pointer-events-auto flex justify-end">{viewToggle}</div>
            </div>
          }
          bottomOverlay={sheet}
        />
      </div>
    );
  }

  // ================================================================ mobile / tablet: list
  return (
    <PatientPage>
      <div data-testid="screen-patient-results" className="flex flex-col pb-(--ml-space-24)">
        {liveRegion}
        <PatientPageHeader title={t("results.title")} backHref={editHref} className="pb-(--ml-space-4)!" />
        {summary}
        {loading ? (
          <div className="pt-(--ml-space-16)">{loadingBlock}</div>
        ) : error ? (
          <div className="flex flex-col gap-(--ml-space-12) pt-(--ml-space-12)">
            {errorBlock}
            {cards}
          </div>
        ) : (
          <>
            <div className="-mx-(--ml-space-20) [scrollbar-width:none] overflow-x-auto px-(--ml-space-20) py-(--ml-space-12) sm:-mx-(--ml-space-24) sm:px-(--ml-space-24)">
              {chips}
            </div>
            <div className="flex items-center gap-(--ml-space-12) pt-(--ml-space-4) pb-(--ml-space-12)">
              <h2
                className="t-m-label-strong m-0 min-w-0 flex-1 text-(--ml-text-primary)"
                data-testid="results-count"
              >
                {countText}
              </h2>
              {viewToggle}
            </div>
            <div className="flex flex-col gap-(--ml-space-12)">
              {banners}
              {cards}
              {footnoteEl}
            </div>
          </>
        )}
      </div>
      {sortSheet}
    </PatientPage>
  );
}

// ---------------------------------------------------------------- pieces

function NoFullMatch({
  t,
  title,
  body,
  onChangeQty,
  suggestedRadius,
  onWiden,
}: {
  t: TFunction;
  title: string;
  body: string;
  onChangeQty: () => void;
  suggestedRadius: number | null;
  onWiden: (km: 2 | 5 | 10 | 20) => void;
}) {
  return (
    <div
      role="status"
      data-testid="no-full-match"
      className="flex flex-col gap-(--ml-space-12) rounded-(--ml-radius-md) border border-(--ml-status-warning-border) bg-(--ml-status-warning-bg) px-[14px] py-(--ml-space-16) lg:p-(--ml-space-16)"
    >
      <div className="flex items-start gap-(--ml-space-12)">
        <Icon name="alert" size={20} className="text-(--ml-status-warning-fg)" />
        <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
          <p className="t-m-body-strong m-0 text-(--ml-text-primary)">{title}</p>
          <p className="t-m-caption m-0 text-(--ml-text-secondary)">{body}</p>
        </div>
      </div>
      <div className="flex gap-(--ml-space-8)">
        <Button variant="secondary" className="min-w-0 flex-1 px-(--ml-space-12)" onClick={onChangeQty}>
          {t("results.changeQty")}
        </Button>
        {suggestedRadius && (
          <Button
            icon="route"
            className="min-w-0 flex-1 px-(--ml-space-12)"
            onClick={() => onWiden(suggestedRadius as 2 | 5 | 10 | 20)}
          >
            {t("results.searchKm", { km: suggestedRadius })}
          </Button>
        )}
      </div>
    </div>
  );
}

function MapUnavailable({ t, className }: { t: TFunction; className?: string }) {
  return (
    <div
      data-testid="map-unavailable"
      className={cx(
        "flex h-[160px] flex-col items-center justify-center gap-(--ml-space-8) rounded-(--ml-radius-lg) border border-dashed border-(--ml-border-strong) bg-(--ml-bg-subtle) p-(--ml-space-16) text-center",
        className,
      )}
    >
      <Icon name="map" size={28} className="text-(--ml-icon-secondary)" />
      <p className="t-m-label-strong m-0 text-(--ml-text-secondary)">{t("results.mapUnavailable")}</p>
      <p className="t-m-caption m-0 text-(--ml-text-tertiary)">{t("results.mapUnavailableBody")}</p>
    </div>
  );
}

function Legend({ t, qty, className }: { t: TFunction; qty: string; className?: string }) {
  const swatch = "size-[12px] rounded-[2px]";
  return (
    <div
      className={cx(
        "shadow-ml-2 flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-md) border border-(--ml-border-default) bg-(--ml-bg-base) px-[14px] py-(--ml-space-12)",
        className,
      )}
      data-testid="map-legend"
    >
      <p className="t-m-caption-strong m-0 text-(--ml-text-primary)">{t("results.legendTitle", { qty })}</p>
      <ul className="m-0 flex list-none items-center gap-(--ml-space-12) p-0">
        <li className="t-m-caption flex items-center gap-(--ml-space-4) text-(--ml-text-secondary)">
          <span aria-hidden className={cx(swatch, "bg-(--ml-bg-brand)")} />
          {t("results.legendFull")}
        </li>
        <li className="t-m-caption flex items-center gap-(--ml-space-4) text-(--ml-text-secondary)">
          <span
            aria-hidden
            className={cx(swatch, "border-2 border-(--ml-status-warning-fg) bg-(--ml-bg-base)")}
          />
          {t("results.legendPartial")}
        </li>
        <li className="t-m-caption flex items-center gap-(--ml-space-4) text-(--ml-text-secondary)">
          <span
            aria-hidden
            className={cx(swatch, "border border-dashed border-(--ml-border-strong) bg-(--ml-bg-muted)")}
          />
          {t("results.legendNone")}
        </li>
      </ul>
      <p className="t-m-caption m-0 text-(--ml-text-tertiary)">{t("results.legendNote")}</p>
    </div>
  );
}

/** Web toolbar query summary (21:553): medicine · quantity · near · radius · Edit search. */
function QuerySummary({
  t,
  medicine,
  qty,
  area,
  radius,
  onEdit,
  onRadius,
}: {
  t: TFunction;
  medicine: string;
  qty: string;
  area: string;
  radius: string;
  onEdit: () => void;
  onRadius: () => void;
}) {
  const cell = "flex flex-col border-r border-(--ml-border-default) px-(--ml-space-16) py-(--ml-space-8)";
  const label = "t-m-caption text-(--ml-text-secondary)";
  const value = "t-m-label-strong flex items-center gap-[6px] whitespace-nowrap text-(--ml-text-primary)";
  return (
    <dl
      className="m-0 flex items-center overflow-hidden rounded-[10px] border border-(--ml-border-strong) bg-(--ml-bg-base)"
      data-testid="query-summary"
    >
      <div className={cell}>
        <dt className={label}>{t("results.qMedicine")}</dt>
        <dd className={cx(value, "m-0")}>
          <Icon name="medicine" size={16} className="text-(--ml-icon-brand)" />
          {medicine}
        </dd>
      </div>
      <div className={cell}>
        <dt className={label}>{t("results.qQuantity")}</dt>
        <dd className={cx(value, "m-0")}>{qty}</dd>
      </div>
      <div className={cell}>
        <dt className={label}>{t("results.qNear")}</dt>
        <dd className={cx(value, "m-0")}>
          <Icon name="location" size={16} className="text-(--ml-icon-brand)" />
          {area}
        </dd>
      </div>
      <div className={cell}>
        <dt className={label}>{t("results.qRadius")}</dt>
        <dd className="m-0">
          <button
            type="button"
            onClick={onRadius}
            aria-haspopup="dialog"
            className={cx(value, "cursor-pointer rounded-(--ml-radius-xs) hover:underline")}
          >
            <Icon name="route" size={16} className="text-(--ml-icon-brand)" />
            {radius}
          </button>
        </dd>
      </div>
      <div className="px-(--ml-space-8)">
        <Button variant="quiet" size="compact" icon="edit" onClick={onEdit}>
          {t("results.editSearch")}
        </Button>
      </div>
    </dl>
  );
}
