"use client";

/* eslint-disable @next/next/no-img-element -- static exported Figma illustration */
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, type FormEvent } from "react";
import { Icon } from "@/components/icons/Icon";
import { PatientPage } from "@/components/shell/Page";
import { usePatientShell } from "@/components/shell/PatientShell";
import { Badge } from "@/components/ui/Badge";
import { ButtonLink } from "@/components/ui/Button";
import { Chip } from "@/components/ui/Chip";
import { DemoRoleSwitcher } from "@/components/ui/DemoRoleSwitcher";
import { IconButton } from "@/components/ui/IconButton";
import { LanguageSwitch } from "@/components/ui/LanguageSwitch";
import { LocationPicker } from "@/components/ui/LocationPicker";
import { SearchBar } from "@/components/ui/SearchBar";
import { Skeleton } from "@/components/ui/Skeleton";
import { requestsForDonor } from "@/domain/blood/blood";
import { formatBDT } from "@/domain/core";
import {
  nearbyPharmacies,
  stockShortcuts,
  type NearbyPharmacy,
  type StockShortcut,
} from "@/domain/medicine/search";
import type { Locale } from "@/domain/types";
import { localizeDigits, useLocale, useSetLocale, useT, type TFunction } from "@/i18n";
import {
  ageLabel,
  areaLabel,
  areaShortLabel,
  clockLabel,
  distanceLabel,
  medicineName,
  quantityLabel,
  unitLabel,
} from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import {
  DEFAULT_RADIUS,
  DEMO_SCAN_VARIANT,
  HOME_SHORTCUTS,
  MAP_HREF,
  pharmacyHref,
  searchHref,
} from "../routes";

const BLOOD_REQUEST_HREF = "/patient/blood/request/";
const DONOR_HREF = "/patient/donor/";

function greetingKey(now: number) {
  const h = new Date(now).getHours();
  return h < 12 ? "home.greeting.morning" : h < 17 ? "home.greeting.afternoon" : "home.greeting.evening";
}

const plural = (n: number) => (n === 0 ? "none" : n === 1 ? "one" : "other");

/**
 * U01 Home — mobile 18:271 (< 600), tablet 34:3672 (600–1023, mobile composition widened) and
 * web 19:312 (≥ 1024). Everything shown is derived from the shared demo store.
 */
export function HomeScreen() {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  const router = useRouter();
  const shell = usePatientShell();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow(30_000);
  const { profile } = state;

  const nearby = useMemo(() => nearbyPharmacies(state, now), [state, now]);
  const shortcuts = useMemo(() => stockShortcuts(state, HOME_SHORTCUTS, now), [state, now]);
  const donor = state.donors.find((d) => d.id === profile.donorId);
  const donorRequests = useMemo(() => (donor ? requestsForDonor(state, donor.id) : []), [state, donor]);

  const firstName = profile.name.split(" ")[0].replace(/\.$/, "");
  const greeting = t(greetingKey(now), { name: firstName });
  const areaShort = areaShortLabel(profile.area, locale);

  const recent = profile.recentSearches.map((term) => {
    const detail = profile.recentDetails?.[term.toLowerCase()];
    const variant = detail ? state.variants.find((v) => v.id === detail.variantId) : undefined;
    return {
      term,
      label: variant ? medicineName(variant, locale) : term,
      qty: detail && variant ? quantityLabel(detail.qty, variant.unit, locale) : null,
      href: searchHref({ q: term, variant: variant?.id, qty: detail?.qty }),
    };
  });

  const go = (q: string, qty?: string) => router.push(searchHref({ q: q.trim(), qty }));
  const scan = () => {
    const v = state.variants.find((x) => x.id === DEMO_SCAN_VARIANT);
    if (v) router.push(searchHref({ q: v.name, variant: v.id }));
  };

  return (
    <PatientPage className="sm:px-(--ml-space-40) lg:px-(--ml-space-24)">
      <div data-testid="screen-patient-home" className="flex flex-col">
        {/* < 600: top bar (location, language, notifications) */}
        <div className="flex items-center gap-(--ml-space-8) pt-(--ml-space-24) pb-(--ml-space-8) sm:hidden">
          <LocationPicker
            area={areaLabel(profile.area, locale)}
            caption={t("shell.locationLabel")}
            aria-label={`${t("shell.locationLabel")} ${areaLabel(profile.area, locale)}. ${t("shell.changeLocation")}`}
            onClick={shell?.openLocation}
          />
          <span className="min-w-0 flex-1" />
          <LanguageSwitch lang={locale} onChange={setLocale} />
          <IconButton
            icon="notification"
            label={t("shell.notifications")}
            variant="ghost"
            onClick={shell?.openNotifications}
          />
        </div>

        {/* Hero: greeting, heading, search, recent */}
        <section
          aria-labelledby="home-title"
          className="grid grid-cols-[minmax(0,1fr)_auto] items-end pt-(--ml-space-12) sm:grid-cols-1 sm:pt-(--ml-space-40) lg:grid-cols-1 lg:items-center lg:gap-x-(--ml-space-48) xl:grid-cols-[minmax(0,1fr)_440px]"
        >
          {/* ≥ 1024 the text column is one flex stack (Figma "Stack", gap 20) beside the illustration. */}
          <div className="contents lg:col-start-1 lg:row-start-1 lg:flex lg:min-w-0 lg:flex-col lg:gap-(--ml-space-20)">
            <div className="col-start-1 row-start-1 flex min-w-0 flex-col gap-[6px] pb-(--ml-space-4) lg:gap-(--ml-space-20) lg:pb-0">
              <p className="t-m-label lg:t-d-caption m-0 min-h-[18px] text-(--ml-text-secondary) sm:hidden lg:block">
                {hydrated ? (
                  <>
                    <span className="lg:hidden">{greeting}</span>
                    <span className="hidden lg:inline">
                      {t("home.greetingArea", { greeting, area: areaLabel(profile.area, locale) })}
                    </span>
                  </>
                ) : (
                  <Skeleton className="w-[160px]" />
                )}
              </p>
              <h1
                id="home-title"
                className="t-m-h1 sm:t-d-h1 lg:t-d-display m-0 text-(--ml-text-primary) lg:max-w-[720px]"
              >
                <span className="sm:hidden">{t("home.title")}</span>
                <span className="hidden sm:inline">{t("home.titleWeb")}</span>
              </h1>
            </div>
            <div className="col-span-2 col-start-1 row-start-2 pt-(--ml-space-12) sm:col-span-1 sm:pt-(--ml-space-20) lg:pt-0">
              <SearchBar
                className="lg:hidden"
                label={t("shell.searchMedicines")}
                placeholder={t("home.searchPlaceholder")}
                onSubmit={(q) => go(q)}
                onScan={scan}
                scanLabel={t("search.scan")}
              />
              <WebSearchForm
                t={t}
                locale={locale}
                area={areaShort}
                onSubmit={go}
                onNear={shell?.openLocation}
              />
            </div>
            <div className="col-span-2 col-start-1 row-start-3 flex min-w-0 items-center gap-(--ml-space-8) pt-(--ml-space-12) sm:col-span-1 sm:hidden lg:flex lg:pt-0">
              {hydrated ? (
                recent.length > 0 && (
                  <>
                    <span className="t-m-caption-strong lg:t-d-caption shrink-0 text-(--ml-text-secondary)">
                      {t("home.recent")}
                    </span>
                    <ul
                      aria-label={t("home.recent")}
                      className="m-0 flex min-w-0 list-none gap-(--ml-space-8) overflow-hidden p-0"
                    >
                      {recent.map((r, i) => (
                        <li key={r.term} className={cx(i >= 2 && "hidden sm:block", i >= 3 && "sm:hidden")}>
                          <Chip onClick={() => router.push(r.href)} aria-pressed={undefined}>
                            <span className="lg:hidden">{r.label}</span>
                            <span className="hidden lg:inline">
                              {r.qty ? t("home.recentChip", { term: r.label, qty: r.qty }) : r.label}
                            </span>
                          </Chip>
                        </li>
                      ))}
                    </ul>
                  </>
                )
              ) : (
                <Skeleton className="h-[36px] w-[240px]" />
              )}
            </div>
          </div>
          <img
            src="/illustrations/home-health-access.svg"
            alt=""
            width={141}
            height={106}
            className="col-start-2 row-start-1 h-[105.6px] w-[140.8px] sm:hidden"
          />
          <div
            aria-hidden
            className="col-start-2 row-start-1 hidden h-[330px] w-[440px] items-center justify-center overflow-hidden rounded-(--ml-radius-xl) xl:flex"
          >
            <img
              src="/illustrations/home-health-access.svg"
              alt=""
              width={422}
              height={317}
              className="h-[316.8px] w-[422.4px]"
            />
          </div>
        </section>

        {/* < 1024: blood request + donor mode entry cards */}
        <div className="grid grid-cols-1 gap-[10px] pt-(--ml-space-24) sm:grid-cols-2 sm:gap-(--ml-space-16) sm:pt-(--ml-space-20) lg:hidden">
          <Link
            href={BLOOD_REQUEST_HREF}
            className="hover:shadow-ml-1 flex items-center gap-[14px] rounded-(--ml-radius-lg) border border-(--ml-status-critical-border) bg-(--ml-bg-base) p-(--ml-space-16) text-(--ml-text-primary) no-underline sm:order-2 sm:rounded-(--ml-radius-xl) sm:border-transparent sm:bg-(--ml-status-critical-bg)"
          >
            <span className="flex size-[48px] shrink-0 items-center justify-center rounded-(--ml-radius-md) bg-(--ml-status-critical-fg)">
              <Icon name="blood-fill" size={26} className="text-(--ml-icon-on-brand)" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
              <span className="t-m-h3">{t("home.requestBlood")}</span>
              <span className="t-m-caption text-(--ml-text-secondary)">{t("home.requestBloodBody")}</span>
            </span>
            <Icon name="chevron-right" size={20} className="text-(--ml-status-critical-fg)" />
          </Link>
          <DonorEntry
            t={t}
            hydrated={hydrated}
            donor={donor}
            requests={donorRequests.length}
            variant="card"
          />
        </div>

        {/* Nearby pharmacies + shortcuts (+ web blood panel) */}
        <div className="flex items-start gap-(--ml-space-32) lg:flex-col lg:items-stretch lg:pt-(--ml-space-48) xl:flex-row xl:items-start">
          <div className="flex min-w-0 flex-1 flex-col">
            <section
              aria-labelledby="home-nearby"
              className="flex flex-col gap-(--ml-space-12) pt-[28px] lg:gap-(--ml-space-16) lg:pt-0"
            >
              {/* The 44px Map link overhangs the 28px heading row (Figma 18:271 / 19:312). */}
              <div className="-my-(--ml-space-8) flex items-center gap-(--ml-space-8)">
                <h2 id="home-nearby" className="t-m-h2 lg:t-d-h2 m-0 min-w-0 flex-1 text-(--ml-text-primary)">
                  <span className="lg:hidden">{t("home.nearbyTitle")}</span>
                  <span className="hidden lg:inline">{t("home.nearbyTitleWeb", { area: areaShort })}</span>
                </h2>
                <Link
                  href={MAP_HREF}
                  className="t-m-label-strong flex min-h-[44px] items-center gap-(--ml-space-4) text-(--ml-text-brand) no-underline hover:underline lg:gap-[6px]"
                >
                  <Icon name="map" size={16} className="text-(--ml-icon-brand) lg:hidden" />
                  <Icon name="map" size={18} className="hidden text-(--ml-icon-brand) lg:block" />
                  <span className="lg:hidden">{t("home.map")}</span>
                  <span className="hidden lg:inline">{t("home.viewOnMap")}</span>
                </Link>
              </div>
              {hydrated ? (
                <>
                  <ul className="m-0 flex list-none flex-col overflow-hidden rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-0 lg:hidden">
                    {nearby.map((n) => (
                      <li
                        key={n.pharmacy.id}
                        className="border-b border-(--ml-border-default) last:border-b-0"
                      >
                        <NearbyRow n={n} t={t} locale={locale} />
                      </li>
                    ))}
                  </ul>
                  <ul className="m-0 hidden list-none items-start gap-(--ml-space-16) p-0 lg:flex">
                    {nearby.map((n) => (
                      <li key={n.pharmacy.id} className="min-w-0 flex-1">
                        <NearbyCard n={n} t={t} locale={locale} />
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <Skeleton className="h-[240px] w-full rounded-(--ml-radius-lg) lg:h-[230px]" />
              )}
            </section>

            <section
              aria-labelledby="home-shortcuts"
              className="flex flex-col gap-(--ml-space-12) pt-[28px] lg:gap-(--ml-space-16) lg:pt-(--ml-space-16)"
            >
              <h2 id="home-shortcuts" className="t-m-h2 lg:t-d-h3 m-0 text-(--ml-text-primary)">
                <span className="lg:hidden">{t("home.inStockTitle", { area: areaShort })}</span>
                <span className="hidden lg:inline">{t("home.inStockTitleWeb", { area: areaShort })}</span>
              </h2>
              {hydrated ? (
                <ul className="m-0 grid list-none grid-cols-2 gap-[10px] p-0 sm:grid-cols-4 lg:gap-(--ml-space-12)">
                  {shortcuts.map((s) => (
                    <li key={s.variant.id} className="flex min-w-0">
                      <ShortcutCard s={s} t={t} locale={locale} />
                    </li>
                  ))}
                </ul>
              ) : (
                <Skeleton className="h-[200px] w-full rounded-(--ml-radius-lg) lg:h-[84px]" />
              )}
            </section>
          </div>

          <aside
            aria-labelledby="home-blood"
            className="hidden w-full shrink-0 flex-col gap-(--ml-space-16) rounded-(--ml-radius-lg) border border-(--ml-status-critical-border) bg-(--ml-bg-base) p-(--ml-space-24) lg:flex xl:w-[400px]"
          >
            <div className="flex items-center gap-(--ml-space-12)">
              <span className="flex size-[44px] shrink-0 items-center justify-center rounded-(--ml-radius-md) bg-(--ml-status-critical-fg)">
                <Icon name="blood-fill" size={24} className="text-(--ml-icon-on-brand)" />
              </span>
              <span className="flex flex-col">
                <h2 id="home-blood" className="t-d-h3 m-0 text-(--ml-text-primary)">
                  {t("home.bloodTitle")}
                </h2>
                <span className="t-d-caption text-(--ml-text-secondary)">{t("home.bloodSubtitle")}</span>
              </span>
            </div>
            <ol className="m-0 flex list-none flex-col gap-[10px] p-0">
              {(["home.bloodStep1", "home.bloodStep2", "home.bloodStep3"] as const).map((key, i) => (
                <li key={key} className="flex items-start gap-(--ml-space-12)">
                  <span
                    aria-hidden
                    className="t-d-caption-strong flex size-[24px] shrink-0 items-center justify-center rounded-(--ml-radius-xs) border border-(--ml-status-critical-border) bg-(--ml-bg-base) text-(--ml-status-critical-fg)"
                  >
                    {localizeDigits(i + 1, locale)}
                  </span>
                  <span className="t-d-body min-w-0 flex-1 text-(--ml-text-primary)">{t(key)}</span>
                </li>
              ))}
            </ol>
            <ButtonLink href={BLOOD_REQUEST_HREF} variant="danger" icon="blood" fullWidth>
              {t("home.requestBlood")}
            </ButtonLink>
            <p className="t-d-caption m-0 text-(--ml-text-secondary)">{t("home.bloodEmergency")}</p>
            <div className="h-px w-full bg-(--ml-border-default)" />
            <DonorEntry
              t={t}
              hydrated={hydrated}
              donor={donor}
              requests={donorRequests.length}
              radiusKm={donorRequests[0]?.radiusKm}
              variant="row"
            />
          </aside>
        </div>

        {/* Footnote (mobile) / footer (web) */}
        <div className="flex flex-col gap-(--ml-space-8) pt-(--ml-space-24) pb-(--ml-space-32) lg:mt-(--ml-space-48) lg:flex-row lg:items-center lg:gap-(--ml-space-16) lg:border-t lg:border-(--ml-border-default) lg:py-(--ml-space-20)">
          <p className="t-m-caption m-0 flex min-w-0 flex-1 items-start gap-(--ml-space-8) text-(--ml-text-secondary) lg:items-center lg:gap-(--ml-space-16)">
            <Icon name="shield" size={16} className="mt-px text-(--ml-icon-secondary) lg:mt-0" />
            <span className="lg:hidden">{t("home.footnote")}</span>
            <span className="hidden lg:inline">{t("home.footnoteWeb")}</span>
          </p>
          <div className="sm:hidden">
            <DemoRoleSwitcher role="patient" size="mini" hrefs={shell?.roleHrefs} />
          </div>
          <div className="hidden lg:block">
            <LanguageSwitch lang={locale} onChange={setLocale} />
          </div>
        </div>
      </div>
    </PatientPage>
  );
}

/** ≥ 1024 search form (19:312): medicine | quantity | near | Search. */
function WebSearchForm({
  t,
  locale,
  area,
  onSubmit,
  onNear,
}: {
  t: TFunction;
  locale: Locale;
  area: string;
  onSubmit: (q: string, qty: string) => void;
  onNear?: () => void;
}) {
  const [qty, setQty] = useState("20");
  return (
    <form
      role="search"
      aria-label={t("shell.searchMedicines")}
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        const q = new FormData(e.currentTarget).get("q");
        onSubmit(typeof q === "string" ? q : "", qty.trim());
      }}
      className="shadow-ml-1 hidden h-[64px] w-full items-center overflow-hidden rounded-(--ml-radius-lg) border border-(--ml-border-strong) bg-(--ml-bg-base) lg:flex"
    >
      <label className="focus-within:shadow-ml-focus flex h-full min-w-0 flex-1 items-center gap-(--ml-space-12) border-r border-(--ml-border-default) px-(--ml-space-20)">
        <Icon name="search" size={22} className="text-(--ml-icon-primary)" />
        <span className="sr-only">{t("shell.searchMedicines")}</span>
        <input
          name="q"
          type="search"
          autoComplete="off"
          placeholder={t("home.searchPlaceholderWeb")}
          className="t-d-body min-w-0 flex-1 appearance-none bg-transparent text-(--ml-text-primary) outline-none placeholder:text-(--ml-text-tertiary) focus-visible:shadow-none [&::-webkit-search-cancel-button]:hidden"
        />
      </label>
      <label className="focus-within:shadow-ml-focus flex h-full w-[150px] shrink-0 flex-col justify-center gap-(--ml-space-4) border-r border-(--ml-border-default) px-(--ml-space-16) py-[10px]">
        <span className="t-d-caption text-(--ml-text-secondary)">{t("home.quantity")}</span>
        <span className="t-d-body flex items-center gap-[6px] text-(--ml-text-primary)">
          <input
            value={localizeDigits(qty, locale)}
            onChange={(e) =>
              setQty(e.target.value.replace(/[০-৯]/g, (d) => String(d.charCodeAt(0) - 0x09e6)))
            }
            inputMode="numeric"
            aria-label={t("home.quantity")}
            className="w-[3ch] min-w-0 bg-transparent outline-none focus-visible:shadow-none"
            style={{ width: `${Math.max(1, qty.length) + 0.5}ch` }}
          />
          <span aria-hidden>{unitLabel("tablet", Number(qty) === 1 ? 1 : 2, locale)}</span>
        </span>
      </label>
      <button
        type="button"
        onClick={onNear}
        aria-label={`${t("home.near")} ${t("home.nearValue", { area, km: DEFAULT_RADIUS })}. ${t("shell.changeLocation")}`}
        className="flex h-full w-[190px] shrink-0 cursor-pointer flex-col items-start justify-center gap-(--ml-space-4) border-r border-(--ml-border-default) px-(--ml-space-16) py-[10px] text-left hover:bg-(--ml-bg-subtle)"
      >
        <span className="t-d-caption text-(--ml-text-secondary)">{t("home.near")}</span>{" "}
        <span className="t-d-body flex items-center gap-(--ml-space-8) whitespace-nowrap text-(--ml-text-primary)">
          <Icon name="location" size={18} className="text-(--ml-icon-brand)" />
          {t("home.nearValue", { area, km: DEFAULT_RADIUS })}
        </span>
      </button>
      <div className="flex shrink-0 px-(--ml-space-8)">
        <button
          type="submit"
          className="t-m-button inline-flex h-[48px] cursor-pointer items-center gap-(--ml-space-8) rounded-(--ml-radius-md) bg-(--ml-bg-brand) px-(--ml-space-20) text-(--ml-text-on-brand) hover:bg-(--ml-bg-brand-hover) active:bg-(--ml-bg-brand-strong)"
        >
          <Icon name="search" size={20} className="text-(--ml-icon-on-brand)" />
          {t("home.search")}
        </button>
      </div>
    </form>
  );
}

function DonorEntry({
  t,
  hydrated,
  donor,
  requests,
  radiusKm,
  variant,
}: {
  t: TFunction;
  hydrated: boolean;
  donor: { group: string; optedIn: boolean; available: boolean } | undefined;
  requests: number;
  radiusKm?: number;
  variant: "card" | "row";
}) {
  const on = !!donor && donor.optedIn && donor.available;
  const group = donor?.group ?? "";
  let detail: string;
  if (!donor || !donor.optedIn) detail = t("home.donorNotVolunteering");
  else if (!donor.available) detail = t("home.donorPaused", { group });
  else if (variant === "card")
    detail = t("home.donorAvailable", {
      group,
      requests: t(`home.requestsNearby.${plural(requests)}`, { n: requests }),
    });
  else
    detail = `${group} · ${t(`home.requestsWithin.${plural(requests)}`, { n: requests, km: radiusKm ?? 5 })}`;

  if (variant === "row") {
    const title = !donor?.optedIn
      ? t("home.donorWebOff")
      : donor.available
        ? t("home.donorWebAvailable")
        : t("home.donorWebPaused");
    return (
      <Link
        href={DONOR_HREF}
        className="flex min-h-[44px] items-center gap-(--ml-space-12) text-(--ml-text-primary) no-underline"
      >
        <Icon name="donor" size={22} className="text-(--ml-icon-brand)" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="t-d-label-strong">{hydrated ? title : <Skeleton className="w-[140px]" />}</span>
          <span className="t-d-caption text-(--ml-text-secondary)">
            {hydrated ? detail : <Skeleton className="mt-1 w-[200px]" />}
          </span>
        </span>
        <Icon name="chevron-right" size={18} className="text-(--ml-icon-secondary)" />
      </Link>
    );
  }
  return (
    <Link
      href={DONOR_HREF}
      className="hover:shadow-ml-1 flex items-center gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-16) py-(--ml-space-12) text-(--ml-text-primary) no-underline sm:rounded-(--ml-radius-xl)"
    >
      <Icon name="donor" size={22} className="text-(--ml-icon-brand)" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="t-m-body-strong">{t("home.donorMode")}</span>
        <span className="t-m-caption text-(--ml-text-secondary)">
          {hydrated ? detail : <Skeleton className="mt-1 w-[180px]" />}
        </span>
      </span>
      {hydrated && (
        <Badge tone={on ? "success" : "neutral"} icon={on ? "check" : "close"}>
          {on ? t("home.donorOn") : t("home.donorOff")}
        </Badge>
      )}
    </Link>
  );
}

function syncText(n: NearbyPharmacy, t: TFunction, locale: Locale, web: boolean) {
  const age = ageLabel(n.syncMinutes, locale);
  if (n.stale) return t(web ? "home.syncedStaleWeb" : "home.syncedStale", { age });
  if (web && n.pharmacy.courier?.available) return t("home.syncedCourier", { age });
  return t("home.synced", { age });
}

/** < 1024 list row (18:166). */
function NearbyRow({ n, t, locale }: { n: NearbyPharmacy; t: TFunction; locale: Locale }) {
  const p = n.pharmacy;
  const status = p.courier?.available
    ? t("home.courierAvailable")
    : p.openNow
      ? t("home.openTill", { time: clockLabel(p.closesAt, locale) })
      : t("home.closedNow");
  return (
    <Link
      href={pharmacyHref(p.id)}
      className="flex items-center gap-(--ml-space-12) px-(--ml-space-16) py-[14px] text-(--ml-text-primary) no-underline hover:bg-(--ml-bg-subtle)"
    >
      <span className="flex size-[40px] shrink-0 items-center justify-center rounded-(--ml-radius-md) bg-(--ml-bg-brand-subtle)">
        <Icon name="pharmacy" size={20} className="text-(--ml-icon-brand)" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
        <span className="t-m-body-strong">{p.name}</span>
        <span className="t-m-caption text-(--ml-text-secondary)">
          {distanceLabel(p.distanceKm, locale)} · {p.shortAddress ?? p.address} · {status}
        </span>
        <span
          data-testid={`sync-${p.id}`}
          className={cx(
            "t-m-caption flex items-center gap-(--ml-space-4)",
            n.stale ? "text-(--ml-status-warning-fg)" : "text-(--ml-text-secondary)",
          )}
        >
          <Icon name={n.stale ? "clock" : "refresh"} size={12} />
          {syncText(n, t, locale, false)}
        </span>
      </span>
      <Icon name="chevron-right" size={18} className="text-(--ml-icon-secondary)" />
    </Link>
  );
}

/** ≥ 1024 card (19:312). */
function NearbyCard({ n, t, locale }: { n: NearbyPharmacy; t: TFunction; locale: Locale }) {
  const p = n.pharmacy;
  return (
    <Link
      href={pharmacyHref(p.id)}
      className="hover:shadow-ml-1 flex flex-col gap-[14px] rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-20) text-(--ml-text-primary) no-underline"
    >
      <span className="flex items-center gap-(--ml-space-12)">
        <span className="flex size-[44px] shrink-0 items-center justify-center rounded-(--ml-radius-md) bg-(--ml-bg-brand-subtle)">
          <Icon name="pharmacy" size={22} className="text-(--ml-icon-brand)" />
        </span>
        <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
          <span className="t-d-h3">{p.name}</span>
          <span className="t-d-caption flex items-center gap-[6px] text-(--ml-text-secondary)">
            <Icon name="shield" size={14} className="shrink-0 text-(--ml-icon-brand)" />
            <span className="min-w-0 flex-1">
              {p.verified ? `${t("home.verifiedDemo")} · ` : ""}
              {p.shortAddress ?? p.address}
            </span>
          </span>
        </span>
      </span>
      <span className="flex items-start gap-(--ml-space-16) whitespace-nowrap">
        <span className="flex flex-col">
          <span className="t-d-caption text-(--ml-text-secondary)">{t("home.distance")}</span>
          <span className="t-d-body-strong">{distanceLabel(p.distanceKm, locale)}</span>
        </span>
        <span className="flex flex-col">
          <span className="t-d-caption text-(--ml-text-secondary)">{t("home.hours")}</span>
          <span className="t-d-body-strong">
            {p.openNow ? t("home.until", { time: clockLabel(p.closesAt, locale) }) : t("home.closedNow")}
          </span>
        </span>
      </span>
      <span
        className={cx(
          "t-d-caption-strong flex items-center gap-[6px] rounded-(--ml-radius-sm) px-[10px] py-(--ml-space-8)",
          n.stale
            ? "bg-(--ml-status-warning-bg) text-(--ml-status-warning-fg)"
            : "bg-(--ml-bg-subtle) text-(--ml-text-secondary)",
        )}
      >
        <Icon name={n.stale ? "clock" : "refresh"} size={14} className="shrink-0" />
        <span data-testid={`sync-web-${n.pharmacy.id}`} className="min-w-0 flex-1">
          {syncText(n, t, locale, true)}
        </span>
      </span>
    </Link>
  );
}

function ShortcutCard({ s, t, locale }: { s: StockShortcut; t: TFunction; locale: Locale }) {
  const v = s.variant;
  const pharmacies = t(`home.pharmacies.${s.pharmacies === 1 ? "one" : "other"}`, { n: s.pharmacies });
  const price = s.fromPrice !== null ? localizeDigits(formatBDT(s.fromPrice), locale) : "";
  const unit = unitLabel(v.unit, 1, locale);
  const meta = (web: boolean) =>
    s.pharmacies === 0
      ? t("home.shortcutNone")
      : v.rx
        ? t(web ? "home.shortcutRxWeb" : "home.shortcutRx", { pharmacies })
        : t(web ? "home.shortcutPriceWeb" : "home.shortcutPrice", { pharmacies, price, unit });
  return (
    <Link
      href={searchHref({ q: v.name, variant: v.id })}
      className="hover:shadow-ml-1 flex w-full flex-col gap-(--ml-space-8) rounded-[10px] border border-(--ml-border-default) bg-(--ml-bg-base) p-[14px] text-(--ml-text-primary) no-underline lg:flex-row lg:items-center lg:gap-(--ml-space-12) lg:px-(--ml-space-16)"
    >
      <span className="flex items-center gap-[6px] lg:shrink-0">
        <Icon name="medicine" size={18} className="text-(--ml-icon-brand) lg:hidden" />
        <Icon name="medicine" size={20} className="hidden text-(--ml-icon-brand) lg:block" />
        <span className="min-w-0 flex-1 lg:hidden" />
        {v.rx && (
          <Badge tone="warning" showIcon={false} className="lg:hidden">
            {t("home.rx")}
          </Badge>
        )}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-(--ml-space-8) lg:gap-0">
        <span className="t-m-label-strong">{medicineName(v, locale)}</span>
        <span className="t-m-caption text-(--ml-text-secondary)">
          <span className="lg:hidden">{meta(false)}</span>
          <span className="hidden lg:inline">{meta(true)}</span>
        </span>
      </span>
    </Link>
  );
}
