import { afterEach, describe, expect, it } from "vitest";
import {
  BUILD_PROJECT_PARAM,
  createLocalProject,
  getProjectById,
  getProjectStaticParams,
  listProjects,
  resetCatalogStoreForTests,
  slugifyWorkspaceName,
  updateLocalOrganization,
} from "./workspace";

afterEach(() => {
  resetCatalogStoreForTests();
});

describe("workspace catalog", () => {
  it("starts with no mock projects on the production path", () => {
    expect(listProjects()).toEqual([]);
    expect(getProjectById("11111111-1111-4111-8111-111111111111")).toBeNull();
    expect(getProjectStaticParams()).toEqual([{ projectId: BUILD_PROJECT_PARAM }]);
    expect(getProjectById(BUILD_PROJECT_PARAM)).toBeNull();
  });

  it("persists a created project in the local catalog", () => {
    const created = createLocalProject({ name: "Checkout Edge", description: "Payments" });
    expect(created.ok).toBe(true);
    if (!created.ok) {
      return;
    }
    expect(listProjects()).toHaveLength(1);
    expect(getProjectById(created.project.id)?.slug).toBe("checkout-edge");
    expect(getProjectStaticParams()).toEqual([{ projectId: BUILD_PROJECT_PARAM }]);
  });

  it("renames the local organization", () => {
    const updated = updateLocalOrganization({ name: "Helios", slug: "helios" });
    expect(updated.ok).toBe(true);
    if (!updated.ok) {
      return;
    }
    expect(updated.organization.name).toBe("Helios");
    expect(updated.organization.slug).toBe("helios");
  });

  it("returns null for an unknown project id", () => {
    expect(getProjectById("missing")).toBeNull();
  });

  it("slugifies organization names for onboarding", () => {
    expect(slugifyWorkspaceName("Northstar Labs")).toBe("northstar-labs");
    expect(slugifyWorkspaceName("  --API  ")).toBe("api");
  });
});
