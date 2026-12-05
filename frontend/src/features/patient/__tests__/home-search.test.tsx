import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createSeed } from "@/mock/seed";
import { useDemoStore } from "@/store/demo-store";
import { HomeScreen } from "../home/HomeScreen";
import { resultsHref, searchHref, toRadius } from "../routes";
import { SearchScreen } from "../search/SearchScreen";

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), push: vi.fn() }));

vi.mock("next/navigation", () => ({
  usePathname: () => "/patient/",
  useRouter: () => ({ push: nav.push, back: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => nav.params,
}));

beforeEach(() => {
  nav.push.mockReset();
  nav.params = new URLSearchParams();
  useDemoStore.setState({ state: createSeed(Date.now()), hydrated: true });
});
afterEach(cleanup);

describe("patient URL contract", () => {
  it("builds U02 and U03 links", () => {
    expect(searchHref()).toBe("/patient/medicines/");
    expect(searchHref({ q: "ORS sachet", variant: "ors-sachet", qty: 10 })).toBe(
      "/patient/medicines/?q=ORS+sachet&variant=ors-sachet&qty=10",
    );
    expect(resultsHref({ variant: "paracetamol-500", qty: 20, radius: 5 })).toBe(
      "/patient/results/?variant=paracetamol-500&qty=20&radius=5",
    );
    expect(toRadius("10")).toBe(10);
    expect(toRadius("7")).toBeNull();
  });
});

describe("HomeScreen", () => {
  it("routes a recent chip to U02 with its product and quantity", () => {
    render(<HomeScreen />);
    const recent = screen.getByRole("list", { name: "Recent" });
    fireEvent.click(within(recent).getByRole("button", { name: /^ORS sachet/ }));
    expect(nav.push).toHaveBeenCalledWith("/patient/medicines/?q=ORS+sachet&variant=ors-sachet&qty=10");
  });
});

describe("SearchScreen", () => {
  it("labels the spelling suggestion and preselects the typed strength", () => {
    nav.params = new URLSearchParams("q=paracitamol 500");
    render(<SearchScreen />);
    const options = within(screen.getByRole("listbox")).getAllByRole("option");
    expect(options[0].textContent).toContain("Showing results for “paracetamol”");
    expect(options[0].textContent).toContain("AI matching (demo)");
    const selected = options.find((o) => o.getAttribute("aria-selected") === "true")!;
    expect(selected.textContent).toContain("Paracetamol 500 mg · Tablet");
    expect(screen.getByTestId("search-live").textContent).toContain("3 suggestions");
  });

  it("opens in the invalid-quantity state for ?qty=0 and blocks the search", () => {
    nav.params = new URLSearchParams("q=paracitamol 500&qty=0");
    render(<SearchScreen />);
    expect(screen.getAllByText("Enter a quantity of at least 1 tablet.").length).toBeGreaterThan(0);
    for (const b of screen.getAllByRole("button", { name: "Search pharmacies" }))
      expect(b).toHaveProperty("disabled", true);
  });

  it("records the search and hands variant, qty in sale units and radius to results", () => {
    nav.params = new URLSearchParams("q=cetirizine 10&radius=10");
    render(<SearchScreen />);
    fireEvent.click(screen.getAllByRole("button", { name: "Search pharmacies" })[0]);
    expect(nav.push).toHaveBeenCalledWith("/patient/results/?variant=cetirizine-10&qty=20&radius=10");
    const profile = useDemoStore.getState().state.profile;
    expect(profile.recentSearches[0]).toBe("Cetirizine 10 mg");
    expect(profile.recentDetails?.["cetirizine 10 mg"]).toMatchObject({
      variantId: "cetirizine-10",
      qty: 20,
    });
  });

  it("shows the no-match state with a wider radius and a spelling suggestion", () => {
    nav.params = new URLSearchParams("q=paraxyz");
    render(<SearchScreen />);
    expect(screen.getByRole("heading", { name: "No medicine matches “paraxyz”" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Search 20 km" }));
    expect(screen.queryByRole("button", { name: "Search 20 km" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: /^Paracetamol Spelling suggestion/ }));
    expect(within(screen.getByRole("listbox")).getAllByRole("option")).toHaveLength(3);
  });
});
