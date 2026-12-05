"use client";

import Link from "next/link";
import { useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "@/components/icons/Icon";
import { PatientPage, PatientPageHeader } from "@/components/shell/Page";
import { Badge } from "@/components/ui/Badge";
import { BloodRequestCard } from "@/components/ui/BloodCards";
import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/Dialog";
import { Sheet } from "@/components/ui/Sheet";
import { SkeletonCard } from "@/components/ui/Skeleton";
import { TabPanel, Tabs } from "@/components/ui/Tabs";
import { Toggle } from "@/components/ui/Toggle";
import { donorDashboard, donorDistanceKm, progress } from "@/domain/blood/blood";
import type { BloodRequest, Donor, DonorResponse, Institution } from "@/domain/types";
import { useLocale, useT, type MessageKey } from "@/i18n";
import { aerialDistanceLabel, areaShortLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useDispatch, useHydrated } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import { appointmentLabel, neededByLabel, pluralKey, shortDate } from "./format";
import { useFlash } from "./useFlash";

const RECOGNITION_HREF = "/patient/profile/?section=recognition";

type WebTab = "requests" | "history";

/**
 * U09 donor mode. Mobile 28:6212 (incoming) / 28:6352 (accepted + appointment) / 35:1605
 * (withdraw sheet); web 28:6558 / 28:6716. Only facility-verified requests matching my
 * declared group within the radius are shown (`donorDashboard` → `requestsForDonor`).
 */
export function DonorScreen() {
  const t = useT();
  const locale = useLocale();
  const hydrated = useHydrated();
  const state = useDemoState();
  const dispatch = useDispatch();
  const api = useApi();
  const now = useNow(30_000);
  const flash = useFlash();

  const donorId = state.profile.donorId;
  const me = state.donors.find((d) => d.id === donorId);
  const view = useMemo(() => donorDashboard(state, donorId), [state, donorId]);
  const commitment = view.commitment;
  const incoming = view.incoming;

  const [busy, setBusy] = useState<{ id: string; kind: "accept" | "decline" } | null>(null);
  const [withdrawOpen, setWithdrawOpen] = useState(false);
  const [withdrawing, setWithdrawing] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [statusOpen, setStatusOpen] = useState(false);
  const [tab, setTab] = useState<WebTab>("requests");

  const institution = (id: string) => state.institutions.find((i) => i.id === id);

  const respond = async (r: BloodRequest, answer: "accept" | "decline") => {
    setBusy({ id: r.id, kind: answer });
    const res = await api.respondToRequest(r.id, donorId, answer);
    setBusy(null);
    if (!res.ok) flash.show(res.error.message, "critical");
    else flash.show(t(answer === "accept" ? "donor.acceptedToast" : "donor.declinedToast"));
  };

  const withdraw = async () => {
    if (!commitment) return;
    setWithdrawing(true);
    const res = await api.withdrawCommitment(commitment.request.id, donorId);
    setWithdrawing(false);
    setWithdrawOpen(false);
    if (!res.ok) flash.show(res.error.message, "critical");
    else flash.show(t("donor.withdrawnToast"));
  };

  const setAvailable = (available: boolean) => {
    // Confirmation is the inline AvailabilityStatus live region next to the switch (no toast,
    // so screen readers hear it once).
    dispatch({ type: "donor/set", donorId, patch: { available } });
  };

  const setOptedIn = (optedIn: boolean) => {
    if (!optedIn && commitment)
      dispatch({ type: "blood/withdraw", requestId: commitment.request.id, donorId });
    dispatch({ type: "donor/set", donorId, patch: optedIn ? { optedIn, available: true } : { optedIn } });
    dispatch({ type: "profile/update", patch: { privacy: { volunteer: optedIn } } });
    setLeaveOpen(false);
    flash.show(t(optedIn ? "donor.joined" : "donor.left"), "info");
  };

  const title = (
    <>
      <span className="lg:hidden">{t("donor.title")}</span>
      <span className="hidden lg:inline">{t("donor.webTitle")}</span>
    </>
  );

  const history = me?.history ?? [];
  const area = areaShortLabel(state.profile.area, locale);

  const requestCard = (r: BloodRequest, accepted: boolean) => {
    const inst = institution(r.institutionId);
    return (
      <BloodRequestCard
        key={r.id}
        state={accepted ? "accepted" : "incoming"}
        group={r.group}
        groupLabel={r.group}
        title={t("donor.requestTitle", {
          component: t(`donor.component.${r.component}` as MessageKey),
          units: t(`donor.units.${pluralKey(r.units)}` as MessageKey, { n: r.units }),
        })}
        facility={t("donor.facilityDistance", {
          facility: inst?.name ?? "",
          km: Math.round(me ? donorDistanceKm(state, me, r.institutionId) : 0),
        })}
        deadline={neededByLabel(r.neededBy, now, locale)}
        verifiedLabel={t("donor.verified")}
        urgent={r.urgency === "urgent"}
        urgentLabel={t("donor.urgent")}
        acceptedNote={t("donor.accepted")}
        acceptLabel={t("donor.accept")}
        declineLabel={t("donor.decline")}
        accepting={busy?.id === r.id && busy.kind === "accept"}
        declining={busy?.id === r.id && busy.kind === "decline"}
        onAccept={() => respond(r, "accept")}
        onDecline={() => respond(r, "decline")}
        detailsLabel={t("donor.details")}
        detailsAriaLabel={t("donor.detailsFor", { id: r.id })}
        details={
          <dl className="t-m-caption m-0 grid grid-cols-[auto_1fr] gap-x-(--ml-space-12) gap-y-(--ml-space-4) rounded-(--ml-radius-md) bg-(--ml-bg-subtle) px-(--ml-space-12) py-[10px] text-(--ml-text-secondary)">
            <dt>{t("donor.detailRequest")}</dt>
            <dd className="t-m-caption-strong m-0 text-(--ml-text-primary)">{r.id}</dd>
            <dt>{t("donor.detailFacility")}</dt>
            <dd className="m-0 text-(--ml-text-primary)">
              {[inst?.name, inst?.area].filter(Boolean).join(" · ")}
            </dd>
            <dt>{t("donor.detailDistance")}</dt>
            <dd className="m-0 text-(--ml-text-primary)">
              {aerialDistanceLabel(me ? donorDistanceKm(state, me, r.institutionId) : 0, locale)}
            </dd>
            <dd className="col-span-2 m-0 pt-(--ml-space-4)">{t("donor.detailPrivacy")}</dd>
          </dl>
        }
        className={cx("w-full", accepted ? "lg:p-[15px]" : "")}
      />
    );
  };

  if (!hydrated || !me) {
    return (
      <PatientPage className="lg:max-w-[1248px]">
        <div data-testid="screen-patient-donor" className="pb-(--ml-space-32)">
          <PatientPageHeader title={title} backHref="/patient/" />
          <div className="flex flex-col gap-(--ml-space-16)">
            <SkeletonCard className="h-[200px] w-full" />
            <SkeletonCard className="h-[220px] w-full" />
          </div>
        </div>
      </PatientPage>
    );
  }

  const appointment = commitment && (
    <AppointmentCard
      response={commitment.response}
      institution={institution(commitment.request.institutionId)}
      now={now}
      onWithdraw={() => setWithdrawOpen(true)}
      onDirections={() => flash.show(t("donor.directionsToast"), "info")}
    />
  );

  return (
    <PatientPage className="lg:max-w-[1248px]">
      <div
        data-testid="screen-patient-donor"
        data-state={!me.optedIn ? "opted-out" : commitment ? "accepted" : "incoming"}
        className="flex flex-col pb-(--ml-space-32) lg:grid lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-x-(--ml-space-32) lg:pt-(--ml-space-32) lg:pb-(--ml-space-48)"
      >
        <div className="flex min-w-0 flex-col">
          <PatientPageHeader
            title={title}
            backHref="/patient/"
            className="pb-(--ml-space-12)! lg:min-h-0! lg:pt-0! lg:pb-(--ml-space-4)! lg:[&>button]:hidden"
          />
          <p className="t-d-body m-0 hidden text-(--ml-text-secondary) lg:block">{t("donor.webIntro")}</p>

          {/* ---------------------------------------------------------- mobile / tablet (< 1024) */}
          <div className="flex flex-col gap-(--ml-space-16) lg:hidden">
            <DonorCardMobile
              donor={me}
              area={area}
              onAvailable={setAvailable}
              onJoin={() => setOptedIn(true)}
            />
            {me.optedIn && commitment && (
              <>
                {appointment}
                <section aria-labelledby="donor-commitment-m" className="flex flex-col gap-[10px]">
                  <h2 id="donor-commitment-m" className="t-m-h3 m-0 text-(--ml-text-primary)">
                    {t("donor.commitmentTitle")}
                  </h2>
                  {requestCard(commitment.request, true)}
                  <Note icon="info">{t("donor.commitmentNote")}</Note>
                  <Button
                    variant="secondary"
                    icon="arrow-right"
                    fullWidth
                    onClick={() => setStatusOpen(true)}
                  >
                    {t("donor.viewStatus")}
                  </Button>
                </section>
              </>
            )}
            {me.optedIn && !commitment && (
              <section aria-labelledby="donor-requests-m" className="flex flex-col gap-[10px]">
                <div className="flex items-center justify-between gap-(--ml-space-8)">
                  <h2 id="donor-requests-m" className="t-m-h3 m-0 text-(--ml-text-primary)">
                    {t("donor.requestsTitle")}
                  </h2>
                  {incoming.length > 0 && (
                    <Badge tone="neutral" showIcon={false}>
                      {t("donor.newCount", { n: incoming.length })}
                    </Badge>
                  )}
                </div>
                <div aria-live="polite" className="flex flex-col gap-[10px]">
                  {incoming.length > 0 ? (
                    incoming.map((r) => requestCard(r, false))
                  ) : (
                    <NoRequests donor={me} />
                  )}
                </div>
                <Note icon="lock">{t("donor.privacyNote")}</Note>
              </section>
            )}
            <HistoryMobile donor={me} />
          </div>

          {/* ---------------------------------------------------------- web (≥ 1024) */}
          <div className="hidden flex-col gap-(--ml-space-16) lg:flex">
            <Tabs
              aria-label={t("donor.tabsLabel")}
              idBase="donor-tabs"
              className="mt-(--ml-space-16) border-b border-(--ml-border-default)"
              value={tab}
              onChange={setTab}
              items={[
                {
                  value: "requests",
                  label: t(commitment ? "donor.tabCommitment" : "donor.tabRequests"),
                  count: commitment ? 1 : incoming.length,
                },
                { value: "history", label: t("donor.tabHistory"), count: history.length },
              ]}
            />
            <TabPanel idBase="donor-tabs" value="requests" hidden={tab !== "requests"}>
              <div className="flex flex-col gap-(--ml-space-16)">
                {!me.optedIn ? (
                  <OptedOut onJoin={() => setOptedIn(true)} />
                ) : commitment ? (
                  <>
                    <div className="grid grid-cols-[minmax(0,384fr)_minmax(0,388fr)] items-start gap-(--ml-space-16)">
                      {requestCard(commitment.request, true)}
                      <Checklist
                        title={t("donor.nextTitle")}
                        items={[t("donor.next1"), t("donor.next2"), t("donor.next3")]}
                      />
                    </div>
                    <div className="flex flex-wrap items-center gap-(--ml-space-12)">
                      <Button variant="secondary" icon="arrow-right" onClick={() => setStatusOpen(true)}>
                        {t("donor.viewStatus")}
                      </Button>
                      <Button variant="quiet" icon="close" onClick={() => setWithdrawOpen(true)}>
                        {t("donor.withdrawCommitment")}
                      </Button>
                    </div>
                  </>
                ) : (
                  <div className="grid grid-cols-[minmax(0,384fr)_minmax(0,388fr)] items-start gap-(--ml-space-16)">
                    <div aria-live="polite" className="flex flex-col gap-(--ml-space-16)">
                      {incoming.length > 0 ? (
                        incoming.map((r) => requestCard(r, false))
                      ) : (
                        <NoRequests donor={me} />
                      )}
                    </div>
                    <Checklist
                      title={t("donor.beforeTitle")}
                      items={[t("donor.before1"), t("donor.before2"), t("donor.before3")]}
                    />
                  </div>
                )}
                <HistoryWeb donor={me} />
              </div>
            </TabPanel>
            <TabPanel idBase="donor-tabs" value="history" hidden={tab !== "history"}>
              <HistoryWeb donor={me} />
            </TabPanel>
          </div>
        </div>

        <aside className="hidden flex-col gap-(--ml-space-16) lg:flex" aria-label={t("donor.webCardTitle")}>
          <DonorCardWeb
            donor={me}
            area={area}
            onAvailable={setAvailable}
            onLeave={() => setLeaveOpen(true)}
            onJoin={() => setOptedIn(true)}
          />
          {me.optedIn && commitment ? (
            <AppointmentCard
              web
              response={commitment.response}
              institution={institution(commitment.request.institutionId)}
              now={now}
              onWithdraw={() => setWithdrawOpen(true)}
              onDirections={() => flash.show(t("donor.directionsToast"), "info")}
            />
          ) : (
            <section className="flex flex-col gap-(--ml-space-8) rounded-(--ml-radius-lg) bg-(--ml-bg-warm) p-(--ml-space-20)">
              <h2 className="t-m-label-strong m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-primary)">
                <Icon name="lock" size={18} className="text-(--ml-icon-brand)" />
                {t("donor.privacyTitle")}
              </h2>
              <p className="t-m-caption m-0 text-(--ml-text-secondary)">
                {t("donor.privacyBody", { id: me.id })}
              </p>
            </section>
          )}
        </aside>
      </div>

      {commitment && (
        <WithdrawConfirm
          open={withdrawOpen}
          requestId={commitment.request.id}
          loading={withdrawing}
          onClose={() => setWithdrawOpen(false)}
          onConfirm={withdraw}
        />
      )}
      {commitment && (
        <StatusSheet
          open={statusOpen}
          onClose={() => setStatusOpen(false)}
          request={commitment.request}
          institution={institution(commitment.request.institutionId)}
        />
      )}
      <ConfirmDialog
        open={leaveOpen}
        onClose={() => setLeaveOpen(false)}
        title={t("donor.leaveTitle")}
        tone={null}
        confirmLabel={t("donor.leaveConfirm")}
        cancelLabel={t("donor.leaveCancel")}
        confirmIcon="logout"
        confirmVariant="danger"
        onConfirm={() => setOptedIn(false)}
      >
        {t("donor.leaveBody")}
      </ConfirmDialog>
      {flash.region}
    </PatientPage>
  );
}

// ---------------------------------------------------------------- pieces

function GroupTile({ group, size }: { group: string; size: 44 | 48 }) {
  return (
    <span
      aria-hidden
      className={cx(
        "flex shrink-0 items-center justify-center rounded-(--ml-radius-md) bg-(--ml-bg-inverse) text-(--ml-text-on-brand)",
        size === 44 ? "t-m-h3 size-[44px]" : "t-d-h3 size-[48px]",
      )}
    >
      {group}
    </span>
  );
}

function Note({ icon, children }: { icon: "info" | "lock"; children: ReactNode }) {
  return (
    <p className="t-m-caption m-0 flex items-start gap-(--ml-space-8) text-(--ml-text-secondary)">
      <Icon name={icon} size={16} className="mt-[1px] shrink-0 text-(--ml-icon-secondary)" />
      <span>{children}</span>
    </p>
  );
}

function InfoBox({ children }: { children: ReactNode }) {
  return (
    <p className="t-m-caption m-0 flex items-start gap-(--ml-space-8) rounded-(--ml-radius-md) bg-(--ml-bg-subtle) px-(--ml-space-12) py-[10px] text-(--ml-text-secondary)">
      <Icon name="info" size={16} className="mt-[1px] shrink-0 text-(--ml-icon-secondary)" />
      <span>{children}</span>
    </p>
  );
}

function DonorCardMobile({
  donor,
  area,
  onAvailable,
  onJoin,
}: {
  donor: Donor;
  area: string;
  onAvailable: (v: boolean) => void;
  onJoin: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  if (!donor.optedIn) return <OptedOut onJoin={onJoin} />;
  return (
    <section className="flex flex-col gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16)">
      <div className="flex items-center gap-(--ml-space-12)">
        <GroupTile group={donor.group} size={44} />
        <div className="flex min-w-0 flex-1 flex-col gap-(--ml-space-2)">
          <h2 className="t-m-label-strong m-0 text-(--ml-text-primary)">
            {t("donor.cardTitle", { group: donor.group })}
          </h2>
          <p className="t-m-caption m-0 text-(--ml-text-secondary)">
            {donor.lastDonation
              ? t("donor.cardMeta", { area, date: shortDate(donor.lastDonation, locale) })
              : t("donor.cardMetaNoDonation", { area })}
          </p>
        </div>
      </div>
      <Toggle checked={donor.available} onChange={onAvailable} label={t("donor.available")} />
      <AvailabilityStatus available={donor.available} />
      <InfoBox>{t("donor.eligibility")}</InfoBox>
    </section>
  );
}

function DonorCardWeb({
  donor,
  area,
  onAvailable,
  onLeave,
  onJoin,
}: {
  donor: Donor;
  area: string;
  onAvailable: (v: boolean) => void;
  onLeave: () => void;
  onJoin: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  return (
    <section className="flex flex-col gap-[14px] rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-20)">
      <div className="flex items-center gap-(--ml-space-12)">
        <GroupTile group={donor.group} size={48} />
        <div className="flex min-w-0 flex-1 flex-col">
          <h2 className="t-d-h3 m-0 text-(--ml-text-primary)">{t("donor.webCardTitle")}</h2>
          <p className="t-m-caption m-0 text-(--ml-text-secondary)">
            {t("donor.webCardMeta", { group: donor.group, area })}
          </p>
        </div>
      </div>
      {donor.optedIn ? (
        <>
          <Toggle
            checked={donor.available}
            onChange={onAvailable}
            label={t("donor.available")}
            className="[&_label]:t-d-body w-fit gap-(--ml-space-12)"
          />
          <AvailabilityStatus available={donor.available} />
          <div className="flex flex-col gap-[6px]">
            <span className="t-m-caption text-(--ml-text-secondary)">{t("donor.lastDonation")}</span>
            <span className="t-m-label-strong text-(--ml-text-primary)">
              {donor.lastDonation
                ? t("donor.lastDonationValue", { date: shortDate(donor.lastDonation, locale) })
                : t("donor.lastDonationNone")}
            </span>
          </div>
          <InfoBox>{t("donor.webEligibility")}</InfoBox>
          <Button variant="quiet" size="compact" className="self-start" onClick={onLeave}>
            {t("donor.leave")}
          </Button>
        </>
      ) : (
        <Button icon="donor" onClick={onJoin}>
          {t("donor.join")}
        </Button>
      )}
    </section>
  );
}

function OptedOut({ onJoin }: { onJoin: () => void }) {
  const t = useT();
  return (
    <section
      data-testid="donor-opted-out"
      className="flex flex-col items-start gap-(--ml-space-12) rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16) lg:p-(--ml-space-20)"
    >
      <h2 className="t-m-h3 m-0 text-(--ml-text-primary)">{t("donor.optedOutTitle")}</h2>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("donor.optedOutBody")}</p>
      <Button icon="donor" onClick={onJoin}>
        {t("donor.join")}
      </Button>
    </section>
  );
}

function NoRequests({ donor }: { donor: Donor }) {
  const t = useT();
  const paused = !donor.available;
  return (
    <div className="flex flex-col gap-(--ml-space-4) rounded-(--ml-radius-lg) border border-dashed border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-16)">
      <p className="t-m-body-strong m-0 text-(--ml-text-primary)">
        {t(paused ? "donor.pausedTitle" : "donor.noRequests")}
      </p>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">
        {paused ? t("donor.pausedBody") : t("donor.noRequestsBody", { group: donor.group })}
      </p>
    </div>
  );
}

function Checklist({ title, items }: { title: string; items: string[] }) {
  return (
    <section className="flex flex-col gap-(--ml-space-12) rounded-(--ml-radius-lg) bg-(--ml-bg-subtle) p-(--ml-space-20)">
      <h2 className="t-m-label-strong m-0 text-(--ml-text-primary)">{title}</h2>
      <ul className="m-0 flex list-none flex-col gap-(--ml-space-12) p-0">
        {items.map((item) => (
          <li
            key={item}
            className="t-m-caption flex items-start gap-(--ml-space-8) text-(--ml-text-secondary)"
          >
            <Icon name="check" size={16} className="mt-[1px] shrink-0 text-(--ml-icon-brand)" />
            <span>{item}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

function AppointmentCard({
  response,
  institution,
  now,
  web,
  onWithdraw,
  onDirections,
}: {
  response: DonorResponse;
  institution: Institution | undefined;
  now: number;
  web?: boolean;
  onWithdraw: () => void;
  onDirections: () => void;
}) {
  const t = useT();
  const locale = useLocale();
  const facility = institution?.shortName ?? "";
  const place = t("donor.appointmentPlace", { facility });
  const scheduled = response.status === "scheduled" && response.appointmentAt;
  const when = scheduled ? appointmentLabel(response.appointmentAt!, now, locale) : null;
  return (
    <section
      data-testid="donor-appointment"
      aria-labelledby={web ? "donor-appt-w" : "donor-appt-m"}
      className="flex flex-col gap-[10px] rounded-(--ml-radius-lg) border border-(--ml-border-brand) bg-(--ml-bg-brand-faint) p-(--ml-space-16) lg:p-(--ml-space-20)"
    >
      <h2
        id={web ? "donor-appt-w" : "donor-appt-m"}
        className="t-m-label-strong m-0 flex items-center gap-(--ml-space-8) text-(--ml-text-brand-strong)"
      >
        <Icon name="calendar" size={20} className="text-(--ml-icon-brand)" />
        {t("donor.appointmentTitle")}
      </h2>
      <p
        aria-live="polite"
        className={cx("m-0 text-(--ml-text-primary)", web ? "t-d-h3" : "t-m-body-strong")}
      >
        {when ? (web ? when : t("donor.appointmentWhen", { when, place })) : t("donor.appointmentPending")}
      </p>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">
        {when
          ? web
            ? t("donor.appointmentWebMeta", { place })
            : t("donor.appointmentBody")
          : t("donor.appointmentPendingBody", { facility: institution?.name ?? "" })}
      </p>
      <div className="flex flex-wrap items-center gap-(--ml-space-8)">
        <Button
          variant="secondary"
          size="compact"
          icon="route"
          className={web ? undefined : "flex-1"}
          onClick={onDirections}
        >
          {t("donor.directions")}
        </Button>
        {!web && (
          <Button variant="quiet" size="compact" icon="close" className="flex-1" onClick={onWithdraw}>
            {t("donor.withdraw")}
          </Button>
        )}
      </div>
    </section>
  );
}

function HistoryRows({ donor, web }: { donor: Donor; web?: boolean }) {
  const t = useT();
  const locale = useLocale();
  if (donor.history.length === 0)
    return (
      <p className="t-m-caption m-0 py-(--ml-space-12) text-(--ml-text-secondary)">
        {t("donor.historyEmpty")}
      </p>
    );
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {donor.history.map((h) => (
        <li
          key={`${h.date}-${h.facility}`}
          className="flex items-center gap-(--ml-space-12) border-t border-(--ml-border-default) py-(--ml-space-12)"
        >
          {web ? (
            <Icon name="blood" size={18} className="shrink-0 text-(--ml-icon-brand)" />
          ) : (
            <span className="flex size-[36px] shrink-0 items-center justify-center rounded-(--ml-radius-full) bg-(--ml-bg-subtle)">
              <Icon name="blood" size={18} className="text-(--ml-icon-brand)" />
            </span>
          )}
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="t-m-label-strong text-(--ml-text-primary)">{shortDate(h.date, locale)}</span>
            <span className="t-m-caption text-(--ml-text-secondary)">{h.facility}</span>
          </span>
          <Badge tone="success" showIcon={false}>
            {t("donor.confirmed")}
          </Badge>
        </li>
      ))}
    </ul>
  );
}

function HistoryMobile({ donor }: { donor: Donor }) {
  const t = useT();
  const n = donor.history.length;
  return (
    <section aria-labelledby="donor-history-m" className="flex flex-col">
      <h2 id="donor-history-m" className="t-m-h3 m-0 pb-(--ml-space-8) text-(--ml-text-primary)">
        {t("donor.historyTitle")}
      </h2>
      <HistoryRows donor={donor} />
      {n > 0 && (
        <Link
          href={RECOGNITION_HREF}
          className="t-m-caption-strong flex min-h-[44px] items-center gap-(--ml-space-8) border-t border-(--ml-border-default) py-(--ml-space-8) text-(--ml-text-primary) no-underline hover:underline"
        >
          <Icon name="recognition" size={18} className="shrink-0 text-(--ml-accent-recognition)" />
          <span className="min-w-0 flex-1">
            {t(`donor.recognitionRow.${pluralKey(n)}` as MessageKey, { n })}
          </span>
          <Icon name="chevron-right" size={16} className="text-(--ml-icon-secondary)" />
        </Link>
      )}
    </section>
  );
}

function HistoryWeb({ donor }: { donor: Donor }) {
  const t = useT();
  return (
    <section
      aria-labelledby="donor-history-w"
      className="flex flex-col rounded-(--ml-radius-lg) border border-(--ml-border-default) bg-(--ml-bg-base) p-(--ml-space-20)"
    >
      <div className="flex items-start justify-between pb-(--ml-space-8)">
        <h2 id="donor-history-w" className="t-d-h3 m-0 pt-[4px] text-(--ml-text-primary)">
          {t("donor.historyTitle")}
        </h2>
        <Link
          href={RECOGNITION_HREF}
          className="t-m-label-strong inline-flex h-[34px] items-center gap-(--ml-space-8) rounded-(--ml-radius-sm) px-(--ml-space-12) text-(--ml-text-brand) no-underline hover:underline"
        >
          <Icon name="recognition" size={16} className="text-(--ml-icon-primary)" />
          {t("donor.recognitionLink")}
        </Link>
      </div>
      <HistoryRows donor={donor} web />
    </section>
  );
}

function WithdrawConfirm({
  open,
  requestId,
  loading,
  onClose,
  onConfirm,
}: {
  open: boolean;
  requestId: string;
  loading: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  const t = useT();
  const keepRef = useRef<HTMLButtonElement>(null);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      side="bottom"
      hideHeader
      title={t("donor.withdrawTitle", { id: requestId })}
      initialFocusRef={keepRef}
      className="lg:inset-x-auto lg:top-1/2 lg:bottom-auto lg:left-1/2 lg:w-[440px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-(--ml-radius-lg)"
    >
      <div className="flex flex-col gap-(--ml-space-16) px-(--ml-space-20) pt-(--ml-space-8) pb-[max(var(--ml-space-32),env(safe-area-inset-bottom))] lg:p-(--ml-space-24)">
        <span
          aria-hidden
          className="mx-auto h-[4px] w-[40px] rounded-(--ml-radius-xs) bg-(--ml-border-strong) lg:hidden"
        />
        <div className="flex flex-col gap-[6px]">
          <p aria-hidden className="t-m-h2 lg:t-d-h3 m-0 text-(--ml-text-primary)">
            {t("donor.withdrawTitle", { id: requestId })}
          </p>
          <p className="t-m-body m-0 text-(--ml-text-secondary)">{t("donor.withdrawBody")}</p>
        </div>
        <Button variant="danger" icon="close" fullWidth loading={loading} onClick={onConfirm}>
          {t("donor.withdrawCommitment")}
        </Button>
        <Button ref={keepRef} variant="secondary" fullWidth onClick={onClose}>
          {t("donor.keepCommitment")}
        </Button>
      </div>
    </Sheet>
  );
}

function StatusSheet({
  open,
  onClose,
  request,
  institution,
}: {
  open: boolean;
  onClose: () => void;
  request: BloodRequest;
  institution: Institution | undefined;
}) {
  const t = useT();
  const locale = useLocale();
  const state = useDemoState();
  const p = progress(state, request.id);
  return (
    <Sheet open={open} onClose={onClose} title={t("donor.statusTitle", { id: request.id })}>
      <div className="flex flex-col gap-(--ml-space-12) px-(--ml-space-20) pb-(--ml-space-24)">
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">
          {t("donor.statusIntro", { facility: institution?.name ?? "" })}
        </p>
        <p className="t-m-body-strong m-0 text-(--ml-text-primary)">
          {t("donor.statusProgress", {
            committed: p.committed,
            units: request.units,
            confirmed: p.confirmed,
          })}
        </p>
        <ol className="m-0 flex list-none flex-col gap-(--ml-space-8) p-0">
          {[...request.events].reverse().map((e, i) => (
            <li
              key={`${e.at}-${i}`}
              className="flex flex-col border-l-2 border-(--ml-border-brand) pl-(--ml-space-12)"
            >
              <span className="t-m-label text-(--ml-text-primary)">{e.text}</span>
              <span className="t-m-caption text-(--ml-text-tertiary)">{shortDate(e.at, locale)}</span>
            </li>
          ))}
        </ol>
      </div>
    </Sheet>
  );
}

/** Immediate, persistent confirmation of the availability toggle (polite live region). */
function AvailabilityStatus({ available }: { available: boolean }) {
  const t = useT();
  return (
    <p
      role="status"
      aria-live="polite"
      data-testid="availability-status"
      className={cx(
        "t-m-caption-strong ml-select m-0 -mt-(--ml-space-8) flex items-center gap-[6px]",
        available ? "text-(--ml-text-brand-strong)" : "text-(--ml-text-secondary)",
      )}
    >
      <span
        aria-hidden
        className={cx(
          "ml-select size-[8px] shrink-0 rounded-full",
          available ? "bg-(--ml-bg-brand)" : "bg-(--ml-border-strong)",
        )}
      />
      {t(available ? "donor.nowAvailable" : "donor.nowPaused")}
    </p>
  );
}
