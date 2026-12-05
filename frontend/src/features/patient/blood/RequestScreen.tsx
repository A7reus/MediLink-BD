"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { BloodGroupPicker, type BloodGroupValue } from "@/components/ui/BloodGroup";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button } from "@/components/ui/Button";
import { Checkbox } from "@/components/ui/Checkbox";
import { Chip } from "@/components/ui/Chip";
import { controlClasses, Field, SelectField } from "@/components/ui/Field";
import { QuantityStepper } from "@/components/ui/QuantityStepper";
import { RadiusSlider, type RadiusKm } from "@/components/ui/RadiusSlider";
import { SegmentedControl } from "@/components/ui/SegmentedControl";
import { PatientPage, PatientPageHeader } from "@/components/shell/Page";
import { useHideTabBar } from "@/components/shell/PatientShell";
import { myRequests, validateRequest, type RequestFieldError } from "@/domain/blood/blood";
import type { BloodComponent, BloodRequest, Urgency } from "@/domain/types";
import { formatNumber, localizeDigits, useLocale, useT, type MessageKey } from "@/i18n";
import { cx } from "@/lib/cx";
import { DEFAULT_NEEDED_BY, MY_INSTITUTION_ID } from "@/mock/seed";
import { clock } from "@/store/clock";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import { EmergencyNote, GroupTile, SummaryRows } from "./BloodParts";
import { componentKey, dayLabel, requestWhat, timeLabel, whenLabel, placeName } from "./format";

const COMPONENTS: BloodComponent[] = ["red_cells", "whole_blood", "platelets", "plasma", "unknown"];
const URGENCIES: Urgency[] = ["urgent", "within_24h", "planned"];
const DRAFT_KEY = "medilink-bd-blood-draft";

interface Draft {
  group: BloodGroupValue | null;
  component: BloodComponent;
  units: number;
  institutionId: string | null;
  neededBy: number;
  urgency: Urgency;
  radiusKm: RadiusKm;
  contact: "facility" | "app";
  notes: string;
  consent: boolean;
}

const EMPTY: Draft = {
  group: null,
  component: "red_cells",
  units: 1,
  institutionId: null,
  neededBy: 0,
  urgency: "urgent",
  radiusKm: 5,
  contact: "facility",
  notes: "",
  consent: false,
};

export const matchHref = (id: string) => `/patient/blood/match/?id=${encodeURIComponent(id)}`;

function fromRequest(r: BloodRequest): Draft {
  return {
    group: r.group,
    component: r.component,
    units: r.units,
    institutionId: r.institutionId,
    neededBy: r.neededBy,
    urgency: r.urgency,
    radiusKm: ([2, 5, 10, 20].includes(r.radiusKm) ? r.radiusKm : 5) as RadiusKm,
    contact: r.contact,
    notes: r.notes ?? "",
    consent: false,
  };
}

const toLocalInput = (ts: number) => {
  const d = new Date(ts);
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
};

/**
 * U07 Request blood — form (28:5690 / 28:6007 / 34:785), invalid (35:1453, also `?demo=invalid`)
 * and the mobile review step (28:5740). Submits once per mount (client token) and opens U08.
 * `?from=<REQ-id>` pre-fills the form (U08 "Edit request" / "Edit and resubmit").
 */
export function RequestScreen() {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const api = useApi();
  const hydrated = useHydrated();
  const state = useDemoState();
  const demoInvalid = params.get("demo") === "invalid";
  const fromId = params.get("from");
  const source = hydrated && fromId ? state.requests.find((r) => r.id === fromId && r.mine) : undefined;

  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [unitsValid, setUnitsValid] = useState(!demoInvalid);
  const [showErrors, setShowErrors] = useState(demoInvalid);
  const [submitting, setSubmitting] = useState(false);
  const [message, setMessage] = useState("");
  const [now, setNow] = useState(0);
  const [clientToken] = useState(() => `blood-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const [initialised, setInitialised] = useState(false);
  useHideTabBar();

  // Initialise once the persisted store is available (needed-by default depends on the clock).
  // Done during render (adjusting state to the store), not in an effect.
  if (hydrated && !initialised) {
    const n = clock.now();
    setInitialised(true);
    setNow(n);
    if (source) {
      setDraft(fromRequest(source));
    } else {
      let restored: Draft | null = null;
      if (!demoInvalid) {
        try {
          const raw = window.sessionStorage.getItem(DRAFT_KEY);
          if (raw) restored = { ...EMPTY, ...(JSON.parse(raw) as Partial<Draft>), consent: false };
        } catch {
          restored = null;
        }
      }
      // `?demo=invalid` (35:1453): consent given, group / facility / units missing → "Fix 3 fields".
      const base = restored ?? (demoInvalid ? { ...EMPTY, consent: true } : EMPTY);
      setDraft({ ...base, neededBy: base.neededBy > n ? base.neededBy : DEFAULT_NEEDED_BY(n) });
    }
  }

  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  const institutions = useMemo(() => state.institutions.filter((i) => i.verified), [state.institutions]);
  const inst = institutions.find((i) => i.id === draft.institutionId);
  const facilityName = (inst && placeName(inst.shortName, locale)) || t("blood.req.consentFacility");

  const errors: RequestFieldError[] = useMemo(() => {
    if (!now) return [];
    const errs = validateRequest(
      { ...draft, units: unitsValid ? draft.units : 0, notes: draft.notes },
      Math.min(now, clock.now()),
    );
    return errs;
  }, [draft, unitsValid, now]);
  const visibleErrors = showErrors ? errors : [];
  const has = (f: RequestFieldError) => visibleErrors.includes(f);
  const blocked = showErrors && errors.length > 0;

  const mine = hydrated ? myRequests(state) : [];
  const latest = mine[0];

  const fieldErr: Record<RequestFieldError, MessageKey> = {
    group: "blood.req.errGroup",
    institutionId: "blood.req.errFacility",
    units: "blood.req.errUnits",
    consent: "blood.req.errConsent",
    neededBy: "blood.req.errNeededBy",
  };

  const tryReview = (): boolean => {
    setShowErrors(true);
    if (errors.length > 0) {
      setMessage("");
      window.scrollTo({ top: 0, behavior: "smooth" });
      return false;
    }
    return true;
  };

  const submit = async () => {
    if (submitting || !tryReview() || !draft.group || !draft.institutionId) return;
    setSubmitting(true);
    setMessage("");
    if (source && (source.status === "pending_verification" || source.status === "searching")) {
      await api.cancelBloodRequest(source.id, "patient");
    }
    const res = await api.createBloodRequest({
      clientToken,
      group: draft.group,
      component: draft.component,
      units: draft.units,
      institutionId: draft.institutionId,
      neededBy: draft.neededBy,
      urgency: draft.urgency,
      radiusKm: draft.radiusKm,
      contact: draft.contact,
      notes: draft.notes,
      consent: draft.consent,
    });
    if (res.ok) {
      try {
        window.sessionStorage.removeItem(DRAFT_KEY);
      } catch {}
      const created = myRequests(res.state)[0];
      router.push(matchHref(created.id));
      return;
    }
    setSubmitting(false);
    setMessage(t("blood.req.submitError", { message: res.error.message }));
  };

  const saveDraft = () => {
    try {
      window.sessionStorage.setItem(DRAFT_KEY, JSON.stringify({ ...draft, consent: false }));
    } catch {}
    setMessage(t("blood.req.draftSaved"));
  };

  const fixBody = [
    errors.some((e) => e === "group" || e === "institutionId" || e === "units")
      ? t("blood.req.fixBody")
      : null,
    errors.includes("consent") ? t("blood.req.fixConsent") : null,
    errors.includes("neededBy") ? t("blood.req.fixNeededBy") : null,
  ].filter(Boolean);

  const neededByText = draft.neededBy
    ? t("blood.req.neededByValue", {
        day: dayLabel(draft.neededBy, now || draft.neededBy, locale, true),
        time: timeLabel(draft.neededBy, locale),
      })
    : "";
  const kmLabel = (km: number) => `${formatNumber(km, locale)} ${locale === "bn" ? "কিমি" : "km"}`;
  const what = requestWhat(draft, locale);
  const urgencyVars = {
    urgency: t(`blood.urgencyShort.${draft.urgency}` as MessageKey),
    when: draft.neededBy ? whenLabel(draft.neededBy, now || draft.neededBy, locale) : "",
  };

  const summaryCard = (web: boolean) => (
    <section
      data-testid={web ? "request-summary-web" : "request-review"}
      className="flex w-full flex-col gap-(--ml-space-16) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16) lg:p-(--ml-space-20)"
    >
      <div className="flex items-center gap-(--ml-space-12)">
        {draft.group ? <GroupTile group={draft.group} /> : null}
        <div className="flex min-w-0 flex-col">
          <h2 className="t-m-h3 m-0 text-(--ml-text-primary)">{what}</h2>
          <p className="t-m-caption m-0 text-(--ml-status-critical-fg)">
            {/* 28:6007 web aside: "Urgent · today 9:00 pm"; 28:5740 review: "… · needed by …". */}
            {t(web ? "blood.review.urgencyLineWeb" : "blood.review.urgencyLine", urgencyVars)}
          </p>
        </div>
      </div>
      <SummaryRows
        labelWidth={web ? "w-[110px]" : "w-[120px]"}
        rows={[
          {
            label: t("blood.review.facility"),
            value: web
              ? (inst && placeName(inst.shortName, locale)) || "—"
              : inst
                ? placeName(inst.name, locale)
                : "—",
          },
          {
            label: t(web ? "blood.review.radiusWeb" : "blood.review.radius"),
            value: kmLabel(draft.radiusKm),
          },
          { label: t("blood.review.contact"), value: t(`blood.contact.${draft.contact}`) },
          ...(web
            ? [{ label: t("blood.req.summaryStatus"), value: t("blood.req.summaryPending") }]
            : draft.notes.trim()
              ? [{ label: t("blood.review.notes"), value: draft.notes.trim() }]
              : []),
        ]}
      />
    </section>
  );

  const yourRequest = latest ? (
    <Link
      href={matchHref(latest.id)}
      data-testid="your-request-link"
      className="t-m-label-strong flex min-h-[44px] items-center gap-(--ml-space-8) text-(--ml-text-brand) no-underline hover:underline"
    >
      <Icon name="blood" size={18} />
      <span className="min-w-0 flex-1">
        {t("blood.req.yourRequest", {
          id: latest.id,
          status: t(`blood.status.${latest.status}` as MessageKey),
        })}
      </span>
      <Icon name="chevron-right" size={18} />
    </Link>
  ) : null;

  // ------------------------------------------------------------ review (mobile, 28:5740)
  // `?step=review` keeps the browser back button on the form; a reload without data falls back.
  const reviewing = params.get("step") === "review" && now > 0 && errors.length === 0;
  if (reviewing) {
    return (
      <PatientPage className="pb-[112px] lg:pb-0">
        <div data-testid="screen-patient-blood-request" className="flex flex-col gap-(--ml-space-16)">
          <PatientPageHeader
            title={t("blood.review.title")}
            backHref="history"
            roleSwitcher={false}
            className="pb-0"
          />
          {summaryCard(false)}
          <section className="flex flex-col gap-[10px] rounded-(--ml-radius-lg) bg-(--ml-bg-subtle) p-(--ml-space-16)">
            <h2 className="t-m-label-strong m-0 text-(--ml-text-primary)">{t("blood.review.nextTitle")}</h2>
            <ol className="m-0 flex list-none flex-col gap-[10px] p-0">
              {[
                t("blood.review.next1", { facility: facilityName }),
                t("blood.review.next2"),
                t("blood.review.next3"),
              ].map((s, i) => (
                <li key={i} className="flex items-start gap-[10px]">
                  <span className="t-m-caption-strong flex size-[22px] shrink-0 items-center justify-center rounded-(--ml-radius-full) border border-(--ml-border-strong) text-(--ml-text-secondary)">
                    {formatNumber(i + 1, locale)}
                  </span>
                  <span className="t-m-caption min-w-0 flex-1 text-(--ml-text-primary)">{s}</span>
                </li>
              ))}
            </ol>
          </section>
          <EmergencyNote />
          {message && (
            <p role="alert" className="t-m-label m-0 text-(--ml-status-critical-fg)">
              {message}
            </p>
          )}
        </div>
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-20) pt-(--ml-space-12) pb-[calc(var(--ml-space-24)+var(--ml-safe-area-bottom))] sm:px-(--ml-space-24)">
          <Button variant="danger" icon="check" fullWidth loading={submitting} onClick={submit}>
            {t("blood.req.submit")}
          </Button>
        </div>
      </PatientPage>
    );
  }

  // ------------------------------------------------------------ form
  const sectionCls =
    "flex flex-col gap-(--ml-space-16) lg:gap-(--ml-space-20) lg:rounded-(--ml-radius-lg) lg:border lg:border-(--ml-border-default) lg:bg-(--ml-bg-base) lg:p-(--ml-space-24)";
  const sectionTitle = "t-d-h3 m-0 hidden text-(--ml-text-primary) lg:block";
  const reqTag = (
    <span className="t-m-caption ml-[6px] text-(--ml-text-secondary)">{t("blood.req.required")}</span>
  );

  return (
    <PatientPage className="pb-[112px] lg:pb-0">
      <div
        data-testid="screen-patient-blood-request"
        className="mx-auto flex w-full flex-col lg:max-w-[1200px]"
      >
        <Breadcrumbs
          className="hidden pt-(--ml-space-24) lg:block"
          items={[
            { label: t("blood.req.crumbHome"), href: "/patient/" },
            { label: t("blood.req.crumbBlood"), href: "/patient/blood/request/" },
            { label: t("blood.req.crumbNew") },
          ]}
        />
        <PatientPageHeader
          title={t("page.patient.bloodRequest")}
          backHref="/patient/"
          className="lg:pt-[16px]! lg:pb-[2px]! lg:[&>button]:hidden"
        />
        <p className="t-d-body m-0 hidden pb-[18px] text-(--ml-text-secondary) lg:block">
          {t("blood.req.intro")}
        </p>

        <div className="flex flex-col gap-(--ml-space-16) lg:grid lg:grid-cols-[minmax(0,768px)_minmax(0,400px)] lg:items-start lg:justify-between lg:gap-(--ml-space-32)">
          <form
            noValidate
            aria-label={t("page.patient.bloodRequest")}
            onSubmit={(e) => {
              e.preventDefault();
              if (window.matchMedia("(min-width: 1024px)").matches) void submit();
              else if (tryReview()) {
                const sp = new URLSearchParams(params.toString());
                sp.delete("demo");
                sp.set("step", "review");
                router.push(`/patient/blood/request/?${sp.toString()}`);
                window.scrollTo({ top: 0 });
              }
            }}
            className="flex min-w-0 flex-col gap-(--ml-space-16)"
          >
            {yourRequest}
            {blocked ? (
              <div
                role="alert"
                data-testid="blood-fix-summary"
                className="flex w-full items-start gap-(--ml-space-12) rounded-(--ml-radius-md) border border-(--ml-status-critical-border) bg-(--ml-status-critical-bg) px-(--ml-space-16) py-[14px]"
              >
                <Icon name="alert" size={22} className="text-(--ml-status-critical-fg)" />
                <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-4)">
                  <p className="t-m-body m-0 text-(--ml-text-primary)">
                    {errors.length === 1
                      ? t("blood.req.fixTitleOne")
                      : t("blood.req.fixTitle", { n: errors.length })}
                  </p>
                  {fixBody.map((b) => (
                    <p key={b} className="t-m-caption m-0 text-(--ml-text-secondary)">
                      {b}
                    </p>
                  ))}
                </div>
              </div>
            ) : (
              <EmergencyNote className="lg:hidden" />
            )}

            {/* What is needed */}
            <section className={sectionCls} aria-labelledby="blood-sec-needed">
              <h2 id="blood-sec-needed" className={sectionTitle}>
                {t("blood.req.sectionNeeded")}
              </h2>
              <div className="flex flex-col gap-(--ml-space-8)">
                <p
                  id="blood-group-label"
                  className={cx(
                    "t-m-label-strong m-0",
                    has("group") ? "text-(--ml-status-critical-fg)" : "text-(--ml-text-primary)",
                  )}
                >
                  {t("blood.req.group")}
                  <span
                    className={cx(
                      "t-m-caption ml-[6px]",
                      has("group") ? "text-(--ml-status-critical-fg)" : "text-(--ml-text-secondary)",
                    )}
                  >
                    {t("blood.req.required")}
                  </span>
                </p>
                <BloodGroupPicker
                  value={draft.group}
                  onChange={(g) => set("group", g)}
                  aria-label={t("blood.req.group")}
                  className="flex! flex-wrap [&>button]:w-[72px]"
                />
                {has("group") && (
                  <p className="t-m-caption m-0 text-(--ml-status-critical-fg)" id="blood-group-error">
                    {t(fieldErr.group)}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-(--ml-space-16) lg:flex-row lg:items-start lg:justify-between">
                <div className="flex flex-col gap-(--ml-space-8)">
                  <p id="blood-component-label" className="t-m-label-strong m-0 text-(--ml-text-primary)">
                    {t("blood.req.component")}
                  </p>
                  <div
                    role="group"
                    aria-labelledby="blood-component-label"
                    className="flex flex-wrap gap-(--ml-space-8)"
                  >
                    {COMPONENTS.map((c) => (
                      <Chip key={c} selected={draft.component === c} onClick={() => set("component", c)}>
                        {t(componentKey(c))}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap items-start justify-between gap-(--ml-space-12) gap-y-(--ml-space-8) lg:flex-col lg:gap-(--ml-space-8)">
                  {/* Wraps the stepper under its label below ~330 px of content width (320 px phones). */}
                  <div className="flex min-w-0 flex-1 basis-[100px] flex-col lg:flex-none lg:basis-auto">
                    <p className="t-m-label-strong m-0 text-(--ml-text-primary)">
                      <span className="lg:hidden">{t("blood.req.unitsNeeded")}</span>
                      <span className="hidden lg:inline">{t("blood.req.unitsWeb")}</span>
                      {reqTag}
                    </p>
                    <p className="t-m-caption m-0 max-w-[150px] text-(--ml-text-secondary) lg:hidden">
                      {t("blood.req.unitsHelper")}
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-(--ml-space-4) lg:items-start">
                    <QuantityStepper
                      value={draft.units}
                      onChange={(n) => set("units", n)}
                      unit={t("blood.unitsWord")}
                      min={1}
                      max={10}
                      locale={locale}
                      label={t("blood.req.unitsLabel")}
                      decreaseLabel={t("blood.req.unitsDecrease")}
                      increaseLabel={t("blood.req.unitsIncrease")}
                      onValidityChange={setUnitsValid}
                      defaultDraft={demoInvalid ? "0" : undefined}
                      describedBy={has("units") ? "blood-units-error" : undefined}
                    />
                    {has("units") && (
                      <p
                        id="blood-units-error"
                        className="t-m-caption m-0 flex items-center gap-[6px] text-(--ml-status-critical-fg)"
                      >
                        <Icon name="alert" size={14} />
                        {t(fieldErr.units)}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            </section>

            {/* Where and when */}
            <section className={sectionCls} aria-labelledby="blood-sec-where">
              <h2 id="blood-sec-where" className={sectionTitle}>
                {t("blood.req.sectionWhere")}
              </h2>
              <SelectField
                label={t("blood.req.facility")}
                placeholder={t("blood.req.facilityPlaceholder")}
                value={draft.institutionId ?? ""}
                onChange={(e) => set("institutionId", e.target.value || null)}
                error={has("institutionId") ? t(fieldErr.institutionId) : undefined}
                data-testid="blood-facility"
              >
                {institutions.map((i) => (
                  <option key={i.id} value={i.id}>
                    {t("blood.req.facilityOption", { name: placeName(i.name, locale) })}
                  </option>
                ))}
              </SelectField>
              <div className="flex flex-col gap-(--ml-space-16) lg:grid lg:grid-cols-2">
                <NeededByField
                  label={t("blood.req.neededBy")}
                  value={draft.neededBy}
                  text={neededByText}
                  error={has("neededBy") ? t(fieldErr.neededBy) : undefined}
                  onChange={(ts) => set("neededBy", ts)}
                />
                <SelectField
                  label={t("blood.req.urgency")}
                  value={draft.urgency}
                  onChange={(e) => set("urgency", e.target.value as Urgency)}
                >
                  {URGENCIES.map((u) => (
                    <option key={u} value={u}>
                      {t(`blood.urgency.${u}` as MessageKey)}
                    </option>
                  ))}
                </SelectField>
              </div>
              <div className="flex flex-col gap-(--ml-space-8)">
                <p className="t-m-label-strong m-0 text-(--ml-text-primary)">{t("blood.req.notify")}</p>
                <RadiusSlider
                  value={draft.radiusKm}
                  onChange={(km) => set("radiusKm", km)}
                  label={t("blood.req.radius")}
                  formatKm={kmLabel}
                  formatNumber={(n) => localizeDigits(n, locale)}
                />
              </div>
            </section>

            {/* Contact and consent */}
            <section className={sectionCls} aria-labelledby="blood-sec-contact">
              <h2 id="blood-sec-contact" className={sectionTitle}>
                {t("blood.req.sectionContact")}
              </h2>
              <div className="flex flex-col gap-(--ml-space-8)">
                <p className="t-m-label-strong m-0 text-(--ml-text-primary) lg:hidden">
                  {t("blood.req.contactPref")}
                </p>
                <div className="lg:hidden">
                  <SegmentedControl
                    aria-label={t("blood.req.contactPref")}
                    value={draft.contact}
                    onChange={(v) => set("contact", v)}
                    className="flex w-full"
                    options={[
                      { value: "facility", label: t("blood.contact.facility"), icon: "hospital" },
                      { value: "app", label: t("blood.contact.app"), icon: "notification" },
                    ]}
                  />
                </div>
                <div className="hidden lg:block">
                  <SegmentedControl
                    aria-label={t("blood.req.contactPref")}
                    value={draft.contact}
                    onChange={(v) => set("contact", v)}
                    className="flex w-full"
                    options={[
                      { value: "facility", label: t("blood.contactWeb.facility"), icon: "hospital" },
                      { value: "app", label: t("blood.contactWeb.app"), icon: "notification" },
                    ]}
                  />
                </div>
              </div>
              <Field
                label={t("blood.req.notes")}
                helper={t("blood.req.notesHelper")}
                value={draft.notes}
                maxLength={120}
                onChange={(e) => set("notes", e.target.value)}
              />
              <div className="flex flex-col">
                <Checkbox
                  checked={draft.consent}
                  onChange={(e) => set("consent", e.target.checked)}
                  aria-invalid={has("consent") || undefined}
                  aria-describedby={has("consent") ? "blood-consent-error" : undefined}
                  label={
                    <>
                      <span className="lg:hidden">{t("blood.req.consent", { facility: facilityName })}</span>
                      <span className="hidden lg:inline">
                        {t("blood.req.consentWeb", { facility: facilityName })}
                      </span>
                    </>
                  }
                  className="items-start lg:items-center [&>span:first-child]:mt-[2px]"
                />
                {has("consent") && (
                  <p
                    id="blood-consent-error"
                    className="t-m-caption m-0 flex items-center gap-[6px] text-(--ml-status-critical-fg)"
                  >
                    <Icon name="alert" size={14} />
                    {t(fieldErr.consent)}
                  </p>
                )}
              </div>
              <p className="t-m-caption m-0 flex items-start gap-(--ml-space-8) text-(--ml-text-secondary) lg:hidden">
                <Icon name="shield" size={16} className="mt-[1px] text-(--ml-icon-secondary)" />
                {t("blood.req.free")}
              </p>
            </section>

            {message && (
              <p
                role="status"
                className="t-m-label m-0 text-(--ml-text-secondary)"
                data-testid="blood-form-message"
              >
                {message}
              </p>
            )}

            {/* Web actions (28:6007) */}
            <div className="hidden items-center gap-(--ml-space-12) lg:flex">
              <Button type="submit" variant="danger" icon="check" loading={submitting} disabled={blocked}>
                {t("blood.req.submit")}
              </Button>
              <Button variant="quiet" onClick={saveDraft}>
                {t("blood.req.saveDraft")}
              </Button>
              <span className="t-d-caption ml-auto text-(--ml-text-secondary)">
                {t("blood.req.freeShort")}
              </span>
            </div>

            {/* Mobile sticky action bar (28:5690) */}
            <div className="fixed inset-x-0 bottom-0 z-20 border-t border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-20) pt-(--ml-space-12) pb-[calc(var(--ml-space-24)+var(--ml-safe-area-bottom))] sm:px-(--ml-space-24) lg:hidden">
              <Button type="submit" variant="danger" icon="arrow-right" fullWidth disabled={blocked}>
                {t("blood.req.review")}
              </Button>
            </div>
          </form>

          {/* Web side column (28:6007) */}
          <aside className="hidden flex-col gap-(--ml-space-16) lg:-mt-[78px] lg:flex">
            <EmergencyNote />
            {summaryCard(true)}
            <section className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-lg) bg-(--ml-bg-subtle) p-(--ml-space-20)">
              <h2 className="t-m-label-strong m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-primary)">
                <Icon name="hospital" size={18} className="text-(--ml-icon-brand)" />
                {placeName(
                  (inst ?? state.institutions.find((i) => i.id === MY_INSTITUTION_ID))?.name ?? "",
                  locale,
                )}
              </h2>
              <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("blood.req.facilityCardMeta")}</p>
              <p className="t-m-caption-strong m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-brand)">
                <Icon name="phone" size={16} />
                {t("blood.req.facilityCardPhone")}
              </p>
            </section>
            <section className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-lg) bg-(--ml-bg-warm) p-(--ml-space-20)">
              <h2 className="t-m-label-strong m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-primary)">
                <Icon name="shield" size={18} className="text-(--ml-icon-brand)" />
                {t("blood.req.privacyTitle")}
              </h2>
              <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("blood.req.privacyBody")}</p>
            </section>
          </aside>
        </div>
      </div>
    </PatientPage>
  );
}

/** Needed-by field: Figma shows "Today, 9:00 pm" + calendar; a native datetime picker sits on top. */
function NeededByField({
  label,
  value,
  text,
  error,
  onChange,
}: {
  label: string;
  value: number;
  text: string;
  error?: string;
  onChange: (ts: number) => void;
}) {
  return (
    <div className="flex w-full flex-col items-start gap-[6px]">
      <label htmlFor="blood-needed-by" className="t-m-label text-(--ml-text-primary)">
        {label}
      </label>
      <div className={controlClasses({ invalid: Boolean(error) })}>
        <span className="t-m-body min-w-0 flex-1 truncate text-(--ml-text-primary)" aria-hidden>
          {text}
        </span>
        <Icon name="calendar" size={20} className="text-(--ml-icon-secondary)" />
        <input
          id="blood-needed-by"
          type="datetime-local"
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={error ? "blood-needed-by-error" : undefined}
          value={value ? toLocalInput(value) : ""}
          onChange={(e) => {
            const ts = new Date(e.target.value).getTime();
            if (Number.isFinite(ts)) onChange(ts);
          }}
          className="absolute inset-0 cursor-pointer opacity-0"
        />
      </div>
      {error && (
        <p
          id="blood-needed-by-error"
          className="t-m-caption m-0 flex items-center gap-[6px] text-(--ml-status-critical-fg)"
        >
          <Icon name="alert" size={14} />
          {error}
        </p>
      )}
    </div>
  );
}
