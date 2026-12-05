import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Button } from "../Button";
import { IconButton } from "../IconButton";
import { MapAttribution } from "../MapOverlays";
import { Pagination } from "../DataDisplay";

afterEach(cleanup);

describe("Button", () => {
  it("exposes its text as the accessible name and fires clicks", async () => {
    const onClick = vi.fn();
    render(
      <Button icon="search" onClick={onClick}>
        Search pharmacies
      </Button>,
    );
    await userEvent.click(screen.getByRole("button", { name: "Search pharmacies" }));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it("does not fire when disabled", async () => {
    const onClick = vi.fn();
    render(
      <Button disabled onClick={onClick}>
        Submit request
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Submit request" });
    expect((btn as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("marks loading as busy and blocks clicks while staying focusable", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Submit request
      </Button>,
    );
    const btn = screen.getByRole("button", { name: "Submit request" });
    expect(btn.getAttribute("aria-busy")).toBe("true");
    expect(btn.getAttribute("aria-disabled")).toBe("true");
    await userEvent.click(btn);
    expect(onClick).not.toHaveBeenCalled();
    btn.focus();
    expect(document.activeElement).toBe(btn);
  });
});

describe("IconButton", () => {
  it("is named by its required label", () => {
    render(<IconButton icon="notification" label="Notifications" />);
    expect(screen.getByRole("button", { name: "Notifications" })).toBeTruthy();
  });
});

describe("MapAttribution", () => {
  it("links OpenStreetMap contributors to the copyright page", () => {
    render(<MapAttribution />);
    const link = screen.getByRole("link", { name: /OpenStreetMap contributors/ });
    expect(link.getAttribute("href")).toBe("https://www.openstreetmap.org/copyright");
  });
});

describe("Pagination", () => {
  function Harness() {
    const [page, setPage] = useState(1);
    return (
      <Pagination page={page} pageCount={18} onPageChange={setPage} summary="Showing 1–12 of 214 products" />
    );
  }

  it("marks the current page and disables previous on the first page", async () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: "Page 1" }).getAttribute("aria-current")).toBe("page");
    expect((screen.getByRole("button", { name: "Previous page" }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Next page" }));
    expect(screen.getByRole("button", { name: "Page 2" }).getAttribute("aria-current")).toBe("page");
  });
});
