import type { IconName } from "@/components/icons/Icon";

/** Patient primary IA shared by TabBar (mobile), WebHeader (web) and the tablet drawer. */
export type PatientNavKey = "home" | "medicines" | "blood" | "orders" | "profile";

export type PatientNavItem = {
  key: PatientNavKey;
  label: string;
  href: string;
  icon: IconName;
  activeIcon: IconName;
};

export const PATIENT_NAV: PatientNavItem[] = [
  { key: "home", label: "Home", href: "/patient", icon: "home", activeIcon: "home-fill" },
  {
    key: "medicines",
    label: "Medicines",
    href: "/patient/medicines",
    icon: "medicine",
    activeIcon: "medicine-fill",
  },
  { key: "blood", label: "Blood", href: "/patient/blood", icon: "blood", activeIcon: "blood-fill" },
  { key: "orders", label: "Orders", href: "/patient/orders", icon: "order", activeIcon: "order-fill" },
  { key: "profile", label: "Profile", href: "/patient/profile", icon: "profile", activeIcon: "profile-fill" },
];
