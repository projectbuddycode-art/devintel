import { describe, expect, it } from "vitest";
import { resolveSurfaceStatus } from "./surface-status";

describe("resolveSurfaceStatus", () => {
  it("prefers loading over every other state", () => {
    expect(
      resolveSurfaceStatus({
        isLoading: true,
        errorMessage: "failed",
        isEmpty: true,
      }),
    ).toBe("loading");
  });

  it("prefers error over empty", () => {
    expect(
      resolveSurfaceStatus({
        isLoading: false,
        errorMessage: "failed",
        isEmpty: true,
      }),
    ).toBe("error");
  });

  it("returns empty when there is no data", () => {
    expect(
      resolveSurfaceStatus({
        isLoading: false,
        errorMessage: null,
        isEmpty: true,
      }),
    ).toBe("empty");
  });

  it("returns ready when data can render", () => {
    expect(
      resolveSurfaceStatus({
        isLoading: false,
        errorMessage: null,
        isEmpty: false,
      }),
    ).toBe("ready");
  });
});
