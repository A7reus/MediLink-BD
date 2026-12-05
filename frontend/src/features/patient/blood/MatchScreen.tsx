"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge, type BadgeTone } from "@/components/ui/Badge";
import { Breadcrumbs } from "@/components/ui/Breadcrumbs";
import { Button, ButtonLink } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { EmptyState } from "@/components/ui/EmptyState";
import { IconButton } from "@/components/ui/IconButton";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { Timeline, type TimelineStatus } from "@/components/ui/Timeline";
import { PatientPage, PatientPageHeader } from "@/components/shell/Page";
import { useHideTabBar } from "@/components/shell/PatientShell";
import { AnimatedNumber, useListPresence } from "@/components/ui/motion";
import {
  distanceBand,
  donorAreaClusters,
  donorDistanceKm,
  matchStage,
  nextRadius,
  NO_MATCH_AFTER_MS,
  progress,
  responsesFor,
  type MatchStage,
} from "@/domain/blood/blood";
import type { BloodRequest, DemoState, DonorResponse, Institution } from "@/domain/types";
import { formatNumber, useLocale, useT, type Locale, type MessageKey, type TFunction } from "@/i18n";
import { cx } from "@/lib/cx";
import { useMediaQuery, WEB_QUERY } from "@/lib/use-media-query";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import {
  ContactDemoDialog,
  EmergencyNote,
  GroupTile,
  MaskedDonorCard,
  StatTile,
  UnitsBar,
} from "./BloodParts";
import { groupLabel, requestWhat, timeLabel, whenLabel, placeName } from "./format";
import { MatchMap } from "./MatchMap";
import { DemoControls, MatchMapPanel } from "./MatchPanels";

const MAP_STAGES: MatchStage[] = ["pending", "searching", "no_match", "accepted", "partial", "fulfilled"];
const SHOWN_RESPONSES: DonorResponse["status"][] = ["accepted", "scheduled", "donated"];
const BLOOD_HOME = "/patient/blood/request/";
const editHref = (id: string) => `/patient/blood/request/?from=${encodeURIComponent(id)}`;

/**
 * U08 Request matching (`/patient/blood/match/?id=<REQ-id>`). Every state is derived from the
 * shared store (`matchStage` / `progress` / `donorZones`), so institution verification /
 * confirmations and the simulated volunteers (store ticker) move this page live.
 */
export function MatchScreen() {
  const t = useT();
  const params = useSearchParams();
  const hydrated = useHydrated();
  const state = useDemoState();
  const now = useNow(1000);
  const id = params.get("id") ?? "";
  const req = hydrated ? state.requests.find((r) => r.id === id) : undefined;
  const [keepWaiting, setKeepWaiting] = useState(false);
  const raw = req ? matchStage(state, req, now) : null;
  const stage: MatchStage | null = raw === "no_match" && keepWaiting && req!.notified > 0 ? "searching" : raw;
  useHideTabBar(Boolean(stage && MAP_STAGES.includes(stage)));

  if (!hydrated) {
    return (
      <PatientPage>
        <div data-testid="screen-patient-blood-match" className="flex flex-col gap-(--ml-space-16)">
          <PatientPageHeader title={t("page.patient.bloodMatch")} backHref={BLOOD_HOME} />
          <SkeletonCard label={t("blood.match.loading")} />
        </div>
      </PatientPage>
    );
  }
  if (!req || !stage) {
    return (
      <PatientPage>
        <div data-testid="screen-patient-blood-match" className="flex flex-col gap-(--ml-space-16)">
          <PatientPageHeader title={t("page.patient.bloodMatch")} backHref={BLOOD_HOME} />
          <section
            data-testid="blood-match-not-found"
            className="rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base)"
          >
            <EmptyState
              title={t("blood.match.notFoundTitle")}
              actions={
                <ButtonLink href={BLOOD_HOME} variant="danger" icon="plus">
                  {t("blood.match.newRequest")}
                </ButtonLink>
              }
            >
              {t("blood.match.notFoundBody")}
            </EmptyState>
          </section>
        </div>
      </PatientPage>
    );
  }
  const inst = state.institutions.find((i) => i.id === req.institutionId)!;
  if (!MAP_STAGES.includes(stage)) return <ClosedView req={req} inst={inst} />;
  return (
    <MapView
      req={req}
      inst={inst}
      stage={stage}
      state={state}
      now={now}
      onKeepWaiting={() => setKeepWaiting(true)}
    />
  );
}

// ---------------------------------------------------------------- shared bits

function useActions(req: BloodRequest) {
  const api = useApi();
  const t = useT();
  const [busy, setBusy] = useState<null | "cancel" | "expand">(null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [contactOpen, setContactOpen] = useState(false);
  const [announce, setAnnounce] = useState("");
  const cancel = async () => {
    setBusy("cancel");
    const res = await api.cancelBloodRequest(req.id, "patient");
    setBusy(null);
    setConfirmCancel(false);
    setAnnounce(
      res.ok ? t("blood.match.cancelled") : t("blood.match.actionFailed", { message: res.error.message }),
    );
  };
  const expand = async (km: number) => {
    setBusy("expand");
    const res = await api.expandRadius(req.id, km);
    setBusy(null);
    setAnnounce(
      res.ok
        ? t("blood.match.expanded", { km })
        : t("blood.match.actionFailed", { message: res.error.message }),
    );
  };
  const dialogs = (
    <>
      <ConfirmDialog
        open={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={t("blood.match.cancelTitle")}
        tone="critical"
        confirmLabel={t("blood.match.cancelConfirm")}
        cancelLabel={t("blood.match.cancelKeep")}
        confirmVariant="danger"
        confirmIcon="close"
        loading={busy === "cancel"}
        onConfirm={cancel}
      >
        {t("blood.match.cancelBody")}
      </ConfirmDialog>
      <ContactDemoDialog open={contactOpen} onClose={() => setContactOpen(false)} />
      <p role="status" aria-live="polite" className="sr-only" data-testid="blood-match-announcer">
        {announce}
      </p>
    </>
  );
  return {
    busy,
    expand,
    askCancel: () => setConfirmCancel(true),
    openContact: () => setContactOpen(true),
    setAnnounce,
    dialogs,
  };
}

// ---------------------------------------------------------------- closed (35:1524 / 35:1589)

function ClosedView({ req, inst }: { req: BloodRequest; inst: Institution }) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const actions = useActions(req);
  const rejected = req.status === "rejected";
  const closedAt = req.closedAt ?? req.createdAt;
  const steps: Array<{ status: TimelineStatus; title: string; time?: string }> = [
    { status: "done", title: t("blood.tl.submitted"), time: timeLabel(req.createdAt, locale) },
  ];
  if (req.verifiedAt)
    steps.push({
      status: "done",
      title: t("blood.tl.verifiedSearching", { km: req.radiusKm }),
      time: timeLabel(req.verifiedAt, locale),
    });
  const closedText = rejected
    ? t("blood.tl.rejectedBy", { facility: placeName(inst.shortName, locale) })
    : req.status === "expired"
      ? t("blood.tl.expired")
      : req.events.some((e) => e.kind === "cancelled" && e.text.startsWith("Closed by facility"))
        ? t("blood.tl.cancelledFacility")
        : t("blood.tl.cancelled");
  steps.push({ status: "failed", title: closedText, time: timeLabel(closedAt, locale) });
  const badge: { tone: BadgeTone; key: MessageKey } = rejected
    ? { tone: "critical", key: "blood.status.rejected" }
    : { tone: "neutral", key: `blood.status.${req.status}` as MessageKey };

  return (
    <PatientPage>
      <div
        data-testid="screen-patient-blood-match"
        data-stage={req.status}
        className="flex flex-col gap-(--ml-space-16) lg:max-w-[560px]"
      >
        <PatientPageHeader title={req.id} backHref={BLOOD_HOME} className="pb-0" />
        {/* 35:1524 / 35:1589: the status tag sits 12 px under the app bar, 14 px above the card. */}
        <div className="-mt-[6px] -mb-[2px]">
          <Badge tone={badge.tone} showIcon={false}>
            {t(badge.key)}
          </Badge>
        </div>
        <section className="rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-16) pt-(--ml-space-16) pb-(--ml-space-8)">
          <Timeline steps={steps} label={t("blood.tl.label")} />
        </section>
        {rejected ? (
          <>
            <AlertBanner tone="critical" title={t("blood.match.reasonTitle")}>
              {t("blood.match.reasonBody", { reason: req.reason ?? "" })}
            </AlertBanner>
            <Button variant="secondary" icon="edit" fullWidth onClick={() => router.push(editHref(req.id))}>
              {t("blood.match.editResubmit")}
            </Button>
            <Button variant="quiet" icon="phone" fullWidth onClick={actions.openContact}>
              {t("blood.match.contactShort")}
            </Button>
          </>
        ) : (
          <>
            <AlertBanner tone="info" title={t("blood.match.closedInfoTitle")}>
              {t("blood.match.closedInfoBody")}
            </AlertBanner>
            <ButtonLink href={BLOOD_HOME} variant="danger" icon="plus" fullWidth>
              {t("blood.match.newRequest")}
            </ButtonLink>
            <ButtonLink href="/patient/" variant="quiet" fullWidth>
              {t("blood.match.backHome")}
            </ButtonLink>
          </>
        )}
        {actions.dialogs}
      </div>
    </PatientPage>
  );
}

// ---------------------------------------------------------------- map stages

function stepper(stage: MatchStage, scheduled: number) {
  // [filled bars, current index]
  switch (stage) {
    case "pending":
      return [1, 0];
    case "searching":
    case "no_match":
      return [2, 1];
    case "accepted":
      return scheduled > 0 ? [4, 3] : [3, 2];
    case "partial":
      return [5, 4];
    default:
      return [5, -1];
  }
}

function Stepper({ stage, scheduled }: { stage: MatchStage; scheduled: number }) {
  const t = useT();
  const [filled, current] = stepper(stage, scheduled);
  const labels: MessageKey[] = [
    stage === "pending" ? "blood.step.pending" : "blood.step.verified",
    "blood.step.searching",
    "blood.step.accepted",
    "blood.step.scheduled",
    "blood.step.confirmed",
  ];
  return (
    <ol
      aria-label={t("blood.step.progress")}
      className="m-0 grid list-none grid-cols-5 gap-(--ml-space-4) p-0"
    >
      {labels.map((k, i) => (
        <li
          key={k}
          aria-current={i === current ? "step" : undefined}
          className="flex min-w-0 flex-col gap-[6px]"
        >
          <span
            aria-hidden
            className={cx(
              "h-[4px] rounded-[2px]",
              i < filled ? "bg-(--ml-bg-brand)" : "bg-(--ml-border-default)",
            )}
          />
          <span
            className={cx(
              "t-m-caption truncate",
              i === current ? "t-m-caption-strong text-(--ml-text-primary)" : "text-(--ml-text-secondary)",
            )}
          >
            {t(k)}
          </span>
        </li>
      ))}
    </ol>
  );
}

function donorCard(
  r: DonorResponse,
  state: DemoState,
  req: BloodRequest,
  fulfilled: boolean,
  t: TFunction,
  locale: Locale,
) {
  {
    const d = state.donors.find((x) => x.id === r.donorId);
    const band = distanceBand(d ? donorDistanceKm(state, d, req.institutionId) : 0);
    if (r.status === "donated")
      return (
        <MaskedDonorCard
          key={r.id}
          code={r.donorId}
          meta={t(fulfilled ? "blood.donor.confirmedAt" : "blood.donor.confirmedBy", {
            time: timeLabel(r.donatedAt ?? r.updatedAt, locale),
          })}
          badge={t("blood.donor.badgeConfirmed")}
          tone="success"
          badgeIcon="check"
        />
      );
    if (r.status === "scheduled")
      return (
        <MaskedDonorCard
          key={r.id}
          code={r.donorId}
          meta={t("blood.donor.screeningAt", { time: timeLabel(r.appointmentAt ?? r.updatedAt, locale) })}
          badge={t("blood.donor.badgeScheduled")}
          tone="info"
          badgeIcon="info"
        />
      );
    return (
      <MaskedDonorCard
        key={r.id}
        code={r.donorId}
        meta={t("blood.donor.zone", {
          group: groupLabel(req.group),
          from: band.from,
          to: band.to,
          time: timeLabel(r.respondedAt, locale),
        })}
        badge={t("blood.donor.badgeAccepted")}
        tone="brand"
        badgeIcon="shield"
      />
    );
  }
}

function MapView({
  req,
  inst,
  stage,
  state,
  now,
  onKeepWaiting,
}: {
  req: BloodRequest;
  inst: Institution;
  stage: MatchStage;
  state: DemoState;
  now: number;
  onKeepWaiting: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const router = useRouter();
  const actions = useActions(req);
  const p = progress(state, req.id);
  // Chronological, as in Figma (22:1185 / 23:1444: #D01 before #D02).
  const responses = responsesFor(state, req.id)
    .filter((r) => SHOWN_RESPONSES.includes(r.status))
    .sort((a, b) => a.respondedAt - b.respondedAt);
  const hydrated = useHydrated();
  // One live map at a time: a hidden (0 × 0) Leaflet map can't fit bounds.
  const web = useMediaQuery(WEB_QUERY);
  const clusters = donorAreaClusters(state, req);
  const broadcast = stage !== "pending";
  const cardRows = useListPresence(responses, (r) => r.id, { enabled: hydrated });
  const wider = nextRadius(req.radiusKm);
  const what = requestWhat(req, locale);
  const fulfilled = stage === "fulfilled";
  const live = stage === "searching" || stage === "accepted" || stage === "partial";
  // Calm scan cue only while still looking for volunteers; stops on terminal states.
  const scanning = live && p.committed + p.confirmed < req.units;
  const acceptedCount = responses.length;
  const lastDonation = Math.max(0, ...responses.map((r) => r.donatedAt ?? 0)) || req.closedAt || now;

  // Announce stage changes (verification, acceptances, confirmations arrive live).
  const prevStage = useRef(stage);
  const { setAnnounce } = actions;
  const title = stageTitle();
  useEffect(() => {
    if (prevStage.current !== stage) {
      prevStage.current = stage;
      setAnnounce(title);
    }
  }, [stage, title, setAnnounce]);
  // New volunteer responses / withdrawals arrive live (ticker, donor app, demo controls).
  const prevCommitted = useRef(p.committed);
  const newest = responses.filter((r) => r.status === "accepted").at(-1)?.donorId;
  useEffect(() => {
    const before = prevCommitted.current;
    prevCommitted.current = p.committed;
    if (p.committed > before && newest) setAnnounce(t("bloodMap.newResponse", { id: newest }));
    else if (p.committed < before && p.confirmed === 0)
      setAnnounce(t("bloodMap.withdrawn", { n: p.committed }));
  }, [p.committed, p.confirmed, newest, setAnnounce, t]);

  function stageTitle(): string {
    switch (stage) {
      case "pending":
        return t("blood.match.pendingTitle");
      case "searching":
        return t("blood.match.searchingTitle");
      case "no_match":
        return t("blood.match.noMatchTitle");
      case "accepted":
        return p.committed > 1
          ? t("blood.match.acceptedTitleMany", { n: p.committed })
          : t("blood.match.acceptedTitle");
      case "partial":
        return t("blood.match.partialTitle", { done: p.confirmed, total: req.units });
      default:
        return t("blood.match.fulfilledTitle", { done: p.confirmed, total: req.units });
    }
  }

  const contactLink = (className?: string) => (
    <button
      type="button"
      onClick={actions.openContact}
      className={cx(
        "t-m-label-strong flex min-h-[44px] cursor-pointer items-center gap-(--ml-space-8) bg-transparent p-0 text-(--ml-text-brand) hover:underline",
        className,
      )}
    >
      <Icon name="phone" size={16} />
      {t("blood.match.contactFacility", { facility: placeName(inst.shortName, locale) })}
    </button>
  );

  const demoVerify = (
    <Link
      href={`/institution/requests/?id=${encodeURIComponent(req.id)}`}
      data-testid="demo-verify-link"
      className="t-m-caption flex min-h-[44px] items-center gap-(--ml-space-8) rounded-(--ml-radius-md) border border-dashed border-(--ml-border-strong) px-(--ml-space-12) text-(--ml-text-secondary) no-underline hover:bg-(--ml-bg-subtle)"
    >
      <Icon name="role" size={16} className="text-(--ml-icon-secondary)" />
      <span className="min-w-0 flex-1">
        <span className="lg:hidden">{t("blood.match.demoVerify")}</span>
        <span className="hidden lg:inline">{t("blood.match.demoVerifyWeb")}</span>
      </span>
      <Icon name="arrow-right" size={16} className="text-(--ml-icon-secondary)" />
    </Link>
  );

  const tiles =
    stage === "searching" ? (
      <div className="flex items-start gap-(--ml-space-8)">
        <StatTile
          testId="tile-notified"
          value={`~${formatNumber(req.notified, locale)}`}
          label={t("blood.match.notified")}
        />
        <StatTile
          testId="tile-accepted"
          value={
            <AnimatedNumber
              value={p.committed}
              enabled={hydrated}
              format={(n) => formatNumber(Math.round(n), locale)}
            />
          }
          label={t("blood.match.acceptedLabel")}
        />
        <StatTile
          testId="tile-confirmed"
          value={
            <>
              <AnimatedNumber
                value={p.confirmed}
                enabled={hydrated}
                format={(n) => formatNumber(Math.round(n), locale)}
              />
              {` / ${formatNumber(req.units, locale)}`}
            </>
          }
          label={t("blood.match.unitsConfirmed")}
        />
      </div>
    ) : stage === "accepted" ? (
      <div className="flex items-start gap-(--ml-space-8)">
        <StatTile
          testId="tile-notified"
          value={`~${formatNumber(req.notified, locale)}`}
          label={t("blood.match.notifiedShort")}
        />
        <StatTile
          testId="tile-accepted"
          value={
            <AnimatedNumber
              value={p.committed}
              enabled={hydrated}
              format={(n) => formatNumber(Math.round(n), locale)}
            />
          }
          label={t("blood.match.acceptedLabel")}
        />
        <StatTile
          testId="tile-confirmed"
          value={
            <>
              <AnimatedNumber
                value={p.confirmed}
                enabled={hydrated}
                format={(n) => formatNumber(Math.round(n), locale)}
              />
              {` / ${formatNumber(req.units, locale)}`}
            </>
          }
          label={t("blood.match.confirmedLabel")}
        />
      </div>
    ) : fulfilled ? (
      <div className="hidden items-start gap-(--ml-space-8) lg:flex">
        <StatTile value={formatNumber(acceptedCount, locale)} label={t("blood.match.acceptedLabel")} />
        <StatTile
          value={`${formatNumber(p.confirmed, locale)} / ${formatNumber(req.units, locale)}`}
          label={t("blood.match.confirmedLabel")}
        />
        <StatTile value={t("blood.match.closedTile")} label={t("blood.match.closedTileLabel")} />
      </div>
    ) : null;

  const body = (() => {
    switch (stage) {
      case "pending":
        return t("blood.match.pendingBody", {
          id: req.id,
          facility: placeName(inst.shortName, locale),
          time: timeLabel(req.createdAt, locale),
        });
      case "searching":
        return t("blood.match.searchingBody", {
          time: timeLabel(req.verifiedAt ?? req.createdAt, locale),
          group: groupLabel(req.group),
          km: req.radiusKm,
        });
      case "no_match":
        return req.notified === 0
          ? t("blood.match.noMatchBodyNone", { group: groupLabel(req.group), km: req.radiusKm })
          : t("blood.match.noMatchBody", { km: req.radiusKm, min: Math.round(NO_MATCH_AFTER_MS / 60_000) });
      case "accepted":
        return t("blood.match.acceptedBody");
      case "partial": {
        const n = req.units - p.confirmed;
        return p.confirmed > 1
          ? t("blood.match.partialBodyMany", {
              facility: placeName(inst.shortName, locale),
              done: p.confirmed,
              n,
            })
          : t("blood.match.partialBody", { facility: placeName(inst.shortName, locale), n });
      }
      default:
        return t(req.units === 2 ? "blood.match.fulfilledBodyTwo" : "blood.match.fulfilledBody", {
          time: timeLabel(lastDonation, locale),
        });
    }
  })();

  const expandBtn = (variant: "secondary" | "primary", className?: string) =>
    wider ? (
      <Button
        variant={variant}
        icon="route"
        loading={actions.busy === "expand"}
        onClick={() => actions.expand(wider)}
        className={className}
      >
        {t("blood.match.expand", { km: wider })}
      </Button>
    ) : null;

  const actionRow = (web: boolean) => {
    switch (stage) {
      case "pending":
        return (
          <div className="flex flex-wrap items-center gap-(--ml-space-8) lg:gap-(--ml-space-16)">
            <Button variant="secondary" className="flex-1 lg:flex-none" onClick={actions.askCancel}>
              {t("blood.match.cancel")}
            </Button>
            <Button
              variant="quiet"
              icon="edit"
              className="flex-1 lg:flex-none"
              onClick={() => router.push(editHref(req.id))}
            >
              {t("blood.match.edit")}
            </Button>
          </div>
        );
      case "searching":
      case "accepted":
        return (
          <div className="flex flex-wrap items-center gap-(--ml-space-8) lg:gap-(--ml-space-16)">
            {expandBtn("secondary", "flex-1 lg:flex-none")}
            <Button variant="quiet" className="flex-1 lg:flex-none" onClick={actions.askCancel}>
              {t("blood.match.cancel")}
            </Button>
          </div>
        );
      case "partial":
        return (
          <Button variant="quiet" className={web ? "self-start" : "self-center"} onClick={actions.askCancel}>
            {t("blood.match.cancel")}
          </Button>
        );
      case "no_match":
        return (
          <div className="flex flex-col gap-(--ml-space-8)">
            <div className="flex flex-wrap items-center gap-(--ml-space-8)">
              {expandBtn("primary", "flex-1")}
              <Button
                variant="secondary"
                className="flex-1"
                onClick={() => {
                  onKeepWaiting();
                  actions.setAnnounce(t("bloodMap.retried", { km: req.radiusKm }));
                }}
              >
                {t("bloodMap.tryAgain")}
              </Button>
            </div>
            <Button variant="quiet" className="self-start" onClick={actions.askCancel}>
              {t("blood.match.cancel")}
            </Button>
          </div>
        );
      default:
        return (
          <ButtonLink
            href={BLOOD_HOME}
            icon="back"
            fullWidth={!web}
            className={web ? "self-start" : undefined}
          >
            {t("blood.match.backToBlood")}
          </ButtonLink>
        );
    }
  };

  const banners = (
    <>
      {stage === "pending" && (
        <AlertBanner tone="info" title={t("blood.match.waitingTitle")}>
          {t("blood.match.waitingBody")}
        </AlertBanner>
      )}
      {fulfilled && (
        <AlertBanner
          tone="success"
          title={t("blood.match.closedBy", { facility: placeName(inst.shortName, locale) })}
        >
          {t("blood.match.closedByBody")}
        </AlertBanner>
      )}
    </>
  );

  const cards =
    responses.length > 0 && (stage === "accepted" || stage === "partial" || fulfilled) ? (
      <div className="flex flex-col gap-(--ml-space-8)">
        <h2 className="t-m-label-strong m-0 hidden text-(--ml-text-primary) lg:block">
          {t("blood.match.responses")}
        </h2>
        {cardRows.map(({ key, item, props }) => (
          <div key={key} {...props}>
            {donorCard(item, state, req, fulfilled, t, locale)}
          </div>
        ))}
      </div>
    ) : null;

  const units =
    stage !== "pending" && stage !== "no_match" ? (
      <div className="flex flex-col gap-(--ml-space-4)">
        <UnitsBar done={p.confirmed} committed={fulfilled ? 0 : p.committed} total={req.units} />
        {!fulfilled && (
          <p data-testid="units-split" className="t-m-caption m-0 text-(--ml-text-secondary)">
            {t("bloodMap.unitsSplit", {
              a: formatNumber(p.committed, locale),
              c: formatNumber(p.confirmed, locale),
              total: formatNumber(req.units, locale),
            })}
          </p>
        )}
      </div>
    ) : null;

  // Web timeline (23:749 / 23:981 / 23:1227 / 23:1444).
  const verifiedAt = req.verifiedAt;
  const acceptedTimes = responses.map((r) => timeLabel(r.respondedAt, locale)).join(" · ");
  const tl: Array<{ status: TimelineStatus; title: string; time?: string }> = [
    { status: "done", title: t("blood.tl.submitted"), time: timeLabel(req.createdAt, locale) },
  ];
  const unitsOf = t("blood.tl.unitsOf", { done: p.confirmed, total: req.units });
  if (stage === "pending") {
    tl.push(
      {
        status: "current",
        title: t("blood.tl.pendingBy", { facility: placeName(inst.shortName, locale) }),
        time: t("blood.tl.waiting"),
      },
      { status: "upcoming", title: t("blood.tl.broadcast"), time: t("blood.tl.afterVerification") },
      { status: "upcoming", title: t("blood.tl.volunteerAccepts"), time: "—" },
      { status: "upcoming", title: t("blood.tl.donationConfirmed"), time: unitsOf },
    );
  } else {
    const vt = verifiedAt ? timeLabel(verifiedAt, locale) : undefined;
    tl.push({
      status: "done",
      title: t("blood.tl.verifiedBy", { facility: placeName(inst.shortName, locale) }),
      time: vt,
    });
    if (stage === "searching" || stage === "no_match") {
      tl.push(
        {
          status: "current",
          title: t("blood.tl.searching", { km: req.radiusKm }),
          time: vt && t("blood.tl.since", { time: vt }),
        },
        { status: "upcoming", title: t("blood.tl.volunteerAccepts"), time: "—" },
        { status: "upcoming", title: t("blood.tl.screening"), time: "—" },
        { status: "upcoming", title: t("blood.tl.donationConfirmed"), time: unitsOf },
      );
    } else if (stage === "accepted") {
      tl.push(
        { status: "done", title: t("blood.tl.searching", { km: req.radiusKm }), time: vt },
        {
          status: p.scheduled > 0 ? "done" : "current",
          title: p.committed > 1 ? t("blood.tl.acceptedMany", { n: p.committed }) : t("blood.tl.acceptedOne"),
          time: acceptedTimes,
        },
        { status: p.scheduled > 0 ? "current" : "upcoming", title: t("blood.tl.screening"), time: "—" },
        { status: "upcoming", title: t("blood.tl.donationConfirmed"), time: unitsOf },
      );
    } else if (stage === "partial") {
      tl.push(
        { status: "done", title: t("blood.tl.acceptedMany", { n: acceptedCount }), time: acceptedTimes },
        { status: "current", title: t("blood.tl.donationConfirmed"), time: unitsOf },
      );
    } else {
      const donated = responses.filter((r) => r.donatedAt).map((r) => timeLabel(r.donatedAt!, locale));
      tl.push(
        { status: "done", title: t("blood.tl.acceptedMany", { n: acceptedCount }), time: acceptedTimes },
        { status: "done", title: t("blood.tl.screened"), time: donated.join(" · ") },
        {
          status: "done",
          title: t("blood.tl.closedConfirmed", { done: p.confirmed, total: req.units }),
          time: timeLabel(lastDonation, locale),
        },
      );
    }
  }

  const badge: { tone: BadgeTone; text: string; icon?: "info" | "check" | "alert" } =
    stage === "pending"
      ? { tone: "info", text: t("blood.status.pending_verification"), icon: "info" }
      : fulfilled
        ? { tone: "success", text: t("blood.status.fulfilled"), icon: "check" }
        : req.urgency === "urgent"
          ? { tone: "critical", text: t("blood.urgencyShort.urgent"), icon: "alert" }
          : { tone: "neutral", text: t(`blood.urgencyShort.${req.urgency}` as MessageKey) };

  const facilityGeo = inst.geo;
  const zoneLabel = useCallback(
    (n: number) => t(n === 1 ? "blood.match.zoneOne" : "blood.match.zone", { n }),
    [t],
  );
  const mapProps = {
    facility: facilityGeo,
    facilityName: placeName(inst.shortName, locale),
    facilityLabel: t("bloodMap.facilityPin", { name: placeName(inst.name, locale) }),
    radiusKm: req.radiusKm,
    ringLabel: t("bloodMap.radiusOption", { km: formatNumber(req.radiusKm, locale) }),
    showRing: !fulfilled,
    pulse: scanning,
    meet: fulfilled || stage === "partial",
    meetLabel: t("bloodMap.meetHere"),
    zones: broadcast && !fulfilled ? clusters : null,
    zoneLabel,
    label: t("bloodMap.region", { facility: placeName(inst.shortName, locale) }),
  };
  const statusLine = scanning
    ? t("bloodMap.scanning", {
        km: formatNumber(req.radiusKm, locale),
        n: formatNumber(req.notified, locale),
      })
    : fulfilled
      ? t("bloodMap.matched", { facility: placeName(inst.shortName, locale) })
      : null;
  const statusChip = statusLine ? (
    <p
      data-testid="match-map-status"
      className="shadow-ml-1 t-m-caption-strong pointer-events-none m-0 flex items-center gap-(--ml-space-8) rounded-(--ml-radius-full) bg-(--ml-bg-base) px-(--ml-space-12) py-(--ml-space-4) text-(--ml-text-primary)"
    >
      <Icon
        name={fulfilled ? "check" : "search"}
        size={16}
        className={fulfilled ? "text-(--ml-status-success-fg)" : "text-(--ml-icon-brand)"}
      />
      {statusLine}
    </p>
  ) : null;
  const panel = (
    <MatchMapPanel
      req={req}
      inst={inst}
      state={state}
      zones={clusters}
      broadcast={broadcast}
      busy={actions.busy === "expand"}
      onRadius={actions.expand}
    />
  );
  const demo = <DemoControls req={req} inst={inst} state={state} onAnnounce={actions.setAnnounce} />;
  const directions =
    fulfilled || stage === "partial" ? (
      <section className="flex flex-col gap-(--ml-space-4)" data-testid="match-next-steps">
        <h3 className="t-m-label-strong m-0 text-(--ml-text-primary)">{t("bloodMap.nextTitle")}</h3>
        <a
          href={`https://www.openstreetmap.org/?mlat=${facilityGeo.lat}&mlon=${facilityGeo.lng}#map=16/${facilityGeo.lat}/${facilityGeo.lng}`}
          target="_blank"
          rel="noopener noreferrer"
          className="t-m-label-strong flex min-h-[44px] items-center gap-(--ml-space-8) text-(--ml-text-brand) no-underline hover:underline"
        >
          <Icon name="route" size={16} />
          <span className="flex min-w-0 flex-col">
            <span>{t("bloodMap.directions", { facility: placeName(inst.shortName, locale) })}</span>
            <span className="t-m-caption text-(--ml-text-secondary)">{t("bloodMap.directionsNote")}</span>
          </span>
          <Icon name="export" size={16} className="ml-auto text-(--ml-icon-secondary)" />
        </a>
      </section>
    ) : null;

  const titleCls = cx("m-0", fulfilled ? "text-(--ml-status-success-fg)" : "text-(--ml-text-primary)");

  return (
    <div data-testid="screen-patient-blood-match" data-stage={stage} className="flex w-full flex-1 flex-col">
      {/* ---------------------------------------------------- mobile / tablet (22:745 … 22:1283) */}
      <div className="flex flex-col lg:hidden">
        <div className="relative">
          <MatchMap
            {...mapProps}
            live={!web}
            className="h-[520px]"
            padding={{ top: 72, bottom: 98, left: 8, right: 56 }}
          >
            {statusChip && (
              <div className="pointer-events-none absolute inset-x-0 bottom-[132px] z-[1150] flex justify-center px-(--ml-space-12)">
                {statusChip}
              </div>
            )}
            <div className="absolute inset-x-(--ml-space-12) top-(--ml-safe-area-top) z-[1150] flex items-center gap-(--ml-space-8)">
              <IconButton
                icon="back"
                label={t("shell.back")}
                variant="outline"
                onClick={() => router.push(BLOOD_HOME)}
                className="shadow-ml-2 bg-(--ml-bg-base)"
              />
              <div className="shadow-ml-2 flex min-w-0 flex-1 items-center gap-(--ml-space-12) rounded-(--ml-radius-md) bg-(--ml-bg-base) px-(--ml-space-12) py-(--ml-space-8)">
                <GroupTile group={req.group} size={32} />
                <div className="min-w-0">
                  <h1 className="t-m-label-strong m-0 truncate text-(--ml-text-primary)">
                    {t("blood.match.cardTitle", { id: req.id, what })}
                  </h1>
                  <p className="t-m-caption m-0 truncate text-(--ml-text-secondary)">
                    {placeName(inst.name, locale)}
                  </p>
                </div>
              </div>
            </div>
          </MatchMap>
        </div>
        <section
          aria-labelledby="match-stage-title"
          className="shadow-ml-3 relative z-10 -mt-[90px] flex flex-col gap-(--ml-space-16) rounded-t-[20px] bg-(--ml-bg-base) px-(--ml-space-20) pt-(--ml-space-8) pb-[calc(var(--ml-space-24)+var(--ml-safe-area-bottom))] sm:px-(--ml-space-24)"
        >
          <span aria-hidden className="mx-auto h-[4px] w-[40px] rounded-[2px] bg-(--ml-border-strong)" />
          <Stepper stage={stage} scheduled={p.scheduled} />
          <div className="flex flex-col gap-(--ml-space-4)">
            <h2 id="match-stage-title" data-testid="match-stage-title" className={cx("t-m-h2", titleCls)}>
              {title}
            </h2>
            <p className="t-m-caption m-0 text-(--ml-text-secondary)">{body}</p>
          </div>
          {banners}
          {tiles}
          {stage === "pending" && (
            <section className="flex flex-col gap-(--ml-space-4) rounded-(--ml-radius-md) border border-(--ml-border-default) p-(--ml-space-12)">
              <h3 className="t-m-label-strong m-0 text-(--ml-text-primary)">
                {t("blood.match.summaryTitle")}
              </h3>
              <p className="t-m-caption m-0 text-(--ml-text-secondary)">
                {t("blood.match.summaryLine", {
                  group: groupLabel(req.group),
                  what,
                  when: whenLabel(req.neededBy, now, locale),
                  km: req.radiusKm,
                })}
              </p>
            </section>
          )}
          {stage === "no_match" && (
            // eslint-disable-next-line @next/next/no-img-element -- static exported Figma illustration
            <img
              src="/illustrations/no-donor-match.svg"
              alt=""
              width={240}
              height={120}
              className="mx-auto"
            />
          )}
          {cards}
          {units}
          {directions}
          {!fulfilled && panel}
          {stage === "searching" && (
            <p className="t-m-caption m-0 flex items-start gap-(--ml-space-8) text-(--ml-text-secondary)">
              <Icon name="clock" size={16} className="mt-[1px] text-(--ml-icon-secondary)" />
              {t("blood.match.voluntary")}
            </p>
          )}
          {stage === "pending" && demoVerify}
          {actionRow(false)}
          {(stage === "no_match" || fulfilled || stage === "partial") && contactLink()}
          {demo}
        </section>
      </div>

      {/* ---------------------------------------------------- web (23:749 / 23:981 / 23:1227 / 23:1444) */}
      <div className="hidden lg:fixed lg:inset-x-0 lg:top-[72px] lg:bottom-0 lg:flex">
        <aside className="flex w-[480px] shrink-0 flex-col gap-(--ml-space-20) overflow-y-auto border-r border-(--ml-border-default) bg-(--ml-bg-base) px-(--ml-space-32) pt-(--ml-space-24) pb-[96px]">
          <Breadcrumbs
            items={[
              { label: t("blood.match.crumbBlood"), href: BLOOD_HOME },
              { label: t("blood.match.crumbMine"), href: BLOOD_HOME },
              { label: req.id },
            ]}
          />
          <div className="flex items-center gap-[14px]">
            <GroupTile group={req.group} size={56} />
            <div className="min-w-0 flex-1">
              <h1 className="t-d-h2 m-0 text-(--ml-text-primary)">{what}</h1>
              <p className="t-m-caption m-0 text-(--ml-text-secondary)">
                {t("blood.match.subtitle", {
                  facility: placeName(inst.name, locale),
                  time: timeLabel(req.neededBy, locale),
                  km: req.radiusKm,
                })}
              </p>
            </div>
            <Badge tone={badge.tone} icon={badge.icon} showIcon={Boolean(badge.icon)} className="shrink-0">
              {badge.text}
            </Badge>
          </div>
          <Timeline steps={tl} label={t("blood.tl.label")} />
          {tiles}
          {stage === "pending" ? <UnitsBar done={p.confirmed} total={req.units} /> : units}
          {cards}
          {directions}
          {!fulfilled && panel}
          {stage === "pending" && demoVerify}
          {actionRow(true)}
          {contactLink("-my-(--ml-space-12)")}
          {!fulfilled && <EmergencyNote />}
          {demo}
        </aside>
        <div className="flex min-w-0 flex-1 flex-col">
          <MatchMap
            {...mapProps}
            live={web}
            dimmed={fulfilled}
            className="min-h-0 flex-1"
            padding={{ top: 24, left: 312, right: 64, bottom: 24 }}
          >
            {statusChip && (
              <div className="pointer-events-none absolute inset-x-0 top-(--ml-space-16) z-[1150] flex justify-center pl-[312px]">
                {statusChip}
              </div>
            )}
            <div className="shadow-ml-2 absolute top-(--ml-space-16) left-(--ml-space-16) z-[1150] flex w-[280px] flex-col gap-(--ml-space-4) rounded-(--ml-radius-md) bg-(--ml-bg-base) p-(--ml-space-16)">
              <p className="t-m-label-strong m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-primary)">
                <Icon name="lock" size={16} className="text-(--ml-icon-brand)" />
                {t("blood.match.privacyTitle")}
              </p>
              <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("blood.match.privacyBody")}</p>
            </div>
          </MatchMap>
        </div>
      </div>
      {actions.dialogs}
    </div>
  );
}
