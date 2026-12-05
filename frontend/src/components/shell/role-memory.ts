"use client";

import { useEffect, useState } from "react";
import type { DemoRole, DemoRoleHrefs } from "@/components/ui/DemoRoleSwitcher";

/**
 * Remembers the last visited route of each portal for this browser tab (sessionStorage), so the
 * demo role switcher returns reviewers to where they were (e.g. patient order → pharmacy queue
 * → back to that order). Shared demo data lives in the store and is never reset by switching.
 */
export const ROLE_ROUTE_KEY = "medilink.demo.lastRoute.v1";

export const ROLE_ROOTS: Record<DemoRole, string> = {
  patient: "/patient/",
  pharmacy: "/pharmacy/",
  institution: "/institution/",
};

const ROLES = Object.keys(ROLE_ROOTS) as DemoRole[];

function read(): DemoRoleHrefs {
  try {
    const raw = window.sessionStorage.getItem(ROLE_ROUTE_KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== "object") return {};
    const out: DemoRoleHrefs = {};
    for (const role of ROLES) {
      const v = (parsed as Record<string, unknown>)[role];
      if (typeof v === "string" && isPortalRoute(role, v)) out[role] = v;
    }
    return out;
  } catch {
    return {};
  }
}

/** Only same-portal, same-origin relative paths are accepted. */
export function isPortalRoute(role: DemoRole, path: string): boolean {
  const root = ROLE_ROOTS[role];
  return (path === root.slice(0, -1) || path.startsWith(root)) && !path.startsWith("//");
}

export function rememberRoute(role: DemoRole, path: string): void {
  if (typeof window === "undefined" || !isPortalRoute(role, path)) return;
  try {
    window.sessionStorage.setItem(ROLE_ROUTE_KEY, JSON.stringify({ ...read(), [role]: path }));
  } catch {
    /* storage unavailable (private mode): fall back to portal roots */
  }
}

/** Target for each role: its last visited route in this tab, or the portal root. */
export function roleHrefs(): Record<DemoRole, string> {
  const saved = typeof window === "undefined" ? {} : read();
  return {
    patient: saved.patient ?? ROLE_ROOTS.patient,
    pharmacy: saved.pharmacy ?? ROLE_ROOTS.pharmacy,
    institution: saved.institution ?? ROLE_ROOTS.institution,
  };
}

/**
 * Records `role`'s current route whenever `pathname` changes and returns the role switcher
 * targets. The first render uses portal roots (matches the static HTML); stored routes are
 * applied after mount.
 */
export function useRoleMemory(role: DemoRole, pathname: string | null): Record<DemoRole, string> {
  const [hrefs, setHrefs] = useState<Record<DemoRole, string>>(ROLE_ROOTS);
  useEffect(() => {
    if (pathname) rememberRoute(role, pathname + window.location.search);
    // Reading sessionStorage is an external-system sync, so it happens after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setHrefs(roleHrefs());
  }, [role, pathname]);
  return hrefs;
}
