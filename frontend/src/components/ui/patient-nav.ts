import type { IconName } from "@/components/icons/Icon";
import { translate, type TFunction } from "@/i18n/core";
import type { MessageKey } from "@/i18n/en";

/** Patient primary IA shared by TabBar (mobile), WebHeader (web) and the tablet drawer. */
export type PatientNavKey = "home" | "medicines" | "blood" | "orders" | "profile";

export type PatientNavItem = {
  key: PatientNavKey;
  label: string;
  href: string;
  icon: IconName;
  activeIcon: IconName;
};

type PatientNavDef = Omit<PatientNavItem, "label"> & { labelKey: MessageKey };

/** Hrefs carry the trailing slash used by the static export (`trailingSlash: true`). */
export const PATIENT_NAV_DEFS: PatientNavDef[] = [
  { key: "home", labelKey: "nav.home", href: "/patient/", icon: "home", activeIcon: "home-fill" },
  {
    key: "medicines",
    labelKey: "nav.medicines",
    href: "/patient/medicines/",
    icon: "medicine",
    activeIcon: "medicine-fill",
  },
  {
    key: "blood",
    labelKey: "nav.blood",
    href: "/patient/blood/request/",
    icon: "blood",
    activeIcon: "blood-fill",
  },
  {
    key: "orders",
    labelKey: "nav.orders",
    href: "/patient/orders/",
    icon: "order",
    activeIcon: "order-fill",
  },
  {
    key: "profile",
    labelKey: "nav.profile",
    href: "/patient/profile/",
    icon: "profile",
    activeIcon: "profile-fill",
  },
];

export const DONOR_MODE_HREF = "/patient/donor/";

/** Patient nav with labels in the active locale. */
export function patientNavItems(t: TFunction): PatientNavItem[] {
  return PATIENT_NAV_DEFS.map(({ labelKey, ...rest }) => ({ ...rest, label: t(labelKey) }));
}

/** English nav (showcase / defaults). */
export const PATIENT_NAV: PatientNavItem[] = patientNavItems((k, v) => translate("en", k, v));

/** Strip the trailing slash so `/patient/` and `/patient` compare equal. */
export function normalizePath(pathname: string | null | undefined): string {
  if (!pathname) return "/";
  const p = pathname.split(/[?#]/)[0];
  return p.length > 1 ? p.replace(/\/+$/, "") : p;
}

/** Which patient tab owns a route (search → results → pharmacy → checkout belong to Medicines). */
export function activePatientNav(pathname: string | null | undefined): PatientNavKey | null {
  const p = normalizePath(pathname);
  if (p === "/patient") return "home";
  const seg = p.split("/")[2];
  switch (seg) {
    case "medicines":
    case "results":
    case "pharmacy":
    case "checkout":
      return "medicines";
    case "orders":
      return "orders";
    case "blood":
    case "donor":
      return "blood";
    case "profile":
      return "profile";
    default:
      return null;
  }
}
