import { describe, expect, it } from "vitest";
import { APP_NAV_ITEMS, isNavActive } from "./nav-items";

describe("isNavActive", () => {
  it("matches the dashboard only on the dashboard path", () => {
    expect(isNavActive("/dashboard", "/dashboard")).toBe(true);
    expect(isNavActive("/projects", "/dashboard")).toBe(false);
    expect(isNavActive("/", "/dashboard")).toBe(false);
  });

  it("treats nested project routes as Projects", () => {
    expect(isNavActive("/projects", "/projects")).toBe(true);
    expect(isNavActive("/projects/abc/intelligence", "/projects")).toBe(true);
    expect(isNavActive("/settings", "/projects")).toBe(false);
  });

  it("exposes workspace and management destinations", () => {
    expect(APP_NAV_ITEMS.map((item) => item.href)).toEqual([
      "/dashboard",
      "/projects",
      "/findings",
      "/approvals",
      "/activity",
      "/notifications",
      "/reports",
      "/settings",
    ]);
  });

  it("does not treat findings as a project route", () => {
    expect(isNavActive("/findings", "/projects")).toBe(false);
    expect(isNavActive("/findings", "/findings")).toBe(true);
  });
});
