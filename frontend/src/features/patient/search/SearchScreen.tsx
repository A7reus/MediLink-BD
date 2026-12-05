"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useDeferredValue, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Icon } from "@/components/icons/Icon";
import { PatientPage, PatientPageHeader } from "@/components/shell/Page";
import { useHideTabBar, usePatientShell } from "@/components/shell/PatientShell";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Chip } from "@/components/ui/Chip";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { LocationPicker } from "@/components/ui/LocationPicker";
import { MedicineSuggestion } from "@/components/ui/MedicineSuggestion";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { RADIUS_STOPS, RadiusSlider, type RadiusKm } from "@/components/ui/RadiusSlider";
import { SearchBar } from "@/components/ui/SearchBar";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { Skeleton } from "@/components/ui/Skeleton";
import { useListPresence } from "@/components/ui/motion";
import { searchMedicines, stockPreview } from "@/domain/medicine/search";
import type { Locale, MedicineVariant } from "@/domain/types";
import { formatNumber, useLocale, useT, type TFunction } from "@/i18n";
import {
  areaLabel,
  areaShortLabel,
  descriptorLabel,
  formLabel,
  genericName,
  kmLabel,
  medicineName,
  quantityLabel,
  unitLabel,
  variantTitle,
} from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useDispatch, useHydrated } from "@/store/demo-store";
import { DEFAULT_RADIUS, DEMO_SCAN_VARIANT, resultsHref, searchHref, toRadius } from "../routes";

const MAX_SUGGESTIONS = 8;
const MAX_RADIUS = RADIUS_STOPS[RADIUS_STOPS.length - 1];

type Mode = "unit" | "pack";

const firstWord = (q: string) =>
  q
    .trim()
    .split(/\s+/)
    .find((w) => /[a-zA-Zঀ-৿]/.test(w)) ?? q.trim();

/** Auto-select the top match only when the patient typed a strength it actually has. */
function autoPick(query: string, matches: { variant: MedicineVariant }[]): string | null {
  const nums = query.match(/\d+(?:\.\d+)?/g);
  const top = matches[0]?.variant;
  if (!nums || !top) return null;
  const strength = top.strength.toLowerCase();
  return nums.every((n) => strength.includes(n)) ? top.id : null;
}

function defaultUnits(v: MedicineVariant | undefined) {
  return v?.pack ? v.pack.units * 2 : 1;
}

/**
 * U02 Medicine search — mobile 28:1220 / 28:1386 / 34:615 / 34:3445 (< 1024, sticky action bar)
 * and web 28:2808 (≥ 1024: form card + side column). Reads `?q&variant&qty&radius` and sends
 * `/patient/results/?variant&qty&radius` (see ../routes.ts).
 */
export function SearchScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const shell = usePatientShell();
  const hydrated = useHydrated();
  const state = useDemoState();
  const dispatch = useDispatch();
  const now = useNow(60_000);
  const { variants, profile } = state;
  const listId = useId();
  const inputRef = useRef<HTMLInputElement>(null);

  // ---------------------------------------------------------------- initial state from the URL
  const [init] = useState(() => {
    const q = params.get("q") ?? "";
    const byParam = variants.find((v) => v.id === params.get("variant"));
    const res = searchMedicines(variants, q);
    const selected = byParam?.id ?? autoPick(q, res.matches);
    const rawQty = params.get("qty");
    const qtyOk = rawQty !== null && /^\d+$/.test(rawQty) && Number(rawQty) >= 1;
    const v = variants.find((x) => x.id === selected);
    return {
      q: q || (byParam ? byParam.name : ""),
      selected,
      units: qtyOk ? Math.min(999, Number(rawQty)) : defaultUnits(v),
      badQty: rawQty !== null && !qtyOk ? rawQty : undefined,
      radius: toRadius(params.get("radius")) ?? DEFAULT_RADIUS,
    };
  });
  const [query, setQuery] = useState(init.q);
  const [selectedId, setSelectedId] = useState<string | null>(init.selected);
  const [units, setUnits] = useState(init.units);
  const [mode, setMode] = useState<Mode>("unit");
  const [qtyValid, setQtyValid] = useState(init.badQty === undefined);
  const [radius, setRadius] = useState<RadiusKm>(init.radius);
  const [open, setOpen] = useState(true);
  const [active, setActive] = useState(-1);
  const [announce, setAnnounce] = useState("");

  // The input shows every keystroke at once; the (heavier) suggestion filtering follows at a lower
  // priority, so fast typing never waits on the list.
  const deferredQuery = useDeferredValue(query);
  const result = useMemo(() => searchMedicines(variants, deferredQuery), [variants, deferredQuery]);
  const matches = result.matches.slice(0, MAX_SUGGESTIONS);
  const corrected = result.correctedTo ? matches[0]?.correctedTo : undefined;
  const selected = variants.find((v) => v.id === selectedId) ?? null;
  const hasQuery = query.trim().length > 0;
  const noMatch = hasQuery && deferredQuery.trim().length > 0 && matches.length === 0;
  const showForm = hasQuery && matches.length > 0;
  const pack = selected?.pack;
  const effectiveMode: Mode = pack ? mode : "unit";
  const canSearch = !!selected && qtyValid;

  // Sticky action bar replaces the tab bar while a search form is on screen (28:1220 vs 34:3445).
  useHideTabBar(showForm);

  // Keep the URL in step so refresh / back restore the same search.
  useEffect(() => {
    const href = searchHref({
      q: query.trim() || undefined,
      variant: selectedId ?? undefined,
      qty: selectedId && qtyValid ? units : undefined,
      radius: radius !== DEFAULT_RADIUS ? radius : undefined,
    });
    if (href !== `${window.location.pathname}${window.location.search}`)
      window.history.replaceState(null, "", href);
  }, [query, selectedId, units, qtyValid, radius]);

  // Polite announcement of suggestion counts for screen readers.
  const liveText = !hasQuery
    ? ""
    : noMatch
      ? t("search.noMatch", { q: query.trim() })
      : [
          t(`search.count.${matches.length === 1 ? "one" : "other"}`, { n: matches.length }),
          corrected ? t("search.showingFor", { term: genericName(corrected, locale) }) : "",
        ]
          .filter(Boolean)
          .join(". ");

  type Option = { kind: "spelling" } | { kind: "variant"; variant: MedicineVariant };
  const options: Option[] = [
    ...(corrected ? [{ kind: "spelling" as const }] : []),
    ...matches.map((m) => ({ kind: "variant" as const, variant: m.variant })),
  ];
  const listVisible = open && showForm;

  const changeQuery = (value: string) => {
    setQuery(value);
    setOpen(true);
    setActive(-1);
    const res = searchMedicines(variants, value);
    const auto = autoPick(value, res.matches);
    setSelectedId((cur) => auto ?? (cur && res.matches.some((m) => m.variant.id === cur) ? cur : null));
  };

  const applyCorrection = () => {
    if (!corrected) return;
    const typed = firstWord(query);
    changeQuery(query.replace(typed, corrected.toLowerCase()));
    inputRef.current?.focus();
  };

  const choose = (v: MedicineVariant) => {
    setSelectedId(v.id);
    if (!v.pack) setMode("unit");
    if (selectedId === null && !params.get("qty")) setUnits(defaultUnits(v));
  };

  const pick = (i: number) => {
    const o = options[i];
    if (!o) return;
    if (o.kind === "spelling") applyCorrection();
    else choose(o.variant);
  };

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      if (!showForm) return;
      e.preventDefault();
      setOpen(true);
      const n = options.length;
      setActive((a) => (e.key === "ArrowDown" ? (a + 1) % n : a <= 0 ? n - 1 : a - 1));
    } else if ((e.key === "Home" || e.key === "End") && listVisible && active >= 0) {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : options.length - 1);
    } else if (e.key === "Enter") {
      if (listVisible && active >= 0) {
        e.preventDefault();
        pick(active);
      }
    } else if (e.key === "Escape") {
      if (listVisible) {
        e.preventDefault();
        setOpen(false);
        setActive(-1);
      } else if (query) {
        // Second Escape (list already closed) clears the field, as in native search inputs.
        e.preventDefault();
        clearQuery();
      }
    }
  };

  const clearQuery = () => {
    changeQuery("");
    setAnnounce(t("search.cleared"));
    inputRef.current?.focus();
  };

  const onSubmit = () => {
    // Enter without an active option: take the first product (never the spelling row).
    const first = options.findIndex((o) => o.kind === "variant");
    if (first >= 0) pick(first);
  };

  const focusSearch = (select = false) => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    if (select) el.select();
    el.scrollIntoView({ block: "center", behavior: "smooth" });
    setOpen(true);
  };

  const scan = () => {
    const v = variants.find((x) => x.id === DEMO_SCAN_VARIANT);
    if (!v) return;
    changeQuery(v.name);
    choose(v);
    setAnnounce(t("home.scanned", { name: medicineName(v, locale) }));
  };

  const submit = () => {
    if (!selected || !qtyValid) return;
    dispatch({
      type: "profile/recent-search",
      term: selected.name,
      detail: { variantId: selected.id, qty: units, area: profile.area },
    });
    router.push(resultsHref({ variant: selected.id, qty: units, radius }));
  };

  const widen = () => {
    setRadius(MAX_RADIUS);
    setAnnounce(t("search.radiusSet", { km: MAX_RADIUS }));
  };

  // ---------------------------------------------------------------- derived labels
  const nameOf = (v: MedicineVariant) => medicineName(v, locale);
  const titleOf = (v: MedicineVariant) => variantTitle(v, locale);
  const packText = (v: MedicineVariant) =>
    v.pack
      ? t("search.packOf", { pack: unitLabel(v.pack.label, 1, locale), n: v.pack.units })
      : v.descriptor
        ? descriptorLabel(v.descriptor, locale)
        : formLabel(v.form, locale);
  const qtyText = selected ? quantityLabel(units, selected.unit, locale) : "";
  const area = hydrated ? areaLabel(profile.area, locale) : "";
  const areaShort = hydrated ? areaShortLabel(profile.area, locale) : "";
  const stepperValue = effectiveMode === "pack" && pack ? Math.max(1, Math.ceil(units / pack.units)) : units;
  const stepperUnit = selected
    ? effectiveMode === "pack" && pack
      ? unitLabel(pack.label, stepperValue, locale)
      : unitLabel(selected.unit, stepperValue, locale)
    : "";
  const unitWord = selected
    ? unitLabel(effectiveMode === "pack" && pack ? pack.label : selected.unit, 1, locale)
    : "";

  const helper = (web: boolean) => {
    const tail = t(web ? "search.matchedFullWeb" : "search.matchedFull");
    if (!selected || !pack) return tail;
    if (effectiveMode === "pack") {
      const packs = Math.ceil(units / pack.units);
      return `${t("search.equals", {
        units: quantityLabel(packs, pack.label, locale),
        packs: quantityLabel(units, selected.unit, locale),
      })} ${tail}`;
    }
    const packs = Math.floor(units / pack.units);
    const rest = units % pack.units;
    if (packs === 0) return tail;
    const eq = rest
      ? t("search.equalsRest", {
          units: qtyText,
          packs: quantityLabel(packs, pack.label, locale),
          rest: quantityLabel(rest, selected.unit, locale),
        })
      : t("search.equals", { units: qtyText, packs: quantityLabel(packs, pack.label, locale) });
    return `${eq} ${tail}`;
  };

  const preview =
    selected && qtyValid
      ? stockPreview(state, { variantId: selected.id, qty: units, radiusKm: radius }, now)
      : null;
  const previewText = (() => {
    if (!preview) return "";
    const qty = formatNumber(units, locale);
    const parts: string[] = [];
    if (preview.fullInRadius > 0)
      parts.push(
        t(`search.previewFull.${preview.fullInRadius === 1 ? "one" : "other"}`, {
          n: preview.fullInRadius,
          qty,
          km: radius,
        }),
      );
    else if (preview.fullWithinMax > 0)
      parts.push(
        t(`search.previewFull.${preview.fullWithinMax === 1 ? "one" : "other"}`, {
          n: preview.fullWithinMax,
          qty,
          km: preview.maxRadiusKm,
        }),
      );
    else parts.push(t("search.previewNoFull", { qty, km: preview.maxRadiusKm }));
    if (preview.partialInRadius > 0)
      parts.push(t("search.previewPartial", { n: preview.partialInRadius, km: radius }));
    return t("search.preview", { area: areaShort, details: parts.join("; ") });
  })();

  // No-match recovery: a few common generics from the catalogue (never a substitute claim).
  const browseTerms = useMemo(
    () => [...new Set(variants.map((v) => v.generic))].slice(0, BROWSE_COUNT),
    [variants],
  );

  const ctaHint = !selected ? t("search.chooseProduct") : !qtyValid ? t("search.fixQty") : null;
  const summary = selected
    ? t("search.summary", { name: nameOf(selected), qty: qtyText, km: kmLabel(radius, locale) })
    : "";
  const summaryWeb = selected
    ? t("search.summaryWeb", {
        name: nameOf(selected),
        form: formLabel(selected.form, locale),
        qty: qtyText,
        km: kmLabel(radius, locale),
        area: areaShort,
      })
    : "";

  const recentRows: RecentRow[] = profile.recentSearches
    .map((term) => {
      const d = profile.recentDetails?.[term.toLowerCase()];
      const v = d ? variants.find((x) => x.id === d.variantId) : undefined;
      return { term, d, v };
    })
    .filter((r) => !(selected && r.v?.id === selected.id));
  const removeRecent = (r: RecentRow) => {
    dispatch({ type: "profile/remove-recent", term: r.term });
    setAnnounce(t("search.recentRemoved", { term: r.v ? variantTitle(r.v, locale) : r.term }));
  };
  const clearRecent = () => {
    dispatch({ type: "profile/clear-recent" });
    setAnnounce(t("search.recentCleared"));
  };
  const browse = (term: string) => {
    changeQuery(term);
    inputRef.current?.focus();
  };
  const openRecent = (r: RecentRow) => {
    changeQuery(r.v ? r.v.name : r.term);
    if (r.v) {
      setSelectedId(r.v.id);
      setMode("unit");
    }
    if (r.d) {
      setUnits(r.d.qty);
      setQtyValid(true);
    }
    setOpen(false);
    focusSearch();
  };

  // ---------------------------------------------------------------- pieces
  const errorId = `${listId}-qty-error`;
  const helperId = `${listId}-qty-help`;

  const quantity = selected && (
    <div className="flex flex-col gap-(--ml-space-8)">
      <h2 className="t-m-label-strong m-0 text-(--ml-text-secondary)">
        <span className="lg:hidden">{t("search.howMany")}</span>
        <span className="hidden lg:inline">{t("search.quantity")}</span>
      </h2>
      <div className="flex flex-wrap items-center gap-x-(--ml-space-8) gap-y-(--ml-space-12)">
        <QuantityStepper
          key={`${selected.id}-${effectiveMode}`}
          value={stepperValue}
          onChange={(n) => setUnits(effectiveMode === "pack" && pack ? n * pack.units : n)}
          unit={stepperUnit}
          label={t("search.quantityOf", { name: nameOf(selected) })}
          decreaseLabel={t("search.decrease")}
          increaseLabel={t("search.increase")}
          locale={locale}
          onValidityChange={setQtyValid}
          defaultDraft={init.badQty !== undefined && selected.id === init.selected ? init.badQty : undefined}
          describedBy={qtyValid ? helperId : errorId}
        />
        {pack && (
          <div className="flex min-w-[147px] flex-1 flex-col gap-(--ml-space-2)">
            <span className="t-m-caption text-(--ml-text-secondary)" id={`${listId}-unit`}>
              {t("search.unit")}
            </span>
            <SegmentedControl<Mode>
              aria-label={t("search.unit")}
              size="compact"
              className="w-full"
              value={effectiveMode}
              onChange={(m) => {
                if (m === "pack") setUnits((u) => Math.max(1, Math.ceil(u / pack.units)) * pack.units);
                setMode(m);
              }}
              options={[
                { value: "unit", label: capital(unitLabel(selected.unit, 2, locale)), icon: "medicine" },
                { value: "pack", label: capital(unitLabel(pack.label, 2, locale)), icon: "batch" },
              ]}
            />
          </div>
        )}
      </div>
      {qtyValid ? (
        <p id={helperId} className="t-m-caption m-0 text-(--ml-text-secondary)" aria-live="polite">
          {stepperValue >= QTY_MAX ? (
            <span data-testid="qty-max">{t("search.qtyMax", { max: formatNumber(QTY_MAX, locale) })}</span>
          ) : (
            <>
              <span className="lg:hidden">{helper(false)}</span>
              <span className="hidden lg:inline">{helper(true)}</span>
            </>
          )}
        </p>
      ) : (
        <p
          id={errorId}
          role="alert"
          className="t-m-caption-strong m-0 flex items-center gap-[6px] text-(--ml-status-critical-fg)"
        >
          <Icon name="alert" size={16} />
          {t("search.qtyError", { unit: unitWord })}
        </p>
      )}
    </div>
  );

  const near = (
    <div className="flex flex-col gap-(--ml-space-8)">
      <h2 className="t-m-label-strong m-0 text-(--ml-text-secondary)">{t("search.near")}</h2>
      {hydrated ? (
        <LocationPicker
          area={area}
          caption={t("shell.locationLabel")}
          aria-label={`${t("shell.changeLocation")}: ${area}`}
          onClick={shell?.openLocation}
          className="self-start"
        />
      ) : (
        <Skeleton className="h-[42px] w-[160px]" />
      )}
      <RadiusSlider
        value={radius}
        onChange={setRadius}
        label={t("search.radius")}
        formatKm={(km) => kmLabel(km, locale)}
        formatNumber={(n) => formatNumber(n, locale)}
      />
      <p className="t-m-caption m-0 text-(--ml-text-secondary) lg:hidden">
        {t("search.radiusHint", { km: DEFAULT_RADIUS })}
      </p>
    </div>
  );

  return (
    <PatientPage>
      <div
        data-testid="screen-patient-medicines"
        className="mx-auto flex w-full max-w-[1200px] flex-col lg:gap-(--ml-space-16) lg:pt-(--ml-space-32) lg:pb-(--ml-space-64)"
      >
        <PatientPageHeader
          title={t("search.title")}
          backHref="/patient/"
          className="pb-(--ml-space-4)! lg:hidden"
        />
        <Breadcrumbs
          className="hidden lg:block"
          items={[
            { label: t("nav.home"), href: "/patient/" },
            { label: t("nav.medicines"), href: "/patient/medicines/" },
            { label: t("search.crumb") },
          ]}
        />
        <div className="flex items-start gap-(--ml-space-24)">
          {/* Main column (web: form card) */}
          <div className="flex min-w-0 flex-1 flex-col lg:gap-(--ml-space-24) lg:rounded-(--ml-radius-xl) lg:border lg:border-(--ml-border-default) lg:bg-(--ml-bg-base) lg:p-(--ml-space-32)">
            <div className="hidden flex-col gap-(--ml-space-4) lg:flex">
              <h1 className="t-d-h1 m-0 text-(--ml-text-primary)">{t("search.titleWeb")}</h1>
              <p className="t-d-body m-0 text-(--ml-text-secondary)">{t("search.subtitle")}</p>
            </div>

            <div className="flex flex-col gap-(--ml-space-8) pt-(--ml-space-8) lg:pt-0">
              <label
                htmlFor={`${listId}-input`}
                className="t-m-label-strong hidden text-(--ml-text-secondary) lg:block"
              >
                {t("search.medicine")}
              </label>
              <SearchBar
                id={`${listId}-input`}
                ref={inputRef}
                value={query}
                onChange={(e) => changeQuery(e.target.value)}
                onKeyDown={onKeyDown}
                onSubmit={onSubmit}
                onScan={scan}
                onClear={clearQuery}
                clearLabel={t("search.clearQuery")}
                className={cx(hasQuery && "border-2! border-(--ml-border-focus)! px-[15px]!")}
                scanLabel={t("search.scan")}
                label={t("shell.searchMedicines")}
                placeholder={t("search.placeholder")}
                role="combobox"
                aria-expanded={listVisible}
                aria-controls={listId}
                aria-autocomplete="list"
                aria-activedescendant={listVisible && active >= 0 ? `${listId}-opt-${active}` : undefined}
              />
              <div
                role="status"
                aria-live="polite"
                aria-atomic="true"
                className="sr-only"
                data-testid="search-live"
              >
                {liveText}
                {announce ? ` ${announce}` : ""}
              </div>

              {listVisible && (
                <div
                  id={listId}
                  role="listbox"
                  data-motion="card"
                  aria-label={t("search.suggestions")}
                  className="flex flex-col overflow-hidden rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base)"
                >
                  {options.map((o, i) =>
                    o.kind === "spelling" ? (
                      <MedicineSuggestion
                        key="spelling"
                        id={`${listId}-opt-${i}`}
                        type="spelling"
                        selected={false}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pick(i)}
                        className={cx(active === i && activeRing)}
                        title={t("search.showingFor", { term: genericName(corrected!, locale) })}
                        detail={
                          <span className="flex flex-wrap items-center gap-x-(--ml-space-8) gap-y-(--ml-space-2)">
                            <span className="lg:hidden">
                              {t("search.youTyped", { typed: firstWord(query) })}
                            </span>
                            <span className="hidden lg:inline">
                              {t("search.youTypedWeb", { typed: firstWord(query) })}
                            </span>
                            <span className="sr-only">{t("search.aiTag")}</span>
                          </span>
                        }
                      />
                    ) : (
                      <MedicineSuggestion
                        key={o.variant.id}
                        id={`${listId}-opt-${i}`}
                        selected={o.variant.id === selectedId}
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => pick(i)}
                        className={cx(active === i && activeRing)}
                        title={titleOf(o.variant)}
                        detail={[t("search.generic"), packText(o.variant)]
                          .concat(o.variant.id === selectedId ? [t("search.selected")] : [])
                          .join(" · ")}
                      />
                    ),
                  )}
                </div>
              )}

              {listVisible && (
                <div className="hidden items-center gap-(--ml-space-12) lg:flex" aria-hidden>
                  <KeyHint keys={["↑", "↓"]} label={t("search.kbMove")} />
                  <KeyHint keys={["Enter"]} label={t("search.kbSelect")} />
                  <KeyHint keys={["Esc"]} label={t("search.kbClose")} />
                </div>
              )}

              {showForm && (
                <p className="t-m-caption m-0 flex items-start gap-(--ml-space-8) px-(--ml-space-4) pt-(--ml-space-4) text-(--ml-text-secondary) lg:hidden">
                  <Icon name="shield" size={16} className="mt-px text-(--ml-icon-secondary)" />
                  <span className="min-w-0 flex-1">{t("search.footnote")}</span>
                </p>
              )}
            </div>

            {!hasQuery && (
              <div className="flex flex-col gap-(--ml-space-16) pt-(--ml-space-16) lg:pt-0">
                <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("search.startTyping")}</p>
                <div className="flex flex-col gap-(--ml-space-16) lg:hidden">
                  <RecentPanel
                    t={t}
                    locale={locale}
                    hydrated={hydrated}
                    rows={recentRows}
                    onOpen={openRecent}
                    onRemove={removeRecent}
                    onClear={clearRecent}
                  />
                  <SafetyNote t={t} />
                </div>
              </div>
            )}

            {noMatch && (
              <div className="flex flex-col gap-(--ml-space-16) pt-(--ml-space-16) lg:pt-0">
                <EmptyState
                  className="max-w-none"
                  title={t("search.noMatch", { q: query.trim() })}
                  actions={
                    <>
                      <Button variant="secondary" onClick={() => focusSearch(true)}>
                        {t("search.editSearch")}
                      </Button>
                      {radius < MAX_RADIUS && (
                        <Button icon="route" onClick={widen}>
                          {t("search.searchKm", { km: MAX_RADIUS })}
                        </Button>
                      )}
                    </>
                  }
                >
                  {t("search.noMatchBody")}
                </EmptyState>
                {result.didYouMean && (
                  <div className="flex flex-col gap-(--ml-space-8)">
                    <h2 className="t-m-label-strong m-0 text-(--ml-text-secondary)">
                      {t("search.didYouMean")}
                    </h2>
                    <MedicineSuggestion
                      type="spelling"
                      role="button"
                      tabIndex={0}
                      aria-selected={undefined}
                      onClick={() => changeQuery(result.didYouMean!)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          changeQuery(result.didYouMean!);
                        }
                      }}
                      title={genericName(result.didYouMean, locale).replace(/^\w/, (c) => c.toUpperCase())}
                      detail={t("search.spellingSuggestion")}
                    />
                  </div>
                )}
                <div className="flex flex-col gap-(--ml-space-8)" data-testid="search-browse">
                  <h2 className="t-m-label-strong m-0 text-(--ml-text-secondary)">
                    {t("search.browseTitle")}
                  </h2>
                  <ul className="m-0 flex list-none flex-wrap gap-(--ml-space-8) p-0">
                    {browseTerms.map((g) => (
                      <li key={g}>
                        <Chip onClick={() => browse(g)} aria-pressed={undefined}>
                          {capital(genericName(g, locale))}
                        </Chip>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            )}

            {showForm && (
              <>
                {/* < 1024: selected product */}
                <section
                  className="flex flex-col gap-(--ml-space-8) pt-(--ml-space-20) lg:hidden"
                  aria-labelledby={`${listId}-sel`}
                >
                  <h2 id={`${listId}-sel`} className="t-m-label-strong m-0 text-(--ml-text-secondary)">
                    {t("search.selectedProduct")}
                  </h2>
                  {selected ? (
                    <div className="flex items-center gap-(--ml-space-12) rounded-(--ml-radius-lg) border-2 border-(--ml-border-brand) bg-(--ml-bg-base) p-(--ml-space-16)">
                      <span className="flex size-[44px] shrink-0 items-center justify-center rounded-[10px] bg-(--ml-bg-brand-subtle)">
                        <Icon name="medicine" size={24} className="text-(--ml-icon-brand)" />
                      </span>
                      <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
                        <span
                          className="t-m-body-strong text-(--ml-text-primary)"
                          data-testid="selected-product"
                        >
                          {titleOf(selected)}
                        </span>
                        <span className="t-m-caption text-(--ml-text-secondary)">
                          {[
                            t("search.generic"),
                            t("search.soldPer", { unit: unitLabel(selected.unit, 1, locale) }),
                          ]
                            .concat(selected.pack ? [packText(selected)] : [])
                            .join(" · ")}
                        </span>
                      </span>
                      <Button
                        variant="quiet"
                        size="compact"
                        onClick={() => focusSearch()}
                        aria-label={t("search.changeProduct")}
                      >
                        {t("search.change")}
                      </Button>
                    </div>
                  ) : (
                    <p className="t-m-caption m-0 rounded-(--ml-radius-lg) border border-dashed border-(--ml-border-strong) p-(--ml-space-16) text-(--ml-text-secondary)">
                      {t("search.chooseProduct")}
                    </p>
                  )}
                </section>

                <div className="grid grid-cols-1 gap-(--ml-space-20) pt-(--ml-space-20) lg:grid-cols-2 lg:gap-(--ml-space-24) lg:pt-0">
                  {quantity}
                  {near}
                </div>

                {/* ≥ 1024: inline action */}
                <div className="hidden items-center gap-(--ml-space-12) lg:flex">
                  <Button icon="search" disabled={!canSearch} onClick={submit}>
                    {t("search.cta")}
                  </Button>
                  <p className="t-m-caption m-0 min-w-0 flex-1 text-(--ml-text-secondary)">
                    {ctaHint ?? summaryWeb}
                  </p>
                </div>

                {/* < 1024: sticky action (28:1220 / 28:1386) */}
                <div aria-hidden className="h-[132px] lg:hidden" />
                <div className="fixed inset-x-0 bottom-0 z-20 flex flex-col gap-(--ml-space-8) border-t border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-20) pt-(--ml-space-12) pb-[max(24px,env(safe-area-inset-bottom))] sm:px-(--ml-space-24) lg:hidden">
                  <p
                    className="t-m-caption m-0 truncate text-(--ml-text-secondary)"
                    data-testid="search-summary"
                  >
                    {ctaHint ?? summary}
                  </p>
                  <Button icon="search" fullWidth disabled={!canSearch} onClick={submit}>
                    {t("search.cta")}
                  </Button>
                </div>
              </>
            )}
          </div>

          {/* ≥ 1024: side column */}
          <aside className="hidden w-[360px] shrink-0 flex-col gap-(--ml-space-16) lg:flex xl:w-[440px]">
            {showForm && selected && (
              <section
                aria-labelledby={`${listId}-side-sel`}
                className="flex flex-col gap-(--ml-space-12) rounded-(--ml-radius-xl) border-2 border-(--ml-border-brand) bg-(--ml-bg-base) p-(--ml-space-20)"
              >
                <h2 id={`${listId}-side-sel`} className="t-m-label-strong m-0 text-(--ml-text-secondary)">
                  {t("search.selectedProduct")}
                </h2>
                <div className="flex items-center gap-(--ml-space-12)">
                  <span className="flex size-[48px] shrink-0 items-center justify-center rounded-[10px] bg-(--ml-bg-brand-subtle)">
                    <Icon name="medicine" size={24} className="text-(--ml-icon-brand)" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
                    <span className="t-d-h3 text-(--ml-text-primary)">{titleOf(selected)}</span>
                    <span className="t-m-caption text-(--ml-text-secondary)">
                      {t("search.genericName", { name: genericName(selected.generic, locale) })} ·{" "}
                      {t("search.soldPer", { unit: unitLabel(selected.unit, 1, locale) })}
                    </span>
                  </span>
                </div>
                {previewText && (
                  <p
                    data-testid="search-preview"
                    className="t-m-caption m-0 flex items-start gap-(--ml-space-8) rounded-(--ml-radius-md) bg-(--ml-bg-subtle) px-(--ml-space-12) py-[10px] text-(--ml-text-secondary)"
                  >
                    <Icon name="info" size={16} className="mt-px text-(--ml-icon-secondary)" />
                    <span className="min-w-0 flex-1">{previewText}</span>
                  </p>
                )}
              </section>
            )}
            <RecentPanel
              t={t}
              locale={locale}
              hydrated={hydrated}
              rows={recentRows}
              onOpen={openRecent}
              onRemove={removeRecent}
              onClear={clearRecent}
            />
            <SafetyNote t={t} />
          </aside>
        </div>
      </div>
    </PatientPage>
  );
}

const BROWSE_COUNT = 6;
/** QuantityStepper's default upper bound. */
const QTY_MAX = 999;

const activeRing = "outline-2 -outline-offset-2 outline-(--ml-border-focus)";

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

function KeyHint({ keys, label }: { keys: string[]; label: string }) {
  return (
    <span className="flex items-center gap-(--ml-space-4)">
      {keys.map((k) => (
        <kbd
          key={k}
          className="t-m-caption-strong rounded-(--ml-radius-xs) border border-(--ml-border-default) px-[6px] py-px font-sans text-(--ml-text-secondary)"
        >
          {k}
        </kbd>
      ))}
      <span className="t-m-caption text-(--ml-text-tertiary)">{label}</span>
    </span>
  );
}

type RecentRow = {
  term: string;
  d: { variantId: string; qty: number; area: string } | undefined;
  v: MedicineVariant | undefined;
};

function RecentPanel({
  t,
  locale,
  hydrated,
  rows,
  onOpen,
  onRemove,
  onClear,
}: {
  t: TFunction;
  locale: Locale;
  hydrated: boolean;
  rows: RecentRow[];
  onOpen: (r: RecentRow) => void;
  onRemove: (r: RecentRow) => void;
  onClear: () => void;
}) {
  const entries = useListPresence(rows, (r) => r.term, { enabled: hydrated });
  return (
    <section
      aria-labelledby="recent-searches-title"
      className="flex flex-col gap-(--ml-space-4) rounded-(--ml-radius-xl) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-20)"
    >
      <div className="flex items-center pb-(--ml-space-8)">
        <h2
          id="recent-searches-title"
          className="t-m-label-strong m-0 min-w-0 flex-1 text-(--ml-text-secondary)"
        >
          {t("search.recentTitle")}
        </h2>
        {hydrated && rows.length > 0 && (
          <Button variant="quiet" size="compact" onClick={onClear}>
            {t("search.clear")}
          </Button>
        )}
      </div>
      {!hydrated ? (
        <Skeleton className="h-[120px] w-full" />
      ) : rows.length === 0 ? (
        <p className="t-m-caption m-0 border-t border-(--ml-border-default) pt-(--ml-space-12) text-(--ml-text-secondary)">
          {t("search.recentEmpty")}
        </p>
      ) : (
        <ul className="m-0 flex list-none flex-col p-0">
          {entries.map(({ key, item: r, props }) => (
            <li key={key} {...props} className="flex items-center border-t border-(--ml-border-default)">
              <button
                type="button"
                onClick={() => onOpen(r)}
                className="flex min-h-[44px] min-w-0 flex-1 cursor-pointer items-center gap-(--ml-space-12) py-(--ml-space-12) text-left hover:bg-(--ml-bg-subtle)"
              >
                <Icon name="clock" size={18} className="text-(--ml-icon-secondary)" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="t-m-label truncate text-(--ml-text-primary)">
                    {r.v ? variantTitle(r.v, locale) : r.term}
                  </span>
                  {r.d && r.v && (
                    <span className="t-m-caption truncate text-(--ml-text-secondary)">
                      {t("search.recentDetail", {
                        qty: quantityLabel(r.d.qty, r.v.unit, locale),
                        area: areaShortLabel(r.d.area, locale),
                      })}
                    </span>
                  )}
                </span>
                <Icon name="chevron-right" size={16} className="text-(--ml-icon-secondary)" />
              </button>
              <button
                type="button"
                onClick={() => onRemove(r)}
                aria-label={t("search.removeRecent", { term: r.v ? variantTitle(r.v, locale) : r.term })}
                title={t("search.removeRecent", { term: r.v ? variantTitle(r.v, locale) : r.term })}
                className="ml-press -mr-(--ml-space-8) flex size-[44px] shrink-0 cursor-pointer items-center justify-center rounded-(--ml-radius-sm) text-(--ml-icon-secondary) hover:bg-(--ml-bg-subtle) hover:text-(--ml-icon-primary)"
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function SafetyNote({ t }: { t: TFunction }) {
  return (
    <section className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-xl) bg-(--ml-bg-warm) p-(--ml-space-20)">
      <h2 className="t-m-label-strong m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-primary)">
        <Icon name="shield" size={18} className="text-(--ml-icon-brand)" />
        {t("search.safetyTitle")}
      </h2>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("search.safetyBody")}</p>
    </section>
  );
}
