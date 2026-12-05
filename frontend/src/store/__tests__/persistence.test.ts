import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createSeed, SCHEMA_VERSION } from "@/mock/seed";
import { setClockForTests } from "../clock";
import { useDemoStore } from "../demo-store";
import { parsePersisted, serialize, STORAGE_KEY } from "../persistence";

const NOW = Date.UTC(2026, 11, 5, 5, 30);

describe("persistence", () => {
  it("round-trips a valid payload", () => {
    const s = createSeed(NOW);
    expect(parsePersisted(serialize(s, NOW))).toEqual(s);
  });
  it.each([
    ["garbage", "{not json"],
    ["wrong envelope", JSON.stringify({ hello: 1 })],
    ["outdated version", JSON.stringify({ v: SCHEMA_VERSION - 1, savedAt: 1, state: createSeed(NOW) })],
    [
      "missing arrays",
      JSON.stringify({ v: SCHEMA_VERSION, savedAt: 1, state: { ...createSeed(NOW), orders: null } }),
    ],
    [
      "negative stock",
      JSON.stringify({
        v: SCHEMA_VERSION,
        savedAt: 1,
        state: { ...createSeed(NOW), batches: [{ onHand: -5 }] },
      }),
    ],
  ])("rejects %s", (_, raw) => {
    expect(parsePersisted(raw)).toBeNull();
  });
});

describe("demo store", () => {
  beforeEach(() => {
    window.localStorage.clear();
    setClockForTests(() => NOW);
  });
  afterEach(() => setClockForTests(null));

  it("seeds on first hydrate and recovers from corrupt storage", () => {
    window.localStorage.setItem(STORAGE_KEY, "corrupt");
    useDemoStore.getState().hydrate();
    expect(useDemoStore.getState().hydrated).toBe(true);
    expect(useDemoStore.getState().state.seededAt).toBe(NOW);
    expect(parsePersisted(window.localStorage.getItem(STORAGE_KEY))).not.toBeNull();
  });

  it("persists dispatched actions and reset restores the seed for all roles atomically", () => {
    const store = useDemoStore.getState();
    store.hydrate();
    const r = store.dispatch({ type: "plan/change", plan: "pro" });
    expect(r.ok).toBe(true);
    expect(parsePersisted(window.localStorage.getItem(STORAGE_KEY))!.account.plan).toBe("pro");
    const bad = useDemoStore.getState().dispatch({ type: "plan/change", plan: "pro" });
    expect(bad.ok).toBe(false);
    expect(useDemoStore.getState().lastError?.code).toBe("duplicate");
    useDemoStore.getState().reset();
    expect(useDemoStore.getState().state.account.plan).toBe("free");
    expect(useDemoStore.getState().state.orders.find((o) => o.id === "ML-ORD-1042")).toBeUndefined();
  });

  it("applies state from another tab", () => {
    const other = { ...createSeed(NOW), account: { ...createSeed(NOW).account, plan: "pro" as const } };
    useDemoStore.getState().receive(serialize(other, NOW));
    expect(useDemoStore.getState().state.account.plan).toBe("pro");
    useDemoStore.getState().receive("garbage");
    expect(useDemoStore.getState().state.account.plan).toBe("pro");
  });
});
