import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Checkbox } from "../Checkbox";
import { Field } from "../Field";
import { QuantityStepper, clampQuantity } from "../QuantityStepper";
import { RadioGroup } from "../Radio";
import { Toggle } from "../Toggle";

afterEach(cleanup);

// jsdom lacks CSS.escape, which user-event uses to walk native radio groups.
if (!globalThis.CSS?.escape) {
  globalThis.CSS = {
    ...globalThis.CSS,
    escape: (v: string) => v.replace(/[^\w-]/g, (c) => `\\${c}`),
  } as typeof CSS;
}

describe("Toggle", () => {
  function Harness({ disabled }: { disabled?: boolean }) {
    const [on, setOn] = useState(false);
    return (
      <Toggle
        checked={on}
        onChange={setOn}
        label="Show only open now"
        description="Hides closed pharmacies"
        disabled={disabled}
      />
    );
  }

  it("is a labelled switch that toggles with Space and Enter", async () => {
    render(<Harness />);
    const sw = screen.getByRole("switch", { name: "Show only open now" });
    expect(sw.getAttribute("aria-checked")).toBe("false");
    expect(document.getElementById(sw.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Hides closed pharmacies",
    );
    sw.focus();
    await userEvent.keyboard(" ");
    expect(sw.getAttribute("aria-checked")).toBe("true");
    await userEvent.keyboard("{Enter}");
    expect(sw.getAttribute("aria-checked")).toBe("false");
  });

  it("does not change when disabled", async () => {
    render(<Harness disabled />);
    const sw = screen.getByRole("switch", { name: "Show only open now" });
    await userEvent.click(sw);
    expect(sw.getAttribute("aria-checked")).toBe("false");
  });
});

describe("Checkbox", () => {
  it("toggles with Space and reports checked state", async () => {
    const onChange = vi.fn();
    render(<Checkbox label="Remember this pharmacy" onChange={onChange} />);
    const box = screen.getByRole("checkbox", { name: "Remember this pharmacy" }) as HTMLInputElement;
    box.focus();
    await userEvent.keyboard(" ");
    expect(box.checked).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});

describe("RadioGroup", () => {
  function Harness() {
    const [v, setV] = useState<"pickup" | "delivery" | null>("pickup");
    return (
      <RadioGroup
        name="fulfil"
        legend="Fulfilment"
        value={v}
        onChange={setV}
        options={[
          { value: "pickup", label: "Pickup" },
          { value: "delivery", label: "Delivery" },
        ]}
      />
    );
  }

  it("groups options under the legend and moves selection with arrow keys", async () => {
    render(<Harness />);
    expect(screen.getByRole("group", { name: "Fulfilment" })).toBeTruthy();
    const pickup = screen.getByRole("radio", { name: "Pickup" }) as HTMLInputElement;
    const delivery = screen.getByRole("radio", { name: "Delivery" }) as HTMLInputElement;
    expect(pickup.checked).toBe(true);
    pickup.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(delivery.checked).toBe(true);
    expect(pickup.checked).toBe(false);
  });
});

describe("QuantityStepper", () => {
  function Harness({ initial = 1, max }: { initial?: number; max?: number }) {
    const [q, setQ] = useState(initial);
    return (
      <>
        <QuantityStepper value={q} onChange={setQ} unit="tablets" max={max} />
        <output data-testid="value">{q}</output>
      </>
    );
  }
  const value = () => screen.getByTestId("value").textContent;

  it("clamps to integers of at least 1", () => {
    expect(clampQuantity(0)).toBe(1);
    expect(clampQuantity(-5)).toBe(1);
    expect(clampQuantity(2.7)).toBe(2);
    expect(clampQuantity(50, 1, 20)).toBe(20);
  });

  it("cannot decrement below 1", async () => {
    render(<Harness />);
    const dec = screen.getByRole("button", { name: "Decrease quantity" }) as HTMLButtonElement;
    expect(dec.disabled).toBe(true);
    const input = screen.getByRole("spinbutton", { name: "Quantity (tablets)" });
    input.focus();
    await userEvent.keyboard("{ArrowDown}");
    expect(value()).toBe("1");
    await userEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect(value()).toBe("2");
    expect(input.getAttribute("aria-valuenow")).toBe("2");
  });

  it("marks negative, zero and decimal input invalid without committing it", async () => {
    render(<Harness initial={5} />);
    const input = screen.getByRole("spinbutton", { name: "Quantity (tablets)" });
    for (const bad of ["-3", "0", "2.5"]) {
      await userEvent.clear(input);
      await userEvent.type(input, bad);
      expect(input.getAttribute("aria-invalid")).toBe("true");
      expect(value()).not.toBe(bad);
    }
    await userEvent.tab();
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(Number(value())).toBeGreaterThanOrEqual(1);
  });

  it("accepts a typed integer and respects the maximum", async () => {
    render(<Harness initial={5} max={20} />);
    const input = screen.getByRole("spinbutton", { name: "Quantity (tablets)" });
    await userEvent.clear(input);
    await userEvent.type(input, "12");
    expect(value()).toBe("12");
    await userEvent.clear(input);
    await userEvent.type(input, "25");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(value()).toBe("2");
    await userEvent.clear(input);
    await userEvent.type(input, "20");
    expect((screen.getByRole("button", { name: "Increase quantity" }) as HTMLButtonElement).disabled).toBe(
      true,
    );
  });

  it("can keep an invalid entry after blur and report validity (U02 28:1386)", async () => {
    const validity = vi.fn();
    function Controlled() {
      const [q, setQ] = useState(20);
      return <QuantityStepper value={q} onChange={setQ} unit="tablets" onValidityChange={validity} />;
    }
    render(<Controlled />);
    const input = screen.getByRole("spinbutton", { name: "Quantity (tablets)" });
    await userEvent.clear(input);
    await userEvent.type(input, "0");
    await userEvent.tab();
    expect((input as HTMLInputElement).value).toBe("0");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(validity).toHaveBeenLastCalledWith(false);
    await userEvent.click(screen.getByRole("button", { name: "Increase quantity" }));
    expect((input as HTMLInputElement).value).toBe("1");
    expect(validity).toHaveBeenLastCalledWith(true);
  });

  it("shows and accepts Bangla digits", async () => {
    function Bn() {
      const [q, setQ] = useState(20);
      return (
        <>
          <QuantityStepper value={q} onChange={setQ} unit="ট্যাবলেট" locale="bn" />
          <output data-testid="bn-value">{q}</output>
        </>
      );
    }
    render(<Bn />);
    const input = screen.getByRole("spinbutton") as HTMLInputElement;
    expect(input.value).toBe("২০");
    await userEvent.clear(input);
    await userEvent.type(input, "১৫");
    expect(screen.getByTestId("bn-value").textContent).toBe("15");
  });
});

describe("Field", () => {
  it("associates helper text via aria-describedby", () => {
    render(<Field label="Medicine name" helper="Brand or generic" />);
    const input = screen.getByRole("textbox", { name: "Medicine name" });
    expect(input.getAttribute("aria-invalid")).toBeNull();
    expect(document.getElementById(input.getAttribute("aria-describedby")!)?.textContent).toBe(
      "Brand or generic",
    );
  });

  it("marks errors invalid and points aria-describedby at the error text", () => {
    render(<Field label="Quantity" helper="20 tablets = 2 strips" error="Enter at least 1" />);
    const input = screen.getByRole("textbox", { name: "Quantity" });
    expect(input.getAttribute("aria-invalid")).toBe("true");
    const msg = document.getElementById(input.getAttribute("aria-describedby")!);
    expect(msg?.textContent).toBe("Enter at least 1");
  });
});
