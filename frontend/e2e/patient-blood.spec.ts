import { expect, test, type Page } from "@playwright/test";

// F10 — U07 request blood (28:5690 / 28:5740 / 28:6007 / 34:785 / 35:1453) and U08 request
// matching (22:745 … 22:1283, 35:1524, 35:1589, web 23:749 / 23:981 / 23:1227 / 23:1444).
// Institution verification / confirmation (I03, built later) is simulated by writing the shared
// store in localStorage and firing a storage event, exactly like another tab would.

const STORE = "medilink-bd-demo";

function watchErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  return errors;
}

const isWeb = (page: Page) => (page.viewportSize()?.width ?? 0) >= 1024;
const screen = (page: Page) => page.getByTestId("screen-patient-blood-match");
const expectStage = (page: Page, stage: string, timeout = 5_000) =>
  expect(screen(page)).toHaveAttribute("data-stage", stage, { timeout });

type Facility = "verify" | "accept-D01" | "confirm-D01" | "fulfil" | "reject";

/** Applies an institution-side change to the shared store, as the I03 portal (another tab) would. */
async function facility(page: Page, id: string, kind: Facility) {
  await page.evaluate(
    ([K, id, kind]) => {
      const env = JSON.parse(localStorage.getItem(K)!);
      const s = env.state;
      const now = Date.now();
      const r = s.requests.find((x: { id: string }) => x.id === id);
      if (kind === "verify") {
        // Same rule as the domain: opted-in, available, same group, past the 120-day demo donation
        // interval, within radius of the home facility.
        const rested = (last?: string) =>
          !last || s.seededAt - Date.parse(`${last}T00:00:00Z`) >= 120 * 24 * 3_600_000;
        const notified = s.donors.filter(
          (d: {
            optedIn: boolean;
            available: boolean;
            group: string;
            distanceKm: number;
            lastDonation?: string;
          }) =>
            d.optedIn &&
            d.available &&
            d.group === r.group &&
            rested(d.lastDonation) &&
            d.distanceKm <= r.radiusKm,
        ).length;
        Object.assign(r, { status: "searching", verifiedAt: now, verifiedBy: "N. Akter", notified });
        r.events.push({
          at: now,
          kind: "verified",
          text: `Verified by N. Akter · broadcast to ~${notified} donors`,
        });
      } else if (kind === "reject") {
        Object.assign(r, { status: "rejected", reason: "Duplicate request", closedAt: now });
        r.events.push({ at: now, kind: "rejected", text: "Rejected by facility" });
      } else if (kind === "confirm-D01") {
        const x = s.responses.find(
          (x: { requestId: string; donorId: string }) => x.requestId === id && x.donorId === "D01",
        );
        Object.assign(x, { status: "donated", donatedAt: now, updatedAt: now });
      } else if (kind === "fulfil") {
        s.responses.unshift({
          id: `RSP-${id}-D05`,
          requestId: id,
          donorId: "D05",
          status: "donated",
          respondedAt: now,
          donatedAt: now,
          updatedAt: now,
        });
        Object.assign(r, { status: "fulfilled", closedAt: now });
        r.events.push({ at: now, kind: "fulfilled", text: "2 of 2 units confirmed · request closed" });
      }
      const raw = JSON.stringify(env);
      localStorage.setItem(K, raw);
      window.dispatchEvent(new StorageEvent("storage", { key: K, newValue: raw }));
    },
    [STORE, id, kind] as const,
  );
}

/** Fills U07 and submits (mobile goes through the review step). Returns the new request id. */
async function submitRequest(page: Page, group = "B positive") {
  await page.goto("/patient/blood/request/");
  await page.getByRole("radio", { name: group, exact: true }).click();
  await page.getByRole("button", { name: "More units" }).click();
  await page.getByTestId("blood-facility").selectOption("inst-savar");
  await page.getByLabel("Notes (optional, non-medical)").fill("Ward 3 · ask at front desk");
  await page.getByRole("checkbox").check({ force: true });
  if (isWeb(page)) {
    await page.getByRole("button", { name: "Submit for verification" }).click();
  } else {
    await page.getByRole("button", { name: "Review request" }).click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Review request");
    await page.getByRole("button", { name: "Submit for verification" }).click();
  }
  await expect(page).toHaveURL(/\/patient\/blood\/match\/\?id=REQ-\d+/);
  return new URL(page.url()).searchParams.get("id")!;
}

test.describe("U07 request blood", () => {
  test("validation, review and submit open U08 pending (35:1453 → 28:5740 → 22:745)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/blood/request/");
    const root = page.getByTestId("screen-patient-blood-request");
    await expect(root).toBeVisible();
    await expect(page.getByTestId("blood-emergency").first()).toContainText("call 999");
    if (isWeb(page)) {
      await expect(page.getByRole("button", { name: "Submit for verification" })).toBeVisible();
      await page.getByRole("button", { name: "Submit for verification" }).click();
    } else {
      await expect(page.getByRole("navigation", { name: "Primary" })).toBeHidden();
      await page.getByRole("button", { name: "Review request" }).click();
    }
    const summary = page.getByTestId("blood-fix-summary");
    await expect(summary).toContainText("Fix 3 fields to continue");
    await expect(root).toContainText("Choose the patient’s blood group as recorded by the hospital.");
    await expect(root).toContainText("Choose an authorized facility so it can verify the request");
    await expect(page).toHaveURL(/\/patient\/blood\/request\/$/);

    const id = await submitRequest(page);
    expect(id).toBe("REQ-2412");
    await expectStage(page, "pending");
    await expect(screen(page)).toContainText("Pending facility verification");
    await expect(page.getByTestId("demo-verify-link").filter({ visible: true })).toHaveAttribute(
      "href",
      "/institution/requests/?id=REQ-2412",
    );
    // The request form links back to the patient's request.
    await page.goto("/patient/blood/request/");
    await expect(page.getByTestId("your-request-link")).toContainText("REQ-2412 · Pending");
    expect(errors).toEqual([]);
  });

  test("invalid deep link (35:1453) and Bangla digits (34:785)", async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto("/patient/blood/request/?demo=invalid");
    await expect(page.getByTestId("blood-fix-summary")).toContainText("Fix 3 fields to continue");
    await expect(page.getByTestId("blood-fix-summary")).toContainText(
      "Blood group, hospital and units are required.",
    );
    await expect(page.getByText("Enter at least 1 unit")).toBeVisible();

    await page.evaluate((K) => {
      const env = JSON.parse(localStorage.getItem(K)!);
      env.state.profile.locale = "bn";
      localStorage.setItem(K, JSON.stringify(env));
    }, STORE);
    await page.goto("/patient/blood/request/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("রক্তের অনুরোধ");
    await expect(page.getByTestId("screen-patient-blood-request")).toContainText("২০ কিমি");
    await expect(page.getByTestId("blood-facility")).toContainText("সাভার হেলথ সেন্টার (ডেমো)");
    expect(errors).toEqual([]);
  });
});

test.describe("U08 request matching", () => {
  test("live: verified → searching → volunteer accepts → 1 of 2 → fulfilled", async ({ page }) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    const id = await submitRequest(page);
    await expectStage(page, "pending");

    await facility(page, id, "verify");
    await expectStage(page, "searching");
    await expect(page.getByTestId("tile-notified").filter({ visible: true })).toContainText("~8");
    await expect(page.getByTestId("match-map").filter({ visible: true })).toContainText("~3 donors");
    await expect(page.getByTestId("match-map").filter({ visible: true })).toContainText(
      "© OpenStreetMap contributors",
    );

    // Simulated volunteer D01 accepts 8 s after verification (store ticker).
    await expectStage(page, "accepted", 15_000);
    const d01 = page.getByTestId("donor-D01").filter({ visible: true });
    await expect(d01).toContainText("Accepted · not yet screened");
    await expect(screen(page)).toContainText("Donor acceptances are commitments, not units.");
    await expect(page.getByTestId("units-progress-value").filter({ visible: true })).toHaveText("0 / 2");

    await facility(page, id, "confirm-D01");
    await expectStage(page, "partial");
    await expect(d01).toContainText("Confirmed by facility");
    await expect(page.getByTestId("units-progress-value").filter({ visible: true })).toHaveText("1 / 2");

    await facility(page, id, "fulfil");
    await expectStage(page, "fulfilled");
    await expect(page.getByTestId("units-progress-value").filter({ visible: true })).toHaveText("2 / 2");
    await expect(screen(page)).toContainText("Request fulfilled · 2 of 2");
    await expect(page.getByRole("link", { name: "Back to Blood" }).filter({ visible: true })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("no match → expand radius; cancel with confirmation (22:1283 / 35:1524)", async ({ page }) => {
    const errors = watchErrors(page);
    const id = await submitRequest(page, "AB negative");
    await facility(page, id, "verify");
    await expectStage(page, "no_match");
    await expect(screen(page)).toContainText("No volunteer has accepted yet");
    await page.getByRole("button", { name: "Expand to 10 km" }).filter({ visible: true }).click();
    await expect(page.getByTestId("blood-match-announcer")).toHaveText("Search widened to 10 km.");
    await expect(
      page.getByRole("button", { name: "Expand to 20 km" }).filter({ visible: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Cancel request" }).filter({ visible: true }).click();
    const dialog = page.getByRole("alertdialog", { name: "Cancel this request?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel request" }).click();
    await expectStage(page, "cancelled");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(id);
    await expect(screen(page)).toContainText("Cancelled by you · broadcast stopped");
    await expect(screen(page)).toContainText("No more donors will be notified");
    await expect(page.getByRole("link", { name: "New blood request" })).toHaveAttribute(
      "href",
      "/patient/blood/request/",
    );
    expect(errors).toEqual([]);
  });

  test("rejected by facility → edit and resubmit (35:1589); unknown id", async ({ page }) => {
    const errors = watchErrors(page);
    const id = await submitRequest(page);
    await facility(page, id, "reject");
    await expectStage(page, "rejected");
    await expect(screen(page)).toContainText("Not verified");
    await expect(screen(page)).toContainText("Reason from the facility");
    await expect(screen(page)).toContainText("“Duplicate request” No donors were notified.");
    await page.getByRole("button", { name: "Edit and resubmit" }).click();
    await expect(page).toHaveURL(/\/patient\/blood\/request\/\?from=REQ-2412/);
    await expect(page.getByRole("radio", { name: "B positive", exact: true })).toHaveAttribute(
      "aria-checked",
      "true",
    );

    await page.goto("/patient/blood/match/?id=REQ-9999");
    await expect(page.getByTestId("blood-match-not-found")).toContainText("Request not found");
    expect(errors).toEqual([]);
  });
});
