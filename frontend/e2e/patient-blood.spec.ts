import path from "node:path";
import fs from "node:fs";
import { expect, test, type Page, type Route } from "@playwright/test";

// F10 — U07 request blood (28:5690 / 28:5740 / 28:6007 / 34:785 / 35:1453) and U08 request
// matching (22:745 … 22:1283, 35:1524, 35:1589, web 23:749 / 23:981 / 23:1227 / 23:1444).
// Institution verification / confirmation (I03, built later) is simulated by writing the shared
// store in localStorage and firing a storage event, exactly like another tab would.

const STORE = "medilink-bd-demo";

// U5: U08 is a live OSM map. Every tile request is answered with a tiny local PNG.
const TILE = fs.readFileSync(path.join(__dirname, "fixtures", "tile.png"));
const okTile = (route: Route) => route.fulfill({ status: 200, contentType: "image/png", body: TILE });
test.beforeEach(async ({ page }) => {
  await page.route("https://tile.openstreetmap.org/**", okTile);
});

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
    // The cross-portal path lives inside the Demo controls panel (no duplicate link beside it).
    const demoPanel = page.getByTestId("demo-controls").filter({ visible: true });
    await demoPanel.getByRole("button", { name: /Demo controls/ }).click();
    await expect(demoPanel.getByTestId("demo-verify-link")).toHaveAttribute(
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
    const map = page.getByTestId("match-map").filter({ visible: true });
    await expect(map.getByRole("img", { name: /^Approximate area: ~\d+ donors?$/ }).first()).toBeAttached();
    await expect(map).toContainText("© OpenStreetMap contributors");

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
    // Honest no-match: expand / try again / contact facility, no paid priority.
    await expect(page.getByRole("button", { name: "Try again" }).filter({ visible: true })).toBeVisible();
    await expect(
      page.getByRole("button", { name: /Contact .* \(demo line\)/ }).filter({ visible: true }),
    ).toBeVisible();
    await expect(screen(page)).not.toContainText(/priority|boost|reward/i);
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

// ------------------------------------------------------------------ U5 live matching map
const visible = (page: Page, id: string) => page.getByTestId(id).filter({ visible: true });

async function openDemo(page: Page) {
  const demo = visible(page, "demo-controls");
  await expect(demo).toContainText("Demo only");
  const toggle = demo.getByRole("button", { name: /Demo controls/ });
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  return demo;
}

test.describe("U5 blood matching map", () => {
  test("facility-centred map, radius control and no broadcast before verification", async ({ page }) => {
    const errors = watchErrors(page);
    const id = await submitRequest(page);
    await expectStage(page, "pending");
    const map = visible(page, "match-map");
    await expect(map.locator('[data-map-ready="true"]')).toBeAttached();
    await expect(map.getByRole("button", { name: /donation facility/ })).toBeVisible();
    await expect(map.getByRole("img", { name: "Radius 5 km" })).toBeAttached();
    // Nothing is broadcast before verification: no zones, an explicit note, no volunteer step.
    await expect(map.getByRole("img", { name: /Approximate area/ })).toHaveCount(0);
    await expect(visible(page, "match-zones-pending")).toContainText("Not broadcast yet");
    const demo = await openDemo(page);
    await expect(demo.getByTestId("demo-respond")).toBeDisabled();
    await expect(demo.getByTestId("demo-confirm")).toBeDisabled();

    await demo.getByTestId("demo-verify").click();
    await expectStage(page, "searching");
    await expect(page.getByTestId("blood-match-announcer")).toContainText("verified the request");
    await expect(demo.getByTestId("demo-verify")).toBeDisabled();
    const zones = map.getByRole("img", { name: /Approximate area/ });
    await expect(zones.first()).toBeAttached();
    const zones5 = await zones.count();
    // Mobile collapses the area list behind "Show N areas"; desktop always shows it.
    const zoneToggle = visible(page, "match-zone-toggle");
    if (await zoneToggle.count()) {
      await expect(zoneToggle).toHaveText(`Show ${zones5} areas`);
      await zoneToggle.click();
      await expect(zoneToggle).toHaveAttribute("aria-expanded", "true");
    }
    await expect(visible(page, "match-zone-list").getByRole("listitem")).toHaveCount(zones5);
    await expect(visible(page, "match-legend")).toContainText("Search radius · 5 km");
    await expect(visible(page, "match-map-panel")).toContainText("aerial");
    await expect(visible(page, "radius-5")).toHaveAttribute("aria-pressed", "true");
    await expect(visible(page, "radius-2")).toBeDisabled();
    const count10 = Number((await visible(page, "radius-10").innerText()).match(/(\d+) eligible/)![1]);

    await visible(page, "radius-10").click();
    await expect(map).toHaveAttribute("data-radius", "10");
    await expect(map.getByRole("img", { name: "Radius 10 km" })).toBeAttached();
    await expect(visible(page, "radius-10")).toHaveAttribute("aria-pressed", "true");
    await expect(visible(page, "match-legend")).toContainText(`Donor area · ${count10} eligible in total`);
    expect(await zones.count()).toBeGreaterThanOrEqual(zones5);
    expect(id).toBe("REQ-2412");
    expect(errors).toEqual([]);
  });

  test("demo controls: verify → responses → withdraw → confirm → fulfilled, mirrored in the institution view", async ({
    page,
  }, info) => {
    test.setTimeout(60_000);
    const errors = watchErrors(page);
    const id = await submitRequest(page);
    const demo = await openDemo(page);
    await demo.getByTestId("demo-verify").click();
    await expectStage(page, "searching");
    const map = visible(page, "match-map");
    await expect(map).toHaveAttribute("data-scanning", "true");
    await expect(visible(page, "match-map-status")).toContainText("Searching within 5 km");

    await demo.getByTestId("demo-respond").click();
    await expectStage(page, "accepted");
    await expect(page.getByTestId("blood-match-announcer")).toContainText("accepted");
    // Acceptance is a commitment, never a confirmed unit.
    await expect(visible(page, "units-progress-value")).toHaveText("0 / 2");
    await expect(visible(page, "units-split")).toContainText("1 accepted (not collected yet)");
    await expect(demo.getByTestId("demo-respond")).toBeEnabled();
    await demo.getByTestId("demo-respond").click();
    await expect(visible(page, "units-split")).toContainText("2 accepted");
    // Both units covered by commitments: scanning stops, no third volunteer is asked.
    await expect(map).toHaveAttribute("data-scanning", "false");
    await expect(demo.getByTestId("demo-respond")).toBeDisabled();

    await demo.getByTestId("demo-withdraw").click();
    await expect(visible(page, "units-split")).toContainText("1 accepted");
    await expect(page.getByTestId("blood-match-announcer")).toContainText("withdrew");
    await expect(map).toHaveAttribute("data-scanning", "true");

    await demo.getByTestId("demo-confirm").click();
    await expectStage(page, "partial");
    await expect(visible(page, "units-progress-value")).toHaveText("1 / 2");
    await demo.getByTestId("demo-respond").click();
    await expect(visible(page, "units-split")).toContainText("1 accepted");
    await demo.getByTestId("demo-confirm").click();
    await expectStage(page, "fulfilled");
    await expect(visible(page, "units-progress-value")).toHaveText("2 / 2");
    await expect(map).toHaveAttribute("data-scanning", "false");
    await expect(map).toHaveAttribute("data-meet", "true");
    await expect(map.locator("path.ml-geo-pulse")).toHaveCount(0);
    await expect(map.getByRole("button", { name: /donation facility/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    const next = visible(page, "match-next-steps");
    await expect(next.getByRole("link", { name: /Directions to/ })).toHaveAttribute("target", "_blank");
    await expect(next).toContainText("approximate, external");

    if (info.project.name === "chromium-desktop") {
      await page.goto(`/institution/requests/?id=${id}`);
      await expect(page.getByTestId("request-detail")).toContainText("Fulfilled");
    }
    expect(errors).toEqual([]);
  });

  test("scan cue is a static ring under reduced motion", async ({ page }) => {
    const id = await submitRequest(page);
    await facility(page, id, "verify");
    await expectStage(page, "searching");
    const pulse = visible(page, "match-map").locator("path.ml-geo-pulse");
    await expect(pulse).toHaveCount(1);
    expect(await pulse.evaluate((el) => getComputedStyle(el).animationName)).toBe("none");
  });
});

test.describe("U5 blood matching map (motion allowed)", () => {
  test.use({ reducedMotion: "no-preference" });
  test("scan cue animates while searching", async ({ page }) => {
    const id = await submitRequest(page);
    await facility(page, id, "verify");
    await expectStage(page, "searching");
    const pulse = visible(page, "match-map").locator("path.ml-geo-pulse");
    await expect(pulse).toHaveCount(1);
    expect(await pulse.evaluate((el) => getComputedStyle(el).animationName)).toBe("ml-geo-pulse");
  });
});
