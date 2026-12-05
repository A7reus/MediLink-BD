"use client";

import { usePathname } from "next/navigation";
import { useMemo, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/Button";
import { DemoRoleSwitcher } from "@/components/ui/DemoRoleSwitcher";
import { Dialog } from "@/components/ui/Dialog";
import { StaffNavigation, type StaffSidebarData } from "@/components/ui/StaffSidebar";
import { StaffTopBar } from "@/components/ui/StaffTopBar";
import { isOpen } from "@/domain/blood/blood";
import { isActive } from "@/domain/medicine/orders";
import type { DemoState } from "@/domain/types";
import { useT, type TFunction } from "@/i18n";
import { DURATION, usePresence } from "@/lib/motion";
import { MY_INSTITUTION_ID, MY_PHARMACY_ID } from "@/mock/seed";
import { useDemoState, useHydrated } from "@/store/demo-store";
import { useRoleMemory } from "./role-memory";
import { RouteAnnouncer } from "./RouteAnnouncer";
import { RouteTransition } from "./RouteTransition";
import { activeStaffNav, STAFF_NAV, staffTitleKey, type StaffPortal } from "./staff-nav";

type InfoPanel = "help" | "settings" | null;

/** Badge counts shown next to staff nav items (derived from the shared store). */
export function staffNavCounts(state: DemoState, portal: StaffPortal): Record<string, number> {
  if (portal === "pharmacy") {
    return {
      orders: state.orders.filter((o) => o.pharmacyId === MY_PHARMACY_ID && isActive(o)).length,
    };
  }
  return {
    // Requests needing action (Figma 27:2 badge 4): pending verification + coordinating.
    requests: state.requests.filter((r) => r.institutionId === MY_INSTITUTION_ID && isOpen(r)).length,
  };
}

function initialsOf(name: string): string {
  return name
    .replace(/^(Dr|Mr|Mrs|Ms)\.?\s+/i, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join("");
}

/** Builds the localised sidebar data for a staff portal from the store. */
export function staffSidebarData(
  state: DemoState,
  portal: StaffPortal,
  t: TFunction,
  opts: { counts?: Record<string, number>; onHelp?: () => void; onSettings?: () => void } = {},
): StaffSidebarData {
  const portalLabel = t(portal === "pharmacy" ? "role.pharmacy" : "role.institution");
  const items = STAFF_NAV[portal].map((d) => {
    const count = opts.counts?.[d.key];
    return { key: d.key, label: t(d.labelKey), href: d.href, icon: d.icon, count: count || undefined };
  });
  const footer = [
    { key: "settings", label: t("staff.settings"), icon: "settings" as const, onSelect: opts.onSettings },
    { key: "help", label: t("staff.help"), icon: "help" as const, onSelect: opts.onHelp },
  ];
  const sync = { title: t("staff.stockSynced"), detail: t("staff.syncedDetail") };
  if (portal === "pharmacy") {
    const pharmacy = state.pharmacies.find((p) => p.id === MY_PHARMACY_ID);
    const pro = state.account.plan === "pro";
    return {
      portalLabel,
      navLabel: t("staff.navigation", { portal: portalLabel }),
      section: t("staff.sectionOperations"),
      items,
      footer,
      site: { name: pharmacy?.name ?? "", detail: state.account.branch, icon: "store" },
      sync,
      plan: pro
        ? { label: t("staff.planPro"), tone: "brand", icon: "shield" }
        : { label: t("staff.planFree"), tone: "neutral", icon: "clock" },
    };
  }
  const inst = state.institutions.find((i) => i.id === MY_INSTITUTION_ID);
  return {
    portalLabel,
    navLabel: t("staff.navigation", { portal: portalLabel }),
    section: t("staff.sectionBloodNetwork"),
    items,
    footer,
    site: { name: inst?.shortName ?? "", detail: t("staff.institutionDetail"), icon: "hospital" },
    sync,
    plan: { label: t("staff.planService"), tone: "brand", icon: "shield" },
  };
}

/**
 * Staff portal shell (P01–P06, I01–I03): compact density, 232px sidebar ≥1280, icon rail
 * 1024–1279, off-canvas drawer < 1024 opened from the top bar. The top bar owns the page `<h1>`
 * (title derived from the route), so staff screens start their content at `<h2>`.
 */
export function StaffShell({ portal, children }: { portal: StaffPortal; children: ReactNode }) {
  const pathname = usePathname();
  const t = useT();
  const state = useDemoState();
  const hydrated = useHydrated();
  const [drawer, setDrawer] = useState(false);
  const [panel, setPanel] = useState<InfoPanel>(null);
  // Keep the closing panel's copy while the dialog plays its exit.
  const shownPanel = usePresence(panel, DURATION.dialogExit).value;
  const roleHrefs = useRoleMemory(portal, pathname);
  const active = activeStaffNav(portal, pathname);
  // Counts depend on persisted state: render none until hydrated so SSR and first paint match.
  const counts = useMemo(
    () => (hydrated ? staffNavCounts(state, portal) : undefined),
    [hydrated, state, portal],
  );
  const data = staffSidebarData(state, portal, t, {
    counts,
    onHelp: () => setPanel("help"),
    onSettings: () => setPanel("settings"),
  });
  const user =
    portal === "pharmacy"
      ? { name: state.account.owner, role: t("staff.ownerRole") }
      : {
          name: state.institutions.find((i) => i.id === MY_INSTITUTION_ID)?.officer ?? "",
          role: t("staff.officerRole"),
        };

  return (
    <div data-shell={portal} data-density="compact" className="flex min-h-dvh bg-(--ml-bg-staff)">
      <StaffNavigation
        data={data}
        active={active}
        railOnly={portal === "pharmacy" && active === "pos"}
        drawerOpen={drawer}
        onDrawerClose={() => setDrawer(false)}
        drawerExtra={
          <DemoRoleSwitcher
            role={portal}
            size="mini"
            placement="top"
            hrefs={roleHrefs}
            className="sm:hidden"
          />
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <StaffTopBar
          portal={portal === "pharmacy" ? "Pharmacy" : "Institution"}
          portalLabel={data.portalLabel}
          title={t(staffTitleKey(portal, pathname))}
          user={{ ...user, initials: initialsOf(user.name) }}
          onMenu={() => setDrawer(true)}
          menuExpanded={drawer}
          roleHrefs={roleHrefs}
          className="sticky top-0 z-20"
        />
        <main
          id="main"
          tabIndex={-1}
          data-testid={`portal-${portal}`}
          className="flex w-full flex-1 flex-col outline-none"
        >
          <RouteTransition variant="staff">{children}</RouteTransition>
        </main>
      </div>
      <Dialog
        open={panel !== null}
        onClose={() => setPanel(null)}
        tone="info"
        title={t(shownPanel === "settings" ? "staff.settingsTitle" : "staff.helpTitle")}
        actions={
          <Button variant="primary" size="compact" onClick={() => setPanel(null)}>
            {t("shell.ok")}
          </Button>
        }
      >
        {t(shownPanel === "settings" ? "staff.settingsBody" : "staff.helpBody")}
      </Dialog>
      <RouteAnnouncer />
    </div>
  );
}
