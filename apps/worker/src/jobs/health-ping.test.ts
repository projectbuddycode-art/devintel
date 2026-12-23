import { describe, expect, it } from "vitest";
import { runHealthPing } from "./health-ping";

describe("runHealthPing", () => {
  it("returns a successful worker heartbeat", () => {
    const checkedAt = new Date("2026-12-22T12:00:00.000Z");
    expect(runHealthPing("worker-1", checkedAt)).toEqual({
      ok: true,
      workerId: "worker-1",
      checkedAt: "2026-12-22T12:00:00.000Z",
    });
  });
});
