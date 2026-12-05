import { cleanup, render, screen } from "@testing-library/react";
import { renderToString } from "react-dom/server";
import { afterEach, describe, expect, it } from "vitest";
import { Showcase } from "./Showcase";

afterEach(cleanup);

describe("component showcase", () => {
  it("renders to static HTML without browser-only APIs", () => {
    const html = renderToString(<Showcase />);
    expect(html).toContain("MediLink BD component reference");
    expect(html).toContain('data-density="compact"');
  });

  it("renders every section and keeps ids unique", () => {
    const { container } = render(<Showcase />);
    for (const name of [
      "Actions & primitives",
      "Inputs",
      "Navigation",
      "Discovery, maps & commerce",
      "Blood network",
      "Staff data",
      "System & feedback",
      "Global states",
    ]) {
      expect(screen.getByRole("heading", { level: 2, name })).toBeTruthy();
    }
    const ids = Array.from(container.querySelectorAll("[id]")).map((el) => el.id);
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });
});
