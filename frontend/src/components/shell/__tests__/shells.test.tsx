import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { activePatientNav } from "@/components/ui/patient-nav";
import { createSeed } from "@/mock/seed";
import { useDemoStore } from "@/store/demo-store";
import { PatientShell } from "../PatientShell";
import { isPortalRoute, rememberRoute, ROLE_ROUTE_KEY, roleHrefs } from "../role-memory";
import { activeStaffNav, staffTitleKey } from "../staff-nav";
import { StaffShell, staffNavCounts } from "../StaffShell";

const nav = vi.hoisted(() => ({ pathname: "/patient/" }));

vi.mock("next/navigation", () => ({
  usePathname: () => nav.pathname,
  useRouter: () => ({ push: vi.fn(), back: vi.fn(), replace: vi.fn(), prefetch: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  window.sessionStorage.clear();
  useDemoStore.setState({ state: createSeed(0), hydrated: true });
});
afterEach(cleanup);

/** Links named `name` that are marked as the current page. */
function current(name: string | RegExp) {
  return screen.getAllByRole("link", { name }).filter((el) => el.getAttribute("aria-current") === "page");
}

describe("route → nav mapping", () => {
  it("maps patient routes (with or without trailing slash) to tabs", () => {
    expect(activePatientNav("/patient/")).toBe("home");
    expect(activePatientNav("/patient")).toBe("home");
    expect(activePatientNav("/patient/results/")).toBe("medicines");
    expect(activePatientNav("/patient/checkout/")).toBe("medicines");
    expect(activePatientNav("/patient/blood/match/")).toBe("blood");
    expect(activePatientNav("/patient/donor/")).toBe("blood");
    expect(activePatientNav("/patient/orders/?id=x")).toBe("orders");
    expect(activePatientNav("/pharmacy/")).toBeNull();
  });

  it("maps staff routes to nav keys and page titles", () => {
    expect(activeStaffNav("pharmacy", "/pharmacy/")).toBe("dashboard");
    expect(activeStaffNav("pharmacy", "/pharmacy/orders/")).toBe("orders");
    expect(staffTitleKey("pharmacy", "/pharmacy/analytics/")).toBe("staff.analytics");
    expect(staffTitleKey("institution", "/institution/requests/")).toBe("inst.req.pageTitle");
  });
});

describe("PatientShell", () => {
  it("marks the tab for the current route in tab bar and header", () => {
    nav.pathname = "/patient/medicines/";
    render(
      <PatientShell>
        <h1>Find medicine</h1>
      </PatientShell>,
    );
    const tabBar = screen.getAllByRole("navigation", { name: "Primary" }).at(-1)!;
    const medicines = within(tabBar).getByRole("link", { name: "Medicines" });
    expect(medicines.getAttribute("aria-current")).toBe("page");
    // next/link drops the trailing slash outside the app's `trailingSlash: true` config.
    expect(medicines.getAttribute("href")).toMatch(/^\/patient\/medicines\/?$/);
    expect(within(tabBar).getByRole("link", { name: "Home" }).getAttribute("aria-current")).toBeNull();
    expect(current("Medicines").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByTestId("portal-patient").id).toBe("main");
  });

  it("renders Bangla labels when the persisted locale is bn", () => {
    nav.pathname = "/patient/blood/request/";
    act(() => void useDemoStore.getState().dispatch({ type: "profile/locale", locale: "bn" }));
    render(<PatientShell>x</PatientShell>);
    expect(current("রক্ত").length).toBeGreaterThan(0);
  });
});

describe("StaffShell", () => {
  it("highlights the active item, titles the page and badges active orders", () => {
    nav.pathname = "/pharmacy/inventory/";
    render(<StaffShell portal="pharmacy">content</StaffShell>);
    expect(screen.getByRole("heading", { level: 1, name: "Inventory" })).toBeTruthy();
    expect(current("Inventory").length).toBeGreaterThan(0);
    const active = staffNavCounts(useDemoStore.getState().state, "pharmacy").orders;
    expect(active).toBeGreaterThan(0);
    expect(screen.getAllByRole("link", { name: `Online orders (${active})` }).length).toBeGreaterThan(0);
    expect(screen.getByTestId("portal-pharmacy").closest("[data-density='compact']")).toBeTruthy();
    expect(screen.getAllByText("Free plan").length).toBeGreaterThan(0);
  });

  it("shows no store-derived badge before hydration", () => {
    useDemoStore.setState({ hydrated: false });
    nav.pathname = "/pharmacy/";
    render(<StaffShell portal="pharmacy">content</StaffShell>);
    expect(screen.getAllByRole("link", { name: "Online orders" }).length).toBeGreaterThan(0);
  });

  it("badges institution requests needing action", () => {
    nav.pathname = "/institution/requests/";
    render(<StaffShell portal="institution">content</StaffShell>);
    const pending = staffNavCounts(useDemoStore.getState().state, "institution").requests;
    const name = pending ? `Requests (${pending})` : "Requests";
    expect(current(name).length).toBeGreaterThan(0);
    expect(screen.getByRole("heading", { level: 1, name: "Request management" })).toBeTruthy();
  });
});

describe("role memory", () => {
  it("remembers the last route per portal and ignores foreign paths", () => {
    expect(roleHrefs()).toEqual({
      patient: "/patient/",
      pharmacy: "/pharmacy/",
      institution: "/institution/",
    });
    rememberRoute("patient", "/patient/orders/?id=ORD-1");
    rememberRoute("pharmacy", "/pharmacy/pos/");
    rememberRoute("pharmacy", "https://evil.example/");
    rememberRoute("institution", "/patient/");
    expect(roleHrefs()).toEqual({
      patient: "/patient/orders/?id=ORD-1",
      pharmacy: "/pharmacy/pos/",
      institution: "/institution/",
    });
    expect(isPortalRoute("patient", "//evil.example/patient/")).toBe(false);
  });

  it("survives corrupt storage", () => {
    window.sessionStorage.setItem(ROLE_ROUTE_KEY, "{not json");
    expect(roleHrefs().patient).toBe("/patient/");
  });

  it("points the role switcher at the other portal's last route", () => {
    rememberRoute("pharmacy", "/pharmacy/orders/");
    nav.pathname = "/patient/profile/";
    render(<PatientShell>x</PatientShell>);
    const pharmacyLinks = screen.getAllByRole("link", { name: "Pharmacy" });
    for (const a of pharmacyLinks) expect(a.getAttribute("href")).toMatch(/^\/pharmacy\/orders\/?$/);
    expect(JSON.parse(window.sessionStorage.getItem(ROLE_ROUTE_KEY)!).patient).toBe("/patient/profile/");
  });
});
