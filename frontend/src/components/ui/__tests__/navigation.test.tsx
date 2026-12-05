import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { SegmentedControl } from "../SegmentedControl";
import { Tabs } from "../Tabs";

afterEach(cleanup);

describe("Tabs", () => {
  function Harness() {
    const [v, setV] = useState<"active" | "past" | "cancelled">("active");
    return (
      <Tabs
        aria-label="Orders"
        value={v}
        onChange={setV}
        items={[
          { value: "active", label: "Active", count: 2 },
          { value: "past", label: "Past" },
          { value: "cancelled", label: "Cancelled" },
        ]}
      />
    );
  }

  it("uses a roving tabindex and activates with arrows, Home and End", async () => {
    render(<Harness />);
    expect(screen.getByRole("tablist", { name: "Orders" })).toBeTruthy();
    const tabs = screen.getAllByRole("tab");
    expect(tabs.map((t) => t.getAttribute("tabindex"))).toEqual(["0", "-1", "-1"]);
    tabs[0].focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(tabs[1].getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tabs[1]);
    await userEvent.keyboard("{End}");
    expect(tabs[2].getAttribute("aria-selected")).toBe("true");
    await userEvent.keyboard("{ArrowRight}");
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    await userEvent.keyboard("{ArrowLeft}");
    expect(tabs[2].getAttribute("aria-selected")).toBe("true");
    await userEvent.keyboard("{Home}");
    expect(tabs[0].getAttribute("aria-selected")).toBe("true");
    expect(document.activeElement).toBe(tabs[0]);
  });
});

describe("SegmentedControl", () => {
  function Harness() {
    const [v, setV] = useState<"list" | "map">("list");
    return (
      <SegmentedControl
        aria-label="View"
        value={v}
        onChange={setV}
        options={[
          { value: "list", label: "List", icon: "list" },
          { value: "map", label: "Map", icon: "map" },
        ]}
      />
    );
  }

  it("is a radiogroup whose arrow keys move and select", async () => {
    render(<Harness />);
    expect(screen.getByRole("radiogroup", { name: "View" })).toBeTruthy();
    const list = screen.getByRole("radio", { name: "List" });
    const map = screen.getByRole("radio", { name: "Map" });
    expect(list.getAttribute("aria-checked")).toBe("true");
    list.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(map.getAttribute("aria-checked")).toBe("true");
    expect(document.activeElement).toBe(map);
    await userEvent.keyboard("{ArrowLeft}");
    expect(list.getAttribute("aria-checked")).toBe("true");
  });
});
