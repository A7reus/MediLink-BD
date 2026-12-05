import { expect, test, type Page } from "@playwright/test";

// F11 — U09 donor mode (28:6212 / 28:6352 / 28:6558 / 28:6716 / 35:1605) and U10 profile
// (28:6999 / 28:7041 / 28:7427 / 28:7519). Runs on chromium-desktop (1440) and chromium-mobile (390).

const STORE = "medilink-bd-demo";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const isMobile = (page: Page) => (page.viewportSize()?.width ?? 0) < 600;

/** Mutate the persisted demo world (stands in for another portal/tab acting) and reload. */
async function mutate(page: Page, fn: string) {
  await page.evaluate(
    ([key, body]) => {
      const env = JSON.parse(localStorage.getItem(key)!);
      new Function("state", body)(env.state);
      localStorage.setItem(key, JSON.stringify(env));
    },
    [STORE, fn] as const,
  );
  await page.reload();
}

async function world(page: Page) {
  return page.evaluate((key) => JSON.parse(localStorage.getItem(key)!).state, STORE);
}

const screen = (page: Page) => page.getByTestId("screen-patient-donor");
const visible = (page: Page, text: string | RegExp) => page.getByText(text).filter({ visible: true });

test.describe("U09 donor mode", () => {
  test("incoming verified request → accept → facility schedules → withdraw (no penalty)", async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/donor/");
    await expect(screen(page)).toHaveAttribute("data-state", "incoming");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(
      isMobile(page) ? "Donor mode" : "Donor dashboard",
      { useInnerText: true },
    );
    // 28:6212 / 28:6558
    await expect(visible(page, "Red cells · 2 units")).toBeVisible();
    await expect(visible(page, "Savar Health Centre (demo) · ~3 km")).toBeVisible();
    await expect(visible(page, /^Needed by (today|tomorrow), 9:00 pm$/)).toBeVisible();
    await expect(visible(page, "Verified by facility")).toBeVisible();
    await expect(visible(page, "Urgent")).toBeVisible();
    await expect(page.getByRole("switch", { name: "Available to donate" })).toBeChecked();
    if (isMobile(page)) {
      await expect(visible(page, "1 new")).toBeVisible();
      await expect(visible(page, "Volunteer donor · B+ (declared)")).toBeVisible();
      await expect(visible(page, "2 facility-confirmed donations · optional recognition")).toBeVisible();
    } else {
      await expect(page.getByRole("tab", { name: /Verified requests\s*1/ })).toHaveAttribute(
        "aria-selected",
        "true",
      );
      await expect(visible(page, "Before you accept")).toBeVisible();
      await expect(visible(page, "Your privacy")).toBeVisible();
    }

    await page.getByRole("button", { name: "Accept" }).click();
    await expect(screen(page)).toHaveAttribute("data-state", "accepted");
    await expect(
      visible(page, "Accepted · the facility will contact you to schedule screening"),
    ).toBeVisible();
    await expect(
      visible(page, "Accepted · facility will schedule screening. You can withdraw anytime."),
    ).toBeVisible();
    await expect(
      page.getByText("Facility will schedule screening", { exact: true }).filter({ visible: true }),
    ).toBeVisible();
    let w = await world(page);
    const mine = w.responses.find(
      (r: { requestId: string; donorId: string }) => r.requestId === "REQ-2410" && r.donorId === "D02",
    );
    expect(mine.status).toBe("accepted");

    // Facility (institution portal) schedules the screening — same store, another tab.
    await mutate(
      page,
      `const d = new Date(); d.setHours(20, 15, 0, 0);
       for (const r of state.responses) if (r.requestId === "REQ-2410" && r.donorId === "D02") {
         r.status = "scheduled"; r.appointmentAt = d.getTime();
       }`,
    );
    const appt = page.getByTestId("donor-appointment").filter({ visible: true });
    await expect(appt).toContainText(
      isMobile(page) ? "Today 8:15 pm · Savar Health Centre blood bank (demo)" : "Today 8:15 pm",
    );
    if (isMobile(page)) await expect(visible(page, "Your commitment")).toBeVisible();
    else await expect(page.getByRole("tab", { name: /My commitment\s*1/ })).toBeVisible();

    // View request status sheet
    await page.getByRole("button", { name: "View request status" }).click();
    const status = page.getByRole("dialog", { name: "REQ-2410 status" });
    await expect(status).toContainText("1 of 2 units committed");
    await page.keyboard.press("Escape");
    await expect(status).toBeHidden();

    // 35:1605 withdraw confirm
    await page
      .getByRole("button", { name: isMobile(page) ? "Withdraw" : "Withdraw commitment", exact: true })
      .first()
      .click();
    const sheet = page.getByRole("dialog", { name: "Withdraw from REQ-2410?" });
    await expect(sheet).toContainText("That’s okay — there is no penalty.");
    await expect(sheet.getByRole("button", { name: "Keep my commitment" })).toBeFocused();
    await sheet.getByRole("button", { name: "Withdraw commitment" }).click();
    await expect(sheet).toBeHidden();
    await expect(visible(page, "Commitment withdrawn · no penalty")).toBeVisible();
    await expect(screen(page)).toHaveAttribute("data-state", "incoming");
    await expect(visible(page, "No verified requests near you right now")).toBeVisible();
    w = await world(page);
    expect(w.responses.find((r: { id: string }) => r.id === mine.id).status).toBe("withdrawn");
    expect(w.requests.find((r: { id: string }) => r.id === "REQ-2410").events.at(-1).text).toBe(
      "Volunteer #D02 withdrew · matching reopened",
    );
    expect(w.donors.find((d: { id: string }) => d.id === "D02").recognition.points).toBe(120);
    expect(errors).toEqual([]);
  });

  test("decline, availability pause and unverified requests never shown", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/donor/");
    await expect(screen(page)).toHaveAttribute("data-state", "incoming");
    // An unverified B+ request in range is never shown to donors.
    await mutate(
      page,
      `const r = state.requests.find((x) => x.id === "REQ-2410");
       state.requests.unshift({ ...r, id: "REQ-2499", status: "pending_verification", verifiedAt: undefined, notified: 0 });`,
    );
    await expect(visible(page, "Red cells · 2 units")).toHaveCount(1);

    // Request card details expand in place (no navigation), then collapse.
    const details = page.getByRole("button", { name: "Details for REQ-2410" });
    await expect(details).toHaveAttribute("aria-expanded", "false");
    await details.click();
    await expect(details).toHaveAttribute("aria-expanded", "true");
    const panel = page.locator(`#${await details.getAttribute("aria-controls")}`);
    await expect(panel).toContainText("REQ-2410");
    await expect(panel).toContainText("km aerial");
    await expect(panel).toContainText("Your name and phone stay hidden");
    await details.click();
    await expect(panel).toBeHidden();

    const toggle = page.getByRole("switch", { name: "Available to donate" });
    const status = page.getByTestId("availability-status").filter({ visible: true });
    await expect(status).toHaveText("You’re available for verified requests");
    await expect(status).toHaveAttribute("aria-live", "polite");
    await toggle.click();
    await expect(toggle).not.toBeChecked();
    await expect(status).toHaveText("Paused · you won’t receive requests");
    await expect(visible(page, "You’re paused")).toBeVisible();
    await expect(page.getByRole("button", { name: "Accept" })).toHaveCount(0);
    await toggle.click();
    await expect(visible(page, "Red cells · 2 units")).toBeVisible();

    await page.getByRole("button", { name: "Decline" }).click();
    await expect(visible(page, "Declined · no penalty")).toBeVisible();
    await expect(visible(page, "No verified requests near you right now")).toBeVisible();
    const w = await world(page);
    expect(w.donors.find((d: { id: string }) => d.id === "D02").available).toBe(true);
    expect(errors).toEqual([]);
  });
});

test.describe("U10 profile", () => {
  test("shows profile, recognition, shortcuts, privacy and language from the store", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/profile/");
    const root = page.getByTestId("screen-patient-profile");
    await expect(root).toBeVisible();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Profile", { useInnerText: true });

    if (isMobile(page)) {
      // 28:6999
      await expect(visible(page, "Rahim A. (demo profile)")).toBeVisible();
      await expect(visible(page, "Savar, Dhaka · English")).toBeVisible();
      await expect(page.getByTestId("recognition-points")).toHaveText("120 points");
      await expect(visible(page, "Confirmed 2 Feb 2026")).toBeVisible();
      await expect(visible(page, "3 more to go")).toBeVisible();
      await expect(page.getByRole("link", { name: /Donor dashboard\s*Available · B\+/ })).toHaveAttribute(
        "href",
        "/patient/donor/",
      );
      await page.getByRole("button", { name: "View certificate (demo)" }).click();
      await expect(page.getByRole("dialog", { name: "Certificate of appreciation (demo)" })).toContainText(
        "Thank you, Volunteer #D02",
      );
      await page.keyboard.press("Escape");
    } else {
      // 28:7427 via the section nav
      await page
        .getByRole("navigation", { name: "Profile sections" })
        .getByRole("button", { name: "Recognition" })
        .click();
      await expect(page).toHaveURL(/section=recognition/);
      await expect(page.getByRole("heading", { level: 1 })).toHaveText("Recognition", { useInnerText: true });
      await expect(visible(page, "Non-redeemable · no cash, discounts or priority")).toBeVisible();
      await expect(visible(page, "Savar Health Centre · 2 Feb 2026")).toBeVisible();
      await expect(visible(page, "Thank you, Volunteer #D02")).toBeVisible();
    }

    const pub = page.getByRole("switch", { name: /Show my recognition/ });
    await expect(pub).not.toBeChecked();
    await pub.click();
    await expect(pub).toBeChecked();
    expect((await world(page)).profile.privacy.publicRecognition).toBe(true);

    // Volunteer toggle is the donor opt-in (shared with U09 / home).
    await page.getByRole("switch", { name: /Volunteer blood donor/ }).click();
    expect((await world(page)).donors.find((d: { id: string }) => d.id === "D02").optedIn).toBe(false);
    await page.goto("/patient/donor/");
    await expect(screen(page)).toHaveAttribute("data-state", "opted-out");
    await page
      .getByRole("button", { name: "Join as a volunteer donor" })
      .filter({ visible: true })
      .first()
      .click();
    await expect(screen(page)).toHaveAttribute("data-state", "incoming");
    expect(errors).toEqual([]);
  });

  test("edit profile and switch language", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(isMobile(page) ? "/patient/profile/" : "/patient/profile/");
    await expect(page.getByTestId("screen-patient-profile")).toBeVisible();
    await page.getByRole("button", { name: "Edit" }).filter({ visible: true }).click();
    const sheet = page.getByRole("dialog", { name: "Edit profile" });
    await sheet.getByLabel("Name").fill("");
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await expect(sheet.getByText("Enter your name.")).toBeVisible();
    await sheet.getByLabel("Name").fill("Karim B.");
    await sheet.getByRole("button", { name: "Save changes" }).click();
    await expect(sheet).toBeHidden();
    await expect(visible(page, "Profile updated")).toBeVisible();
    expect((await world(page)).profile).toMatchObject({ name: "Karim B.", initials: "KB" });

    if (!isMobile(page))
      await page
        .getByRole("navigation", { name: "Profile sections" })
        .getByRole("button", { name: "Language" })
        .click();
    await page
      .getByRole("button", { name: "Language: English. Switch to Bangla" })
      .filter({ visible: true })
      .first()
      .click();
    await expect(page.locator("html")).toHaveAttribute("lang", "bn");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(isMobile(page) ? "প্রোফাইল" : "ভাষা", {
      useInnerText: true,
    });
    expect(errors).toEqual([]);
  });

  test("reset demo data restores the seeded world for every portal", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/donor/");
    await page.getByRole("button", { name: "Decline" }).click();
    await expect(visible(page, "No verified requests near you right now")).toBeVisible();
    // Other portals' changes (pharmacy plan, a patient order) are part of the same world.
    await mutate(
      page,
      `state.account.plan = "pro"; state.profile.privacy.publicRecognition = true;
       state.orders.unshift({ ...state.orders[0], id: "ML-ORD-9999" });`,
    );
    await page.goto(isMobile(page) ? "/patient/profile/" : "/patient/profile/?section=recognition");
    await expect(page.getByTestId("screen-patient-profile")).toBeVisible();

    if (isMobile(page)) {
      await page
        .getByRole("button", { name: /Reset demo data\s*Clears orders, requests and history/ })
        .click();
      const sheet = page.getByRole("dialog", { name: "Reset demo data?" });
      await expect(sheet).toContainText("restores the seeded data. It can’t be undone.");
      await expect(sheet.getByRole("button", { name: "Keep my demo data" })).toBeFocused();
      await sheet.getByRole("button", { name: "Keep my demo data" }).click();
      await expect(sheet).toBeHidden();
      expect((await world(page)).account.plan).toBe("pro");
      await page.getByRole("button", { name: /Reset demo data\s*Clears orders/ }).click();
      await sheet.getByRole("button", { name: "Reset demo data" }).click();
    } else {
      await page.getByRole("button", { name: "Reset demo data" }).click();
      const dialog = page.getByRole("alertdialog", { name: "Reset demo data?" });
      await expect(dialog.getByRole("button", { name: "Cancel" })).toBeFocused();
      await dialog.getByRole("button", { name: "Reset demo data" }).click();
      await expect(dialog).toBeHidden();
    }
    await expect(visible(page, "Demo data reset to the seeded state")).toBeVisible();
    const w = await world(page);
    expect(w.account.plan).toBe("free");
    expect(w.profile.privacy.publicRecognition).toBe(false);
    expect(w.orders.some((o: { id: string }) => o.id === "ML-ORD-9999")).toBe(false);
    expect(
      w.responses.some(
        (r: { requestId: string; donorId: string }) => r.requestId === "REQ-2410" && r.donorId === "D02",
      ),
    ).toBe(false);
    await expect(page.getByRole("switch", { name: /Show my recognition/ })).not.toBeChecked();

    await page.goto("/patient/donor/");
    await expect(visible(page, "Red cells · 2 units")).toBeVisible();
    expect(errors).toEqual([]);
  });
});
