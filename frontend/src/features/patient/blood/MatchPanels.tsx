"use client";

import Link from "next/link";
import { useId, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { AnimatedNumber } from "@/components/ui/motion";
import { isOpen, type DonorAreaCluster } from "@/domain/blood/blood";
import type { BloodRequest, DemoState, Institution } from "@/domain/types";
import { formatNumber, useLocale, useT } from "@/i18n";
import { aerialDistanceLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useHydrated } from "@/store/demo-store";
import { useApi } from "@/store/use-api";
import { placeName } from "./format";
import { eligibleByRadius, latestCommitment, nextConfirmable, nextDemoVolunteer } from "./match-demo";

/**
 * Radius control (2 / 5 / 10 / 20 km) with the eligible count per stop, the legend and the text
 * equivalent of the map (donor areas with counts). The domain only widens a search
 * (`expandRadius`), so narrower stops are disabled; counts come from `eligibleDonors`.
 */
export function MatchMapPanel({
  req,
  inst,
  state,
  zones,
  broadcast,
  busy,
  onRadius,
}: {
  req: BloodRequest;
  inst: Institution;
  state: DemoState;
  zones: DonorAreaCluster[];
  /** False before facility verification: nothing has been broadcast yet. */
  broadcast: boolean;
  busy: boolean;
  onRadius: (km: number) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const hydrated = useHydrated();
  const stops = eligibleByRadius(state, req);
  const total = zones.reduce((n, z) => n + z.count, 0);
  const open = isOpen(req);
  const facility = placeName(inst.shortName, locale);
  // Mobile: the area list (the map's text equivalent) sits behind a disclosure so the sheet stays
  // short; from `lg` the aside scrolls and the list is always shown.
  const [showZones, setShowZones] = useState(false);
  const zoneListId = useId();
  return (
    <section
      data-testid="match-map-panel"
      aria-label={t("bloodMap.legendTitle")}
      className="flex flex-col gap-(--ml-space-12)"
    >
      <fieldset className="m-0 flex flex-col gap-(--ml-space-8) border-0 p-0">
        <legend className="t-m-label-strong mb-(--ml-space-8) p-0 text-(--ml-text-primary)">
          {t("bloodMap.radiusLabel")}
        </legend>
        <div className="grid grid-cols-4 gap-(--ml-space-4)" data-testid="radius-control">
          {stops.map(({ km, count }) => {
            const current = km === req.radiusKm;
            const disabled = !open || busy || km <= req.radiusKm;
            return (
              <button
                key={km}
                type="button"
                aria-pressed={current}
                disabled={disabled && !current}
                aria-disabled={current || disabled ? true : undefined}
                data-testid={`radius-${km}`}
                onClick={() => !disabled && onRadius(km)}
                className={cx(
                  "ml-press flex min-h-[44px] cursor-pointer flex-col items-center justify-center rounded-(--ml-radius-sm) border px-(--ml-space-4) py-(--ml-space-4) md:min-h-[40px]",
                  current
                    ? "border-(--ml-border-brand) bg-(--ml-bg-brand-subtle,var(--ml-bg-subtle)) text-(--ml-text-brand-strong)"
                    : "border-(--ml-border-default) bg-(--ml-bg-base) text-(--ml-text-primary) hover:bg-(--ml-bg-subtle)",
                  disabled &&
                    !current &&
                    "cursor-not-allowed text-(--ml-text-disabled) hover:bg-(--ml-bg-base)",
                )}
              >
                <span className="t-m-label-strong">
                  {t("bloodMap.radiusOption", { km: formatNumber(km, locale) })}
                </span>
                <span className="t-m-caption">
                  {t("bloodMap.radiusCount", { n: formatNumber(count, locale) })}
                </span>
              </button>
            );
          })}
        </div>
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("bloodMap.radiusHint")}</p>
      </fieldset>

      <ul
        className="m-0 flex list-none flex-wrap gap-x-(--ml-space-16) gap-y-(--ml-space-4) p-0"
        data-testid="match-legend"
      >
        <li className="t-m-caption flex items-center gap-(--ml-space-8) text-(--ml-text-secondary)">
          <Icon name="hospital" size={16} className="text-(--ml-icon-brand)" />
          {t("bloodMap.legendFacility")}
        </li>
        <li className="t-m-caption flex items-center gap-(--ml-space-8) text-(--ml-text-secondary)">
          <span
            aria-hidden
            className="size-[14px] rounded-full border-[1.5px] border-dashed border-(--ml-border-brand)"
          />
          {t("bloodMap.legendRadius", { km: formatNumber(req.radiusKm, locale) })}
        </li>
        {broadcast && (
          <li className="t-m-caption flex items-center gap-(--ml-space-8) text-(--ml-text-secondary)">
            <span
              aria-hidden
              className="size-[14px] rounded-full border border-dashed border-(--ml-status-critical-fg) bg-(--ml-status-critical-fg)/10"
            />
            <span>{t("bloodMap.legendZone", { n: formatNumber(total, locale) })}</span>
          </li>
        )}
      </ul>
      <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("bloodMap.aerial")}</p>

      {!broadcast ? (
        <p
          data-testid="match-zones-pending"
          className="t-m-caption m-0 flex items-start gap-(--ml-space-8) text-(--ml-text-secondary)"
        >
          <Icon name="lock" size={16} className="mt-[1px] text-(--ml-icon-secondary)" />
          {t("bloodMap.zonesPending", { facility })}
        </p>
      ) : (
        <div className="flex flex-col gap-(--ml-space-4)">
          <h3 className="t-m-label-strong m-0 text-(--ml-text-primary)">
            {t("bloodMap.zonesTitle", { km: formatNumber(req.radiusKm, locale) })}
          </h3>
          {zones.length === 0 ? (
            <p className="t-m-caption m-0 text-(--ml-text-secondary)">
              {t("bloodMap.zonesNone", { km: formatNumber(req.radiusKm, locale) })}
            </p>
          ) : (
            <>
              <button
                type="button"
                data-testid="match-zone-toggle"
                aria-expanded={showZones}
                aria-controls={zoneListId}
                onClick={() => setShowZones((v) => !v)}
                className="t-m-label-strong flex min-h-[44px] cursor-pointer items-center gap-(--ml-space-8) self-start bg-transparent p-0 text-(--ml-text-brand) hover:underline lg:hidden"
              >
                {showZones
                  ? t("bloodMap.zonesHide")
                  : t("bloodMap.zonesShow", { n: formatNumber(zones.length, locale) })}
                <Icon
                  name="chevron-down"
                  size={16}
                  className={cx(
                    "transition-transform duration-(--ml-dur-select) motion-reduce:transition-none",
                    showZones && "rotate-180",
                  )}
                />
              </button>
              <ul
                id={zoneListId}
                data-testid="match-zone-list"
                className={cx(
                  "m-0 list-none flex-col gap-(--ml-space-2) p-0 lg:flex",
                  showZones ? "flex" : "hidden",
                )}
              >
                {zones.map((z) => (
                  <li
                    key={z.areaId}
                    className="t-m-caption flex justify-between gap-(--ml-space-8) text-(--ml-text-secondary)"
                  >
                    <span className="min-w-0 truncate">
                      {placeName(z.name, locale)} · {aerialDistanceLabel(z.km, locale)}
                    </span>
                    <span className="t-m-caption-strong shrink-0 text-(--ml-text-primary)">
                      <AnimatedNumber
                        value={z.count}
                        enabled={hydrated}
                        format={(n) => t("bloodMap.radiusCount", { n: formatNumber(Math.round(n), locale) })}
                      />
                    </span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}

type DemoStep = "verify" | "respond" | "withdraw" | "confirm";

/**
 * "Demo controls" (Demo only): step the facility and simulated volunteers without waiting. Each
 * button calls the same mock-API action as the institution portal / donor app; buttons are
 * disabled while a step is pending and when the step does not apply, so nothing doubles.
 */
export function DemoControls({
  req,
  inst,
  state,
  onAnnounce,
  portalHref,
}: {
  req: BloodRequest;
  inst: Institution;
  state: DemoState;
  onAnnounce: (text: string) => void;
  /** Cross-portal path: verify the same request from the institution portal instead. */
  portalHref?: string;
}) {
  const t = useT();
  const locale = useLocale();
  const api = useApi();
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState<DemoStep | null>(null);
  const volunteer = nextDemoVolunteer(state, req);
  const commitment = latestCommitment(state, req);
  const confirmable = nextConfirmable(state, req);
  const facility = placeName(inst.shortName, locale);

  const run = async (step: DemoStep) => {
    if (pending) return;
    setPending(step);
    let text = "";
    if (step === "verify") {
      const res = await api.verifyBloodRequest(req.id);
      if (res.ok) text = t("bloodMap.demoVerified", { facility, km: req.radiusKm });
      else text = t("blood.match.actionFailed", { message: res.error.message });
    } else if (step === "respond" && volunteer) {
      const res = await api.respondToRequest(req.id, volunteer.id, "accept");
      text = res.ok
        ? t("bloodMap.demoResponded", { id: volunteer.id })
        : t("blood.match.actionFailed", { message: res.error.message });
    } else if (step === "withdraw" && commitment) {
      const res = await api.withdrawCommitment(req.id, commitment.donorId);
      text = res.ok
        ? t("bloodMap.demoWithdrew", { id: commitment.donorId })
        : t("blood.match.actionFailed", { message: res.error.message });
    } else if (step === "confirm" && confirmable) {
      const res = await api.confirmDonation(confirmable.id);
      text = res.ok
        ? t("bloodMap.demoConfirmed", { id: confirmable.donorId })
        : t("blood.match.actionFailed", { message: res.error.message });
    }
    setPending(null);
    if (text) onAnnounce(text);
  };

  const steps: Array<{
    step: DemoStep;
    label: string;
    enabled: boolean;
    icon: "check" | "donor" | "close" | "shield";
  }> = [
    {
      step: "verify",
      label: t("bloodMap.demoVerify"),
      enabled: req.status === "pending_verification",
      icon: "check",
    },
    { step: "respond", label: t("bloodMap.demoRespond"), enabled: Boolean(volunteer), icon: "donor" },
    { step: "withdraw", label: t("bloodMap.demoWithdraw"), enabled: Boolean(commitment), icon: "close" },
    { step: "confirm", label: t("bloodMap.demoConfirm"), enabled: Boolean(confirmable), icon: "shield" },
  ];

  return (
    <section
      data-testid="demo-controls"
      className="rounded-(--ml-radius-md) border border-dashed border-(--ml-border-strong) bg-(--ml-bg-subtle)"
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="demo-controls-body"
        onClick={() => setOpen((o) => !o)}
        className="flex min-h-[44px] w-full cursor-pointer items-center gap-(--ml-space-8) bg-transparent px-(--ml-space-12) text-left"
      >
        <Icon name="role" size={16} className="text-(--ml-icon-secondary)" />
        <span className="t-m-label-strong min-w-0 flex-1 text-(--ml-text-primary)">
          {t("bloodMap.demoTitle")}
        </span>
        <Badge tone="neutral" showIcon={false}>
          {t("bloodMap.demoBadge")}
        </Badge>
        <Icon
          name="chevron-down"
          size={16}
          className={cx(
            "text-(--ml-icon-secondary) transition-transform duration-(--ml-dur-select) motion-reduce:transition-none",
            open && "rotate-180",
          )}
        />
      </button>
      {open && (
        <div
          id="demo-controls-body"
          className="flex flex-col gap-(--ml-space-8) px-(--ml-space-12) pb-(--ml-space-12)"
        >
          <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("bloodMap.demoHint")}</p>
          <div className="grid grid-cols-1 gap-(--ml-space-8) sm:grid-cols-2 lg:grid-cols-1">
            {steps.map((s) => (
              <Button
                key={s.step}
                variant="secondary"
                size="compact"
                icon={s.icon}
                data-testid={`demo-${s.step}`}
                disabled={!s.enabled || (pending !== null && pending !== s.step)}
                loading={pending === s.step}
                onClick={() => run(s.step)}
                className="min-h-[44px] justify-start md:min-h-[34px]"
              >
                {s.label}
              </Button>
            ))}
          </div>
          {portalHref && req.status === "pending_verification" && (
            <Link
              href={portalHref}
              data-testid="demo-verify-link"
              className="t-m-caption flex min-h-[44px] items-center gap-(--ml-space-8) text-(--ml-text-brand) no-underline hover:underline md:min-h-[34px]"
            >
              <span className="min-w-0 flex-1">{t("bloodMap.demoPortal")}</span>
              <Icon name="arrow-right" size={16} />
            </Link>
          )}
        </div>
      )}
    </section>
  );
}
