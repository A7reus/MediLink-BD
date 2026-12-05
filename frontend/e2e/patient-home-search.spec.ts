import { expect, test, type Page } from "@playwright/test";

// F04 — U01 patient home (18:271 / 19:312 / 34:3672) and U02 medicine search
// (28:1220 / 28:1386 / 28:2808 / 34:615 / 34:3445). Runs on chromium-desktop (1440) and
// chromium-mobile (390).

const STORE = "medilink-bd-demo";
const TYPO = "/patient/medicines/?q=paracitamol%20500";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;

/** The quantity validation message (Next's route announcer is also role="alert"). */
const qtyError = (page: Page) => page.getByRole("alert").filter({ hasText: /Enter a quantity/ });

/** The visible "Search pharmacies" CTA (sticky bar < 1024, inline ≥ 1024). */
const cta = (page: Page) => page.getByRole("button", { name: "Search pharmacies" });

async function setLocale(page: Page, locale: "en" | "bn") {
  await page.evaluate(
    ([key, loc]) => {
      const env = JSON.parse(localStorage.getItem(key)!);
      env.state.profile.locale = loc;
      localStorage.setItem(key, JSON.stringify(env));
    },
    [STORE, locale] as const,
  );
  await page.reload();
}

async function profile(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state.profile, STORE);
}

test.describe("U01 home", () => {
  test("shows profile, live nearby stock and shortcuts from the store", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/");
    const home = page.getByTestId("screen-patient-home");
    await expect(home).toBeVisible();
    await expect(
      home.getByText(/^Good (morning|afternoon|evening), Rahim/).filter({ visible: true }),
    ).toBeVisible();

    if (isMobile(page)) {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Find medicine in stock near you", {
        useInnerText: true,
      });
      await expect(page.getByTestId("sync-ph-greenfield")).toHaveText("Stock synced 2 min ago (demo)");
      await expect(page.getByTestId("sync-ph-central")).toHaveText("Stock last synced 26 h ago");
      await expect(home.getByRole("heading", { name: "In stock near Savar" })).toBeVisible();
      await expect(home.getByRole("link", { name: /Request blood/ })).toHaveAttribute(
        "href",
        "/patient/blood/request/",
      );
      await expect(home.getByRole("link", { name: /Donor mode/ }).first()).toHaveAttribute(
        "href",
        "/patient/donor/",
      );
    } else {
      await expect(page.getByRole("heading", { level: 1 })).toHaveText(
        "Find the exact medicine and quantity in stock near you.",
        { useInnerText: true },
      );
      await expect(page.getByTestId("sync-web-ph-greenfield")).toHaveText("Stock synced 2 min ago (demo)");
      await expect(page.getByTestId("sync-web-ph-central")).toHaveText(
        "Last synced 26 h ago — may be outdated",
      );
      await expect(page.getByTestId("sync-web-ph-riverside")).toHaveText(
        "Synced 5 min ago · courier eligible",
      );
      await expect(home.getByRole("heading", { name: "Nearby pharmacies in Savar" })).toBeVisible();
      await expect(home.getByRole("heading", { name: "Shortcuts — in stock near Savar" })).toBeVisible();
      await expect(home.getByRole("link", { name: "Request blood", exact: true })).toHaveAttribute(
        "href",
        "/patient/blood/request/",
      );
    }
    const ors = home.getByRole("link", { name: /ORS sachet/ });
    await expect(ors).toContainText("6 pharmacies");
    await expect(home.getByRole("link", { name: /Amlodipine 5 mg/ })).toContainText("prescription");
    expect(errors).toEqual([]);
  });

  test("search entry keeps the typed text on U02", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/");
    if (isMobile(page)) {
      const box = page.getByRole("searchbox", { name: "Search medicines" });
      await box.fill("cetirizine");
      await box.press("Enter");
    } else {
      const form = page.getByTestId("screen-patient-home").getByRole("search");
      await form.getByRole("searchbox").fill("cetirizine");
      await form.getByRole("textbox", { name: "Quantity" }).fill("30");
      await form.getByRole("button", { name: "Search", exact: true }).click();
    }
    await expect(page).toHaveURL(/\/patient\/medicines\/\?q=cetirizine/);
    await expect(page.getByTestId("screen-patient-medicines")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Search medicines" })).toHaveValue("cetirizine");
    await expect(page.getByRole("option", { name: /Cetirizine 10 mg/ })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("recent chip opens U02 prefilled with product and quantity", async ({ page }) => {
    await page.goto("/patient/");
    await page
      .getByRole("list", { name: "Recent" })
      .getByRole("button", { name: /^Paracetamol 500 mg/ })
      .click();
    await expect(page).toHaveURL(/\/patient\/medicines\/\?q=Paracetamol/);
    await expect(page.getByRole("option", { name: /Paracetamol 500 mg · Tablet/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByRole("spinbutton", { name: /Quantity of Paracetamol 500 mg/ })).toHaveValue("20");
  });

  test("location picker updates the profile area across home, header and search", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/");
    await page
      .getByRole("button", { name: /Deliver \/ search near|Change location/ })
      .filter({ visible: true })
      .first()
      .click();
    const sheet = page.getByTestId("location-sheet");
    await expect(sheet).toBeVisible();
    await sheet.getByRole("radio", { name: "Ashulia, Dhaka" }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByTestId("patient-announcer")).toHaveText("Search area set to Ashulia, Dhaka");
    await expect(
      page.getByRole("heading", {
        name: isMobile(page) ? "In stock near Ashulia" : "Shortcuts — in stock near Ashulia",
      }),
    ).toBeVisible();
    expect((await profile(page)).area).toBe("Ashulia, Dhaka");

    await page.goto(TYPO);
    await expect(
      page
        .getByRole("button", { name: /Ashulia, Dhaka/ })
        .filter({ visible: true })
        .first(),
    ).toBeVisible();
    await page
      .getByRole("button", { name: /Ashulia, Dhaka/ })
      .filter({ visible: true })
      .first()
      .click();
    await page
      .getByTestId("location-sheet")
      .getByRole("button", { name: "Use my current location (demo)" })
      .click();
    expect((await profile(page)).area).toBe("Savar, Dhaka");
    expect(errors).toEqual([]);
  });

  test("a stock update saved in another portal tab refreshes the sync age live", async ({
    page,
    context,
  }) => {
    await page.goto("/patient/");
    const sync = page.getByTestId(isMobile(page) ? "sync-ph-central" : "sync-web-ph-central");
    await expect(sync).toContainText("26 h ago");

    // Pharmacy portal (second tab) saves a stock count for Central Care.
    const pharmacy = await context.newPage();
    await pharmacy.goto("/pharmacy/inventory/");
    await pharmacy.evaluate((key) => {
      const env = JSON.parse(localStorage.getItem(key)!);
      const batch = env.state.batches.find((b: { pharmacyId: string }) => b.pharmacyId === "ph-central");
      batch.updatedAt = Date.now();
      localStorage.setItem(key, JSON.stringify(env));
    }, STORE);

    await expect(sync).toHaveText(/^Stock synced just now \(demo\)$/);
    await pharmacy.close();
  });
});

test.describe("U02 search", () => {
  test("typo shows the labelled spelling suggestion and selects the exact strength (28:1220)", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(TYPO);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      isMobile(page) ? "Find a medicine" : "Find a medicine near you",
    );
    const list = page.getByRole("listbox", { name: "Medicine suggestions" });
    await expect(list.getByRole("option")).toHaveCount(4);
    await expect(list.getByRole("option").first()).toContainText("Showing results for “paracetamol”");
    await expect(list.getByRole("option").first()).toContainText("You typed “paracitamol”");
    await expect(list.getByRole("option", { name: /Paracetamol 500 mg · Tablet/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByTestId("search-live")).toContainText("3 suggestions");
    await expect(list.getByRole("option").first()).toContainText("AI matching (demo)");
    await expect(page.getByRole("spinbutton", { name: /Quantity of Paracetamol 500 mg/ })).toHaveValue("20");
    await expect(
      page.getByText(
        isMobile(page)
          ? "20 tablets = 2 strips. Pharmacies are matched on the full quantity."
          : "20 tablets = 2 strips. Matched on the full quantity.",
      ),
    ).toBeVisible();
    if (isMobile(page)) {
      await expect(page.getByTestId("search-summary")).toHaveText("Paracetamol 500 mg · 20 tablets · 5 km");
      await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
    } else {
      await expect(
        page.getByText("Paracetamol 500 mg · Tablet · 20 tablets · within 5 km of Savar"),
      ).toBeVisible();
      await expect(page.getByTestId("search-preview")).toHaveText(
        "Preview near Savar: 1 pharmacy has all 20 within 20 km; 1 partial within 5 km.",
      );
    }
    await expect(cta(page)).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test("keyboard: arrows move, Enter selects, Escape closes", async ({ page }) => {
    await page.goto("/patient/medicines/");
    const box = page.getByRole("combobox", { name: "Search medicines" });
    await box.fill("paracetamol");
    const list = page.getByRole("listbox", { name: "Medicine suggestions" });
    await expect(list.getByRole("option")).toHaveCount(3);
    await expect(cta(page)).toBeDisabled();
    await box.press("ArrowDown");
    await box.press("ArrowDown");
    const second = list.getByRole("option").nth(1);
    await expect(box).toHaveAttribute("aria-activedescendant", (await second.getAttribute("id"))!);
    await box.press("Enter");
    await expect(second).toHaveAttribute("aria-selected", "true");
    await expect(page.getByTestId("screen-patient-medicines")).toContainText("Paracetamol 665 mg");
    await box.press("Escape");
    await expect(list).toBeHidden();
    await expect(box).toHaveAttribute("aria-expanded", "false");
  });

  test("invalid quantity disables the search (28:1386) — via typing and via ?qty=0", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`${TYPO}&qty=0`);
    const qty = page.getByRole("spinbutton", { name: /Quantity of Paracetamol 500 mg/ });
    await expect(qty).toHaveValue("0");
    await expect(qtyError(page)).toHaveText("Enter a quantity of at least 1 tablet.");
    await expect(qty).toHaveAttribute("aria-invalid", "true");
    await expect(cta(page)).toBeDisabled();
    if (isMobile(page))
      await expect(page.getByTestId("search-summary")).toHaveText("Fix the quantity to search");

    await qty.fill("30");
    await qty.blur();
    await expect(qtyError(page)).toHaveCount(0);
    await expect(cta(page)).toBeEnabled();

    await qty.fill("0");
    await qty.blur();
    await expect(qtyError(page)).toHaveText("Enter a quantity of at least 1 tablet.");
    await expect(cta(page)).toBeDisabled();
    await page.getByRole("button", { name: "Increase quantity" }).click();
    await expect(qty).toHaveValue("1");
    await expect(cta(page)).toBeEnabled();
    expect(errors).toEqual([]);
  });

  test("CTA sends variant, quantity in sale units and radius; the search is remembered", async ({ page }) => {
    await page.goto("/patient/medicines/?q=cetirizine%2010");
    await expect(page.getByRole("option", { name: /Cetirizine 10 mg/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    // Count in strips: 3 strips of 10 → qty=30 tablets.
    await page.getByRole("radio", { name: "Strips" }).click();
    await page.getByRole("button", { name: "Increase quantity" }).click();
    const slider = page.getByRole("slider", { name: "Search radius" });
    await slider.focus();
    await slider.press("ArrowRight");
    await expect(slider).toHaveAttribute("aria-valuetext", "10 km");
    await cta(page).click();
    await expect(page).toHaveURL(/\/patient\/results\/\?variant=cetirizine-10&qty=30&radius=10$/);
    const p = await profile(page);
    expect(p.recentSearches[0]).toBe("Cetirizine 10 mg");
    expect(p.recentDetails["cetirizine 10 mg"]).toMatchObject({ variantId: "cetirizine-10", qty: 30 });
  });

  test("no match offers spelling and a wider radius, never a substitute (34:3445)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/medicines/?q=paraxyz");
    await expect(page.getByRole("heading", { name: "No medicine matches “paraxyz”" })).toBeVisible();
    await expect(page.getByTestId("search-live")).toContainText("No medicine matches “paraxyz”");
    if (isMobile(page)) await expect(page.getByRole("navigation", { name: "Primary" })).toBeVisible();
    await page.getByRole("button", { name: "Search 20 km" }).click();
    await expect(page.getByRole("button", { name: "Search 20 km" })).toHaveCount(0);
    await expect(page.getByTestId("search-live")).toContainText("Search radius set to 20 km");
    await expect(page).toHaveURL(/radius=20/);

    await page.getByRole("button", { name: "Edit search" }).click();
    await expect(page.getByRole("combobox", { name: "Search medicines" })).toBeFocused();

    await page.getByRole("button", { name: /^Paracetamol Spelling suggestion/ }).click();
    await expect(page.getByRole("combobox", { name: "Search medicines" })).toHaveValue("Paracetamol");
    await expect(page.getByRole("listbox", { name: "Medicine suggestions" }).getByRole("option")).toHaveCount(
      3,
    );
    await expect(page.getByTestId("screen-patient-medicines")).not.toContainText(/try .* instead/i);
    expect(errors).toEqual([]);
  });

  test("Bangla: copy, digits and units are localised (34:615)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(TYPO);
    await setLocale(page, "bn");
    await expect(page.locator("html")).toHaveAttribute("lang", "bn");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      isMobile(page) ? "ওষুধ খুঁজুন" : "কাছে ওষুধ খুঁজুন",
    );
    await expect(page.getByRole("option", { name: /প্যারাসিটামল ৫০০ মি.গ্রা. · ট্যাবলেট/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
    await expect(page.getByRole("spinbutton", { name: /প্যারাসিটামল ৫০০ মি.গ্রা./ })).toHaveValue("২০");
    await expect(page.getByRole("button", { name: "ফার্মেসি খুঁজুন" })).toBeEnabled();
    if (isMobile(page))
      await expect(page.getByTestId("search-summary")).toHaveText(
        "প্যারাসিটামল ৫০০ মি.গ্রা. · ২০টি ট্যাবলেট · ৫ কিমি",
      );
    expect(errors).toEqual([]);
  });

  test("simulated barcode scan selects the demo product", async ({ page }) => {
    await page.goto("/patient/medicines/");
    await page.getByRole("button", { name: "Scan barcode (demo)" }).click();
    await expect(page.getByRole("combobox", { name: "Search medicines" })).toHaveValue("Paracetamol 500 mg");
    await expect(page.getByRole("option", { name: /Paracetamol 500 mg · Tablet/ })).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
