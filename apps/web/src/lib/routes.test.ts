import { describe, expect, it } from "vitest";
import {
  PATHS,
  PROJECT_SURFACES,
  isProjectSurfaceActive,
  projectPath,
} from "./routes";

describe("project routes", () => {
  it("builds overview without a trailing segment", () => {
    expect(projectPath("abc")).toBe("/projects/abc");
  });

  it("builds nested surfaces", () => {
    expect(projectPath("abc", "prd")).toBe("/projects/abc/prd");
    expect(projectPath("abc", "pull-requests")).toBe("/projects/abc/pull-requests");
  });

  it("treats overview as an exact match", () => {
    expect(isProjectSurfaceActive("/projects/abc", "abc", "overview")).toBe(true);
    expect(isProjectSurfaceActive("/projects/abc/prd", "abc", "overview")).toBe(false);
  });

  it("treats nested surfaces as prefix matches", () => {
    expect(isProjectSurfaceActive("/projects/abc/prd", "abc", "prd")).toBe(true);
  });

  it("covers the Phase 2 project workspace", () => {
    expect(PROJECT_SURFACES.map((surface) => surface.id)).toEqual([
      "overview",
      "understanding",
      "prd",
      "requirements",
      "repository",
      "health",
      "architecture",
      "intelligence",
      "pull-requests",
      "copilot",
      "tracking",
      "settings",
    ]);
  });

  it("exposes public and console entry points", () => {
    expect(PATHS.home).toBe("/");
    expect(PATHS.login).toBe("/login");
    expect(PATHS.signup).toBe("/signup");
    expect(PATHS.onboarding).toBe("/onboarding");
    expect(PATHS.dashboard).toBe("/dashboard");
  });
});
