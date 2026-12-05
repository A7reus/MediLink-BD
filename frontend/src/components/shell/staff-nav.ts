import type { IconName } from "@/components/icons/Icon";
import { normalizePath } from "@/components/ui/patient-nav";
import type { MessageKey } from "@/i18n/en";

export type StaffPortal = "pharmacy" | "institution";

export type StaffNavDef = {
  key: string;
  labelKey: MessageKey;
  href: string;
  icon: IconName;
  /** Top-bar title when it differs from the nav label (Figma 27:2 "Request management"). */
  titleKey?: MessageKey;
};

/** Staff IA (Figma 15:1582). Hrefs carry the static-export trailing slash. */
export const STAFF_NAV: Record<StaffPortal, StaffNavDef[]> = {
  pharmacy: [
    { key: "dashboard", labelKey: "staff.dashboard", href: "/pharmacy/", icon: "dashboard" },
    { key: "pos", labelKey: "staff.pos", href: "/pharmacy/pos/", icon: "barcode" },
    { key: "inventory", labelKey: "staff.inventory", href: "/pharmacy/inventory/", icon: "inventory" },
    { key: "orders", labelKey: "staff.onlineOrders", href: "/pharmacy/orders/", icon: "order" },
    { key: "procurement", labelKey: "staff.procurement", href: "/pharmacy/procurement/", icon: "supplier" },
    { key: "analytics", labelKey: "staff.analytics", href: "/pharmacy/analytics/", icon: "analytics" },
  ],
  institution: [
    { key: "dashboard", labelKey: "staff.dashboard", href: "/institution/", icon: "dashboard" },
    {
      key: "inventory",
      labelKey: "staff.bloodInventory",
      href: "/institution/inventory/",
      icon: "inventory",
    },
    {
      key: "requests",
      labelKey: "staff.requests",
      titleKey: "inst.req.pageTitle",
      href: "/institution/requests/",
      icon: "blood",
    },
  ],
};

/** Nav key for a staff route (`/pharmacy/orders/` → "orders"; unknown → dashboard). */
export function activeStaffNav(portal: StaffPortal, pathname: string | null | undefined): string {
  const seg = normalizePath(pathname).split("/")[2];
  const hit = STAFF_NAV[portal].find((d) => d.key === seg);
  return hit?.key ?? "dashboard";
}

/** Top-bar page title (the staff page `<h1>`) derived from the route. */
export function staffTitleKey(portal: StaffPortal, pathname: string | null | undefined): MessageKey {
  const key = activeStaffNav(portal, pathname);
  const def = STAFF_NAV[portal].find((d) => d.key === key)!;
  return def.titleKey ?? def.labelKey;
}
