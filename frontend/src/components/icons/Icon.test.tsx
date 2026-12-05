import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ICON_NAMES, Icon } from "./Icon";
import { ICONS } from "./icon-data";

describe("Icon registry", () => {
  it("contains all 74 Figma icons including filled nav variants", () => {
    expect(ICON_NAMES).toHaveLength(74);
    for (const n of ["home-fill", "medicine-fill", "blood-fill", "order-fill", "profile-fill"]) {
      expect(ICON_NAMES).toContain(n);
    }
  });

  it("uses currentColor ink only, square caps and the 24px grid", () => {
    for (const name of ICON_NAMES) {
      const { body, viewBox } = ICONS[name];
      expect(viewBox).toBe("0 0 24 24");
      expect(body).not.toMatch(/#[0-9a-f]{6}/i);
      if (body.includes("stroke-width")) expect(body).toContain('stroke-linecap="square"');
    }
  });

  it("is decorative by default and labelled when asked", () => {
    const { container, rerender } = render(<Icon name="search" />);
    expect(container.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
    rerender(<Icon name="search" label="Search" size={18} />);
    const svg = container.querySelector("svg")!;
    expect(svg.getAttribute("aria-label")).toBe("Search");
    expect(svg.getAttribute("width")).toBe("18");
  });
});
