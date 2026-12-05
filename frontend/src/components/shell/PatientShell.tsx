"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { DemoRoleSwitcher } from "@/components/ui/DemoRoleSwitcher";
import { activePatientNav, normalizePath, patientNavItems } from "@/components/ui/patient-nav";
import { TabBar } from "@/components/ui/TabBar";
import { WebHeader } from "@/components/ui/WebHeader";
import { useLocale, useSetLocale, useT } from "@/i18n";
import { areaLabel } from "@/i18n/medicine";
import { cx } from "@/lib/cx";
import { useDemoState } from "@/store/demo-store";
import { useRoleMemory } from "./role-memory";
import { LocationSheet, NotificationsSheet } from "./PatientSheets";
import { RouteAnnouncer } from "./RouteAnnouncer";
import { RouteTransition } from "./RouteTransition";

type PatientShellApi = {
  /** Role switcher targets (last visited route per portal). */
  roleHrefs: ReturnType<typeof useRoleMemory>;
  setTabBarHidden: (hidden: boolean) => void;
  /** Opens the area chooser (location picker on home, search and the header). */
  openLocation: () => void;
  /** Opens the notifications sheet (bell on home and the header). */
  openNotifications: () => void;
};

const PatientShellContext = createContext<PatientShellApi | null>(null);

export function usePatientShell(): PatientShellApi | null {
  return useContext(PatientShellContext);
}

/**
 * Hide the mobile tab bar while the calling screen is mounted (screens with a sticky bottom
 * action bar, e.g. U07 request blood / U05 checkout, as in Figma).
 */
export function useHideTabBar(hidden = true) {
  const setHidden = usePatientShell()?.setTabBarHidden;
  useEffect(() => {
    if (!setHidden || !hidden) return;
    setHidden(true);
    return () => setHidden(false);
  }, [setHidden, hidden]);
}

/**
 * Patient portal shell (U01–U10).
 * - < 600: no shell header (screens render their own app bar via `PatientPageHeader`), fixed
 *   bottom `TabBar` with safe-area inset; content is padded so the bar never covers it.
 * - 600–1023: compact header + navigation drawer (QA 34:3672).
 * - ≥ 1024: full `WebHeader`; demo role pill floats bottom-left (19:312).
 */
export function PatientShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  const { profile } = useDemoState();
  const [tabBarHidden, setTabBarHidden] = useState(false);
  const [locationOpen, setLocationOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [announcement, setAnnouncement] = useState("");
  const roleHrefs = useRoleMemory("patient", pathname);
  const active = activePatientNav(pathname);
  const items = patientNavItems(t);
  const donorActive = normalizePath(pathname) === "/patient/donor";
  const api = useMemo<PatientShellApi>(
    () => ({
      roleHrefs,
      setTabBarHidden,
      openLocation: () => setLocationOpen(true),
      openNotifications: () => setNotificationsOpen(true),
    }),
    [roleHrefs],
  );

  return (
    <PatientShellContext.Provider value={api}>
      <div data-shell="patient" className="flex min-h-dvh flex-col bg-(--ml-bg-patient)">
        <WebHeader
          active={donorActive ? null : active}
          items={items}
          area={areaLabel(profile.area, locale)}
          onLocationClick={api.openLocation}
          onNotifications={api.openNotifications}
          donorModeActive={donorActive}
          lang={locale}
          onLangChange={setLocale}
          initials={profile.initials}
          drawerFooter={<DemoRoleSwitcher role="patient" size="mini" placement="top" hrefs={roleHrefs} />}
          className="sticky top-0 z-30"
        />
        <main
          id="main"
          tabIndex={-1}
          data-testid="portal-patient"
          className={cx(
            "flex w-full flex-1 flex-col outline-none sm:pb-(--ml-space-48) lg:pb-[96px]",
            tabBarHidden ? "pb-(--ml-safe-area-bottom)" : "pb-[calc(79px+var(--ml-safe-area-bottom))]",
          )}
        >
          <RouteTransition variant="patient">{children}</RouteTransition>
        </main>
        {!tabBarHidden && <TabBar active={active} items={items} />}
        <div className="fixed bottom-(--ml-space-24) left-(--ml-space-24) z-30 hidden lg:block">
          <DemoRoleSwitcher role="patient" size="full" hrefs={roleHrefs} />
        </div>
        <RouteAnnouncer />
        <LocationSheet
          open={locationOpen}
          onClose={() => setLocationOpen(false)}
          onChanged={(area) => setAnnouncement(t("location.changed", { area: areaLabel(area, locale) }))}
        />
        <NotificationsSheet open={notificationsOpen} onClose={() => setNotificationsOpen(false)} />
        <div role="status" aria-live="polite" className="sr-only" data-testid="patient-announcer">
          {announcement}
        </div>
      </div>
    </PatientShellContext.Provider>
  );
}
