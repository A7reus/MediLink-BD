import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { applyAction } from "@/domain/actions";
import { createSeed } from "@/mock/seed";
import { useDemoStore } from "@/store/demo-store";
import {
  centerOn,
  clampView,
  fitPoints,
  isVisible,
  MAP_SIZE,
  minScale,
  ringDiameter,
  toScreen,
  zoomAt,
} from "../discovery/map-geo";
import { PharmacyScreen } from "../discovery/PharmacyScreen";
import { RESULTS_LOAD_MS, ResultsScreen } from "../discovery/ResultsScreen";
import { checkoutHref, parseResultsParams, pharmacyHref, resultsStateHref } from "../routes";

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), push: vi.fn(), replace: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/patient/results/",
  useRouter: () => ({ push: nav.push, back: vi.fn(), replace: nav.replace, prefetch: vi.fn() }),
  useSearchParams: () => nav.params,
}));

const seed = () => useDemoStore.setState({ state: createSeed(Date.now()), hydrated: true });

beforeEach(() => {
  nav.push.mockReset();
  nav.replace.mockReset();
  nav.params = new URLSearchParams();
  seed();
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("discovery URL contract", () => {
  it("round-trips U03 state and omits defaults", () => {
    const href = resultsStateHref({
      variant: "paracetamol-500",
      qty: 20,
      radius: 20,
      view: "map",
      sort: "price",
      filters: ["pickup", "partial"],
      selected: "ph-riverside",
    });
    expect(href).toBe(
      "/patient/results/?variant=paracetamol-500&qty=20&radius=20&view=map&sort=price&filter=pickup%2Cpartial&selected=ph-riverside",
    );
    const p = parseResultsParams(new URL(href, "http://x").searchParams);
    expect(p).toMatchObject({
      variant: "paracetamol-500",
      qty: 20,
      radius: 20,
      view: "map",
      sort: "price",
      filters: ["pickup", "partial"],
      selected: "ph-riverside",
      demo: null,
    });
    expect(
      resultsStateHref({ variant: "ors-sachet", qty: 1, view: "list", sort: "availability", filters: [] }),
    ).toBe("/patient/results/?variant=ors-sachet&qty=1");
  });

  it("ignores unknown params", () => {
    const p = parseResultsParams(
      new URLSearchParams("qty=0&radius=7&view=grid&sort=x&filter=bogus,open&demo=nope"),
    );
    expect(p).toMatchObject({
      qty: null,
      radius: null,
      view: "list",
      sort: "availability",
      filters: ["open"],
    });
    expect(p.demo).toBeNull();
  });

  it("builds U04 and checkout links", () => {
    expect(pharmacyHref("ph-riverside")).toBe("/patient/pharmacy/?id=ph-riverside");
    expect(pharmacyHref("ph-riverside", { variant: "paracetamol-500", qty: 20 })).toBe(
      "/patient/pharmacy/?id=ph-riverside&variant=paracetamol-500&qty=20",
    );
    expect(
      checkoutHref({ pharmacy: "ph-riverside", variant: "paracetamol-500", qty: 20, fulfilment: "courier" }),
    ).toBe("/patient/checkout/?pharmacy=ph-riverside&variant=paracetamol-500&qty=20&fulfilment=courier");
  });
});

describe("map geometry", () => {
  const size = { w: 400, h: 300 };
  it("keeps the image covering the viewport", () => {
    expect(minScale(size)).toBeCloseTo(400 / MAP_SIZE);
    const v = clampView({ scale: 0.01, x: 50, y: -99999 }, size);
    expect(v.scale).toBeCloseTo(400 / MAP_SIZE);
    expect(v.x).toBe(0);
    expect(v.y).toBeCloseTo(300 - MAP_SIZE * v.scale);
  });
  it("centres, fits and zooms around a point", () => {
    const c = centerOn({ x: 768, y: 768 }, 1, size);
    expect(toScreen({ x: 768, y: 768 }, c)).toEqual({ x: 200, y: 150 });
    const fit = fitPoints(
      [
        { x: 600, y: 600 },
        { x: 900, y: 800 },
      ],
      size,
      20,
    );
    expect(isVisible({ x: 600, y: 600 }, fit, size)).toBe(true);
    expect(isVisible({ x: 900, y: 800 }, fit, size)).toBe(true);
    const z = zoomAt(c, 1.25, { x: 200, y: 150 }, size);
    expect(z.scale).toBeCloseTo(1.25);
    expect(toScreen({ x: 768, y: 768 }, z).x).toBeCloseTo(200);
    expect(ringDiameter(5, { scale: 0.72, x: 0, y: 0 })).toBeCloseTo(413.6, 0);
  });
});

/** Render U03 and let the simulated stock round-trip finish. */
function renderResults(qs: string) {
  vi.useFakeTimers();
  nav.params = new URLSearchParams(qs);
  const r = render(<ResultsScreen />);
  act(() => {
    vi.advanceTimersByTime(RESULTS_LOAD_MS + 10);
  });
  return r;
}

describe("ResultsScreen", () => {
  it("shows the expanded-radius banner and live levels (20:436)", () => {
    renderResults("variant=paracetamol-500&qty=20&radius=20");
    expect(screen.getByTestId("results-count").textContent).toBe("10 pharmacies within 20 km");
    expect(screen.getByText("Radius expanded from 5 km to 20 km")).toBeTruthy();
    const list = screen.getByTestId("results-list");
    const cards = within(list).getAllByRole("link");
    expect(cards.map((c) => c.getAttribute("data-testid"))).toEqual([
      "card-ph-riverside",
      "card-ph-kalampur",
      "card-ph-greenfield",
      "card-ph-prantik",
      "card-ph-nabinagar",
      "card-ph-zirabo",
      "card-ph-hemayetpur-square",
      "card-ph-aminbazar",
      "card-ph-genda",
      "card-ph-central",
    ]);
    expect(cards[0].textContent).toContain("40 tablets available");
    expect(cards[0].getAttribute("href")).toEqual(
      expect.stringMatching(/^\/patient\/pharmacy\/?\?id=ph-riverside&variant=paracetamol-500&qty=20$/),
    );
    expect(cards[2].textContent).toContain("Only 8 of 20 tablets");
    expect(cards[9].textContent).toContain("Out of stock · last synced 26 h ago");
  });

  it("offers a wider radius when nothing within 5 km has the full quantity (20:607)", () => {
    renderResults("variant=paracetamol-500&qty=20&radius=5");
    const banner = screen.getByTestId("no-full-match");
    expect(banner.textContent).toContain("No pharmacy within 5 km has all 20 tablets");
    fireEvent.click(within(banner).getByRole("button", { name: "Search 20 km" }));
    expect(nav.replace).toHaveBeenCalledWith(expect.stringContaining("radius=20"), { scroll: false });
  });

  it("turning Full quantity off links partial matches with what they can reserve", () => {
    renderResults("variant=paracetamol-500&qty=20&radius=20&filter=partial");
    const card = screen.getByTestId("card-ph-greenfield");
    expect(card.textContent).toContain("8 of 20 tablets — reserve 8 here");
    expect(card.getAttribute("href")).toContain("qty=8");
  });

  it("recomputes availability when the shared store changes", () => {
    renderResults("variant=paracetamol-500&qty=20&radius=20");
    act(() => {
      const s = useDemoStore.getState().state;
      const r = applyAction(
        s,
        {
          type: "pos/complete",
          input: {
            clientToken: "t-sale",
            pharmacyId: "ph-riverside",
            lines: [{ variantId: "paracetamol-500", qty: 25 }],
            discountPct: 0,
            payment: "cash",
            cashReceived: 10_000,
            rxChecked: false,
          },
        },
        { now: Date.now() },
      );
      if (!r.ok) throw new Error(String(r.error));
      useDemoStore.setState({ state: r.state });
    });
    expect(screen.getByTestId("card-ph-riverside").textContent).toContain("Only 15 of 20 tablets");
    expect(screen.getByTestId("results-live").textContent).toContain("Riverside Pharmacy 15 tablets");
  });

  it("shows skeletons for ?demo=loading and cached results for ?demo=error", () => {
    renderResults("variant=paracetamol-500&qty=20&radius=20&demo=loading");
    expect(screen.getByTestId("results-loading")).toBeTruthy();
    cleanup();
    renderResults("variant=paracetamol-500&qty=20&radius=20&demo=error");
    expect(screen.getByText("Couldn’t refresh stock")).toBeTruthy();
    expect(screen.getByTestId("map-unavailable")).toBeTruthy();
    expect(screen.getByTestId("card-ph-riverside").textContent).toContain("40 tablets (may have changed)");
  });

  it("reopens the last search on the map when no medicine is given", () => {
    renderResults("view=map");
    expect(nav.replace).toHaveBeenCalledWith(
      "/patient/results/?variant=paracetamol-500&qty=20&radius=20&view=map",
      { scroll: false },
    );
  });
});

describe("PharmacyScreen", () => {
  it("links to checkout with the requested quantity and courier by default (28:3038)", () => {
    nav.params = new URLSearchParams("id=ph-riverside&variant=paracetamol-500&qty=20");
    render(<PharmacyScreen />);
    expect(screen.getByTestId("stock-banner").textContent).toContain("40 tablets available");
    const cta = screen.getByTestId("reserve-continue");
    expect(cta.getAttribute("href")).toEqual(
      expect.stringMatching(
        /^\/patient\/checkout\/?\?pharmacy=ph-riverside&variant=paracetamol-500&qty=20&fulfilment=courier$/,
      ),
    );
    expect(screen.getByTestId("sticky-action").textContent).toContain("20 × ৳2 = ৳40 · courier ৳60");
    fireEvent.click(screen.getByRole("radio", { name: /Pickup/ }));
    expect(nav.replace).toHaveBeenCalledWith(expect.stringContaining("fulfilment=pickup"), { scroll: false });
  });

  it("blocks continue and offers alternatives when stock is short (28:3205)", () => {
    nav.params = new URLSearchParams("id=ph-greenfield&variant=paracetamol-500&qty=20");
    render(<PharmacyScreen />);
    expect(
      screen.getByText("Greenfield can’t fill 20 tablets. Reduce to 8 or choose a pharmacy with full stock."),
    ).toBeTruthy();
    const cta = screen.getByTestId("reserve-continue");
    expect(cta.tagName).toBe("BUTTON");
    expect(cta).toHaveProperty("disabled", true);
    expect(cta.textContent).toContain("Reserve unavailable");
    fireEvent.click(screen.getByRole("button", { name: "Use 8 tablets" }));
    expect(nav.replace).toHaveBeenCalledWith(expect.stringContaining("qty=8"), { scroll: false });
    expect(screen.getByRole("link", { name: "See full matches" }).getAttribute("href")).toEqual(
      expect.stringMatching(/^\/patient\/results\/?\?variant=paracetamol-500&qty=20&radius=20$/),
    );
  });

  it("keeps cold-chain items pickup only", () => {
    nav.params = new URLSearchParams("id=ph-riverside&variant=insulin-glargine&qty=2&fulfilment=courier");
    render(<PharmacyScreen />);
    expect(screen.getByRole("radio", { name: /Courier/ })).toHaveProperty("disabled", true);
    expect(screen.getByTestId("reserve-continue").getAttribute("href")).toContain("fulfilment=pickup");
  });

  it("shows a not-found state for an unknown pharmacy", () => {
    nav.params = new URLSearchParams("id=nope");
    render(<PharmacyScreen />);
    expect(screen.getByText("Pharmacy not found")).toBeTruthy();
    expect(screen.getByRole("link", { name: "Back to results" })).toBeTruthy();
  });
});
