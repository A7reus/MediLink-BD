"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Icon } from "@/components/icons/Icon";
import { Button } from "@/components/ui/Button";
import { RadioGroup } from "@/components/ui/Radio";
import { Sheet } from "@/components/ui/Sheet";
import { requestsForDonor } from "@/domain/blood/blood";
import { AREAS, SIMULATED_GPS_AREA } from "@/domain/areas";
import { isActive } from "@/domain/medicine/orders";
import type { MessageKey } from "@/i18n";
import { useLocale, useT } from "@/i18n";
import { areaLabel } from "@/i18n/medicine";
import { useNow } from "@/store/DemoProvider";
import { useDemoState, useDispatch } from "@/store/demo-store";

/**
 * Patient area chooser (Figma Location Picker 12:395: "manual area or simulated GPS"). The choice
 * is saved on the profile, so the header, home and search all show the same area.
 */
export function LocationSheet({
  open,
  onClose,
  onChanged,
}: {
  open: boolean;
  onClose: () => void;
  /** Called with the new area (for a polite announcement). */
  onChanged?: (area: string) => void;
}) {
  const t = useT();
  const locale = useLocale();
  const { profile } = useDemoState();
  const dispatch = useDispatch();
  const choose = (area: string) => {
    if (area !== profile.area) dispatch({ type: "profile/update", patch: { area } });
    onChanged?.(area);
    onClose();
  };
  const options = (AREAS as readonly string[]).includes(profile.area) ? AREAS : [profile.area, ...AREAS];
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={t("location.title")}
      side="bottom"
      className="sm:mx-auto sm:max-w-[480px]"
    >
      <div
        data-testid="location-sheet"
        className="flex flex-col gap-(--ml-space-12) px-(--ml-space-20) pb-(--ml-space-24)"
      >
        <p className="t-m-caption m-0 text-(--ml-text-secondary)">{t("location.body")}</p>
        <RadioGroup
          name="patient-area"
          legend={t("location.title")}
          hideLegend
          value={profile.area}
          onChange={choose}
          options={options.map((a) => ({ value: a, label: areaLabel(a, locale) }))}
        />
        <Button variant="secondary" icon="user-location" fullWidth onClick={() => choose(SIMULATED_GPS_AREA)}>
          {t("location.useGps")}
        </Button>
      </div>
    </Sheet>
  );
}

const RECENT_MS = 24 * 60 * 60_000;

/** Patient notifications derived from the shared store (verified requests nearby, active orders
 * and orders that finished in the last day — completed, cancelled, rejected or expired). */
export function NotificationsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const t = useT();
  const state = useDemoState();
  const now = useNow(60_000);
  const items = useMemo(() => {
    const out: { id: string; title: string; body: string; href: string; icon: "blood" | "order" }[] = [];
    for (const r of requestsForDonor(state, state.profile.donorId)) {
      const inst = state.institutions.find((i) => i.id === r.institutionId);
      out.push({
        id: r.id,
        title: t("notif.bloodRequest", { group: r.group }),
        body: `${inst?.shortName ?? ""} · ${t("notif.bloodRequestBody")}`,
        href: "/patient/donor/",
        icon: "blood",
      });
    }
    for (const o of state.orders) {
      if (o.customer !== "me") continue;
      const last = o.timeline[o.timeline.length - 1]?.at ?? o.placedAt;
      if (!isActive(o) && now - last > RECENT_MS) continue;
      const ph = state.pharmacies.find((p) => p.id === o.pharmacyId);
      out.push({
        id: o.id,
        title: t("notif.order", { id: o.id, status: t(`orderStatus.${o.status}` as MessageKey) }),
        body: t("notif.orderBody", { pharmacy: ph?.name ?? "" }),
        href: `/patient/orders/?id=${encodeURIComponent(o.id)}`,
        icon: "order",
      });
    }
    return out;
  }, [state, t, now]);
  return (
    <Sheet open={open} onClose={onClose} title={t("notif.title")}>
      <div data-testid="notifications-sheet" className="flex flex-col px-(--ml-space-20) pb-(--ml-space-24)">
        {items.length === 0 ? (
          <p className="t-m-body m-0 py-(--ml-space-12) text-(--ml-text-secondary)">{t("notif.empty")}</p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {items.map((n) => (
              <li key={n.id} className="border-b border-(--ml-border-default) last:border-b-0">
                <Link
                  href={n.href}
                  onClick={onClose}
                  className="flex min-h-[56px] items-start gap-(--ml-space-12) py-(--ml-space-12) text-(--ml-text-primary) no-underline hover:bg-(--ml-bg-subtle)"
                >
                  <Icon
                    name={n.icon}
                    size={20}
                    className={
                      n.icon === "blood" ? "text-(--ml-status-critical-fg)" : "text-(--ml-icon-brand)"
                    }
                  />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="t-m-label-strong">{n.title}</span>
                    <span className="t-m-caption text-(--ml-text-secondary)">{n.body}</span>
                  </span>
                  <Icon name="chevron-right" size={16} className="text-(--ml-icon-secondary)" />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Sheet>
  );
}

/** Open/close state for the two shell sheets. */
export function usePatientSheets() {
  const [location, setLocation] = useState(false);
  const [notifications, setNotifications] = useState(false);
  return { location, setLocation, notifications, setNotifications };
}
