import { describe, expect, it } from "vitest";
import {
  finishRxUpload,
  parseCheckoutParams,
  startRxUpload,
  type RxUpload,
} from "../checkout/checkout-model";
import { stepKey } from "../orders/order-view";

const params = (q: string) => new URLSearchParams(q);

describe("checkout · simulated prescription upload", () => {
  it("parses ?demo=upload-fails without touching the stock demo", () => {
    expect(parseCheckoutParams(params("demo=upload-fails")).demoUploadFails).toBe(true);
    expect(parseCheckoutParams(params("demo=upload-fails")).demoStockChanged).toBe(false);
    expect(parseCheckoutParams(params("demo=stock-changed")).demoUploadFails).toBe(false);
  });

  it("idle → uploading → done", () => {
    const idle: RxUpload = { status: "idle" };
    const up = startRxUpload(idle, "prescription-demo.jpg");
    expect(up).toEqual({ status: "uploading", file: "prescription-demo.jpg", attempt: 1 });
    expect(finishRxUpload(up, false)).toEqual({ status: "done", file: "prescription-demo.jpg" });
  });

  it("with failFirst the first attempt errors and a retry of the same file succeeds", () => {
    const failed = finishRxUpload(startRxUpload({ status: "idle" }, "a.png"), true);
    expect(failed).toEqual({ status: "error", file: "a.png", attempt: 1 });
    const retry = startRxUpload(failed, "a.png");
    expect(retry).toEqual({ status: "uploading", file: "a.png", attempt: 2 });
    expect(finishRxUpload(retry, true)).toEqual({ status: "done", file: "a.png" });
  });

  it("choosing another file after an error starts over at attempt 1", () => {
    const failed: RxUpload = { status: "error", file: "a.png", attempt: 1 };
    expect(startRxUpload(failed, "b.png")).toEqual({ status: "uploading", file: "b.png", attempt: 1 });
  });

  it("finishing is a no-op unless an upload is running", () => {
    const done: RxUpload = { status: "done", file: "a.png" };
    expect(finishRxUpload(done, true)).toBe(done);
    expect(finishRxUpload({ status: "idle" }, false)).toEqual({ status: "idle" });
  });
});

describe("orders · timeline step identity", () => {
  it("changes when the status or title of a step changes, not its time", () => {
    const waiting = stepKey({ status: "current", title: "Waiting for Riverside to accept" });
    expect(stepKey({ status: "current", title: "Waiting for Riverside to accept" })).toBe(waiting);
    expect(stepKey({ status: "done", title: "Accepted by Riverside" })).not.toBe(waiting);
    expect(stepKey({ status: "done", title: "Courier pending" })).not.toBe(
      stepKey({ status: "upcoming", title: "Courier pending" }),
    );
  });
});
