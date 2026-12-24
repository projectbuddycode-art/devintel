import { describe, expect, it } from "vitest";
import { consolePathRequiresAuth } from "./auth-guard";

describe("auth guard", () => {
  it("protects console routes and leaves public routes open", () => {
    expect(consolePathRequiresAuth("/dashboard")).toBe(true);
    expect(consolePathRequiresAuth("/projects/abc")).toBe(true);
    expect(consolePathRequiresAuth("/onboarding")).toBe(true);
    expect(consolePathRequiresAuth("/notifications")).toBe(true);
    expect(consolePathRequiresAuth("/login")).toBe(false);
    expect(consolePathRequiresAuth("/")).toBe(false);
    expect(consolePathRequiresAuth("/api/health")).toBe(false);
    expect(consolePathRequiresAuth("/api/github/webhook")).toBe(false);
  });
});
