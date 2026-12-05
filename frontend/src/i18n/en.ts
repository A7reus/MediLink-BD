/**
 * English UI strings — the source of truth for message keys.
 *
 * Keys are flat, dot-namespaced by area (`shell.*`, `nav.*`, `staff.*`, `page.*`, then one
 * namespace per feature, e.g. `home.*`, `search.*`). Every key here must also exist in `bn.ts`
 * (enforced by its type and by `i18n.test.ts`). Placeholders use `{name}` and are filled by
 * `t("key", { name })`. Copy must match the Figma frames exactly.
 */
export const en = {
  // ---------------------------------------------------------------- shell
  "shell.skipToMain": "Skip to main content",
  "shell.demoData": "DEMO DATA",
  "shell.demoRole": "Demo role",
  "shell.demoChip": "Demo · {role}",
  "shell.switchRole": "Demo role: {role}. Switch role",
  "shell.openNavigation": "Open navigation",
  "shell.navigation": "Navigation",
  "shell.close": "Close",
  "shell.back": "Back",
  "shell.notifications": "Notifications",
  "shell.language": "Language",
  "shell.languageSwitch": "Language: English. Switch to Bangla",
  "shell.home": "MediLink BD home",
  "shell.primaryNav": "Primary",
  "shell.searchMedicines": "Search medicines",
  "shell.locationLabel": "Deliver / search near",
  "shell.changeLocation": "Change location",
  "shell.ok": "OK",

  // ---------------------------------------------------------------- roles
  "role.patient": "Patient",
  "role.pharmacy": "Pharmacy",
  "role.institution": "Institution",

  // ---------------------------------------------------------------- patient navigation
  "nav.home": "Home",
  "nav.medicines": "Medicines",
  "nav.blood": "Blood",
  "nav.orders": "Orders",
  "nav.profile": "Profile",
  "nav.donorMode": "Donor mode",

  // ---------------------------------------------------------------- staff shell
  "staff.navigation": "{portal} navigation",
  "staff.sectionOperations": "Operations",
  "staff.sectionBloodNetwork": "Blood network",
  "staff.dashboard": "Dashboard",
  "staff.pos": "POS terminal",
  "staff.inventory": "Inventory",
  "staff.onlineOrders": "Online orders",
  "staff.procurement": "Procurement",
  "staff.analytics": "Analytics & plan",
  "staff.bloodInventory": "Blood inventory",
  "staff.requests": "Requests",
  "staff.settings": "Settings",
  "staff.help": "Help & demo info",
  "staff.switchSite": "{name}, {detail}. Switch site",
  "staff.stockSynced": "Stock synced",
  "staff.syncedDetail": "2 min ago · demo",
  "staff.planFree": "Free plan",
  "staff.planPro": "Pro plan",
  "staff.planService": "Service plan",
  "staff.institutionDetail": "Blood bank · Verified (demo)",
  "staff.ownerRole": "Owner · demo",
  "staff.officerRole": "Blood bank officer · demo",
  "staff.searchPharmacy": "Search medicine, batch, order ID",
  "staff.searchInstitution": "Search request ID, group",
  "staff.helpTitle": "Help & demo info",
  "staff.helpBody":
    "This is a demo. Pharmacies, stock, orders and people are simulated and shared across all three portals. Use the demo role switcher to see each side; your changes stay in this browser.",
  "staff.settingsTitle": "Settings",
  "staff.settingsBody":
    "Account and branch settings are not part of this demo. The subscription plan is managed under Analytics & plan.",

  // ---------------------------------------------------------------- page titles
  "page.patient.home": "Home",
  "page.patient.medicines": "Find medicine",
  "page.patient.results": "Pharmacies near you",
  "page.patient.pharmacy": "Pharmacy details",
  "page.patient.checkout": "Checkout",
  "page.patient.orders": "Orders",
  "page.patient.bloodRequest": "Request blood",
  "page.patient.bloodMatch": "Donor matching",
  "page.patient.donor": "Donor mode",
  "page.patient.profile": "Profile",

  // ---------------------------------------------------------------- placeholder screens
  "screen.inProgressTitle": "Screen in progress",
  "screen.inProgressBody":
    "This screen is being prepared. Use the navigation to explore the rest of the demo.",
} as const;

export type MessageKey = keyof typeof en;
export type Messages = Record<MessageKey, string>;
