import { describe, expect, it } from "vitest";

describe("test harness", () => {
  it("runs unit tests in jsdom", () => {
    expect(typeof window).toBe("object");
  });
});
