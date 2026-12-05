import { expect, test, type Page } from "@playwright/test";

// F03 — portal shells, role switcher and EN/BN localisation. Runs on chromium-desktop
// (1440×1024) and chromium-mobile (390×844); a few checks pin their own viewport.

/** h1 per route; a pair is [mobile < 600, web 1440] where Figma's headings differ (F04). */
/** Screens with a sticky bottom action that hides the mobile tab bar (as in Figma). */
const HIDES_TAB_BAR = new Set(["pharmacy", "blood-request"]);
const PATIENT_ROUTES: Array<[path: string, screen: string, h1: string | [mobile: string, web: string]]> = [
  [
    "/patient/",
    "home",
    ["Find medicine in stock near you", "Find the exact medicine and quantity in stock near you."],
  ],
  ["/patient/medicines/", "medicines", ["Find a medicine", "Find a medicine near you"]],
  // U03 without a medicine reopens the last recent search (F05).
  ["/patient/results/", "results", "Results"],
  ["/patient/pharmacy/?id=ph-riverside", "pharmacy", ["Pharmacy", "Riverside Pharmacy"]],
  ["/patient/checkout/", "checkout", "Checkout"],
  ["/patient/orders/", "orders", "Orders"],
  ["/patient/blood/request/", "blood-request", "Request blood"],
  ["/patient/blood/match/?id=REQ-2412", "blood-match", "Donor matching"],
  ["/patient/donor/", "donor", ["Donor mode", "Donor dashboard"]],
  ["/patient/profile/", "profile", "Profile"],
];

const STAFF_ROUTES: Array<
  [path: string, portal: "pharmacy" | "institution", screen: string, h1: string, nav?: string]
> = [
  ["/pharmacy/", "pharmacy", "dashboard", "Dashboard"],
  ["/pharmacy/pos/", "pharmacy", "pos", "POS terminal"],
  ["/pharmacy/inventory/", "pharmacy", "inventory", "Inventory"],
  ["/pharmacy/orders/", "pharmacy", "orders", "Online orders"],
  ["/pharmacy/procurement/", "pharmacy", "procurement", "Procurement"],
  ["/pharmacy/analytics/", "pharmacy", "analytics", "Analytics & plan"],
  ["/institution/", "institution", "dashboard", "Dashboard"],
  ["/institution/inventory/", "institution", "inventory", "Blood inventory"],
  ["/institution/requests/", "institution", "requests", "Request management", "Requests"],
];

/** Collects uncaught errors and console errors (incl. hydration mismatches) for the test. */
function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;

async function switchRole(page: Page, from: string, to: string) {
  const width = page.viewportSize()?.width ?? 0;
  const staff = from !== "Patient";
  if (!staff && width >= 1024) {
    await page.getByRole("navigation", { name: "Demo role" }).getByRole("link", { name: to }).click();
    return;
  }
  if (staff && width < 600) await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("button", { name: `Demo role: ${from}. Switch role` }).click();
  await page.getByRole("link", { name: to, exact: true }).click();
}

test.describe("direct load of every route", () => {
  for (const [path, screen, h1] of PATIENT_ROUTES) {
    test(`patient ${path}`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(path);
      const expected = typeof h1 === "string" ? h1 : h1[isMobile(page) ? 0 : 1];
      // innerText: responsive headings keep the other breakpoint's copy in a display:none span.
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(expected, { useInnerText: true });
      await expect(page.getByTestId(`screen-patient-${screen}`)).toBeVisible();
      await expect(page.getByTestId("portal-patient")).toBeVisible();
      if (isMobile(page) && HIDES_TAB_BAR.has(screen)) {
        await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
      } else if (isMobile(page)) {
        const tabBar = page.getByRole("navigation", { name: "Primary" });
        await expect(tabBar).toBeVisible();
        await expect(tabBar.getByRole("link")).toHaveCount(5);
        await expect(page.getByTestId("web-header")).toBeHidden();
      } else {
        await expect(page.getByTestId("web-header")).toBeVisible();
        await expect(page.getByTestId("demo-role-switcher")).toBeVisible();
      }
      expect(errors).toEqual([]);
    });
  }

  for (const [path, portal, screen, h1, nav] of STAFF_ROUTES) {
    test(`${portal} ${path}`, async ({ page }) => {
      const errors = watchErrors(page);
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(h1);
      await expect(page.getByTestId(`screen-${portal}-${screen}`)).toBeVisible();
      await expect(page.locator(`[data-shell="${portal}"]`)).toHaveAttribute("data-density", "compact");
      const sidebar = page.getByRole("complementary", { name: /navigation$/ });
      if (isMobile(page)) {
        await expect(sidebar).toBeHidden();
        await expect(page.getByRole("button", { name: "Open navigation" })).toBeVisible();
      } else {
        await expect(sidebar).toBeVisible();
        // P02 POS (24:83) keeps the 64px icon rail at every desktop width.
        expect((await sidebar.boundingBox())?.width).toBe(path === "/pharmacy/pos/" ? 64 : 232);
        await expect(sidebar.getByRole("link", { name: new RegExp(`^${nav ?? h1}`) })).toHaveAttribute(
          "aria-current",
          "page",
        );
      }
      expect(errors).toEqual([]);
    });
  }
});

test.describe("navigation", () => {
  test("patient: tab bar / header moves between screens and focuses main", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/");
    const nav = page.getByRole("navigation", { name: "Primary" }).first();
    await nav.getByRole("link", { name: "Orders" }).click();
    await expect(page).toHaveURL(/\/patient\/orders\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Orders");
    await expect(nav.getByRole("link", { name: "Orders" })).toHaveAttribute("aria-current", "page");
    await expect(page.locator("#main")).toBeFocused({ timeout: 15_000 });
    await expect(page.getByTestId("route-announcer")).toHaveText(/^Orders( · MediLink BD)?$/, {
      timeout: 15_000,
    });
    await nav.getByRole("link", { name: "Blood" }).click();
    await expect(page).toHaveURL(/\/patient\/blood\/request\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Request blood");
    expect(errors).toEqual([]);
  });

  test("patient: donor mode is reachable and lives under Blood", async ({ page }) => {
    await page.goto("/patient/profile/");
    if (isMobile(page)) {
      await page.goto("/patient/donor/");
      await expect(
        page.getByRole("navigation", { name: "Primary" }).getByRole("link", { name: "Blood" }),
      ).toHaveAttribute("aria-current", "page");
    } else {
      await page.getByRole("link", { name: "Donor mode" }).click();
      await expect(page.getByRole("link", { name: "Donor mode" })).toHaveAttribute("aria-current", "page");
    }
    await expect(page).toHaveURL(/\/patient\/donor\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      isMobile(page) ? "Donor mode" : "Donor dashboard",
      { useInnerText: true },
    );
  });

  test("staff: sidebar (or drawer) navigation updates the top-bar title", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/pharmacy/");
    if (isMobile(page)) await page.getByRole("button", { name: "Open navigation" }).click();
    await page.getByRole("link", { name: "Inventory", exact: true }).click();
    await expect(page).toHaveURL(/\/pharmacy\/inventory\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Inventory");
    await expect(page.getByRole("dialog")).toBeHidden();
    await expect(page.getByTestId("screen-pharmacy-inventory")).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("staff: online orders badge reflects active orders", async ({ page }) => {
    await page.goto("/pharmacy/");
    if (isMobile(page)) await page.getByRole("button", { name: "Open navigation" }).click();
    await expect(page.getByRole("link", { name: /^Online orders \(\d+\)$/ })).toBeVisible();
  });
});

test.describe("demo role switcher", () => {
  test("patient → pharmacy → patient returns to the last patient route", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/orders/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Orders");
    await switchRole(page, "Patient", "Pharmacy");
    await expect(page).toHaveURL(/\/pharmacy\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Dashboard");
    await switchRole(page, "Pharmacy", "Patient");
    await expect(page).toHaveURL(/\/patient\/orders\/$/);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Orders");
    expect(errors).toEqual([]);
  });
});

test.describe("language", () => {
  test("switching to বাং sets lang=bn, translates the shell and persists", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/medicines/");
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
    if (isMobile(page)) {
      // Mobile screens carry the language control in their own app bar (F04/F11); persist via the store.
      await page.evaluate(() => {
        const key = "medilink-bd-demo";
        const env = JSON.parse(localStorage.getItem(key)!);
        env.state.profile.locale = "bn";
        localStorage.setItem(key, JSON.stringify(env));
      });
      await page.reload();
    } else {
      await page.getByRole("button", { name: "Language: English. Switch to Bangla" }).click();
    }
    await expect(page.locator("html")).toHaveAttribute("lang", "bn");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      isMobile(page) ? "ওষুধ খুঁজুন" : "কাছে ওষুধ খুঁজুন",
    );
    const nav = page.getByRole("navigation", { name: "প্রধান" }).first();
    await expect(nav.getByRole("link", { name: "ওষুধ" })).toHaveAttribute("aria-current", "page");

    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "bn");
    await expect(
      page.getByRole("navigation", { name: "প্রধান" }).first().getByRole("link", { name: "রক্ত" }),
    ).toBeVisible();

    // Staff chrome follows the same persisted locale.
    await page.goto("/pharmacy/orders/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("অনলাইন অর্ডার");
    expect(errors).toEqual([]);
  });
});

test.describe("accessibility", () => {
  test("skip link is first and moves focus to main", async ({ page }) => {
    await page.goto("/patient/");
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to main content" });
    await expect(skip).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.locator("#main")).toBeFocused();
  });

  test("initial load does not steal focus", async ({ page }) => {
    await page.goto("/pharmacy/");
    await expect(page.locator("#main")).not.toBeFocused();
  });
});

test.describe("breakpoints", () => {
  test("768: tablet drawer opens and closes with Escape", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium-desktop", "viewport pinned; run once");
    await page.setViewportSize({ width: 768, height: 1024 });
    const errors = watchErrors(page);
    await page.goto("/patient/");
    await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
    const menu = page.getByRole("button", { name: "Open navigation" });
    await menu.click();
    const drawer = page.getByRole("dialog", { name: "Navigation" });
    await expect(drawer).toBeVisible();
    await expect(drawer.getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
    await expect(drawer.getByRole("button", { name: "Demo role: Patient. Switch role" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(drawer).toBeHidden();
    await expect(menu).toBeFocused();
    await menu.click();
    await page.getByRole("dialog").getByRole("link", { name: "Medicines" }).click();
    await expect(page).toHaveURL(/\/patient\/medicines\/$/);
    await expect(page.getByRole("dialog")).toBeHidden();
    expect(errors).toEqual([]);
  });

  test("1024: staff sidebar collapses to the icon rail", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium-desktop", "viewport pinned; run once");
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto("/pharmacy/pos/");
    const rail = page.getByRole("complementary", { name: "Pharmacy navigation" });
    await expect(rail).toBeVisible();
    expect((await rail.boundingBox())?.width).toBe(64);
    await expect(rail.getByRole("link", { name: "POS terminal" })).toHaveAttribute("aria-current", "page");
    await expect(page.getByRole("button", { name: "Open navigation" })).toBeHidden();
    await rail.getByRole("link", { name: "Inventory" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Inventory");
  });

  test("staff help panel opens as a dialog", async ({ page }, info) => {
    test.skip(info.project.name !== "chromium-desktop", "desktop sidebar only");
    await page.goto("/institution/");
    await page.getByRole("button", { name: "Help & demo info" }).click();
    const dialog = page.getByRole("dialog", { name: "Help & demo info" });
    await expect(dialog).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(dialog).toBeHidden();
  });
});
