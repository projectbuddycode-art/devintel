import { asOrganizationId, asProjectId, type Project } from "@devintel/types";
import { describe, expect, it } from "vitest";
import { countByStatus, countProjectsByStatus, filterProjects } from "./catalog-metrics";

const organizationId = asOrganizationId("0e7a1d10-4c2b-4d8a-9f11-7d3c8b2a1e90");

function project(partial: Pick<Project, "id" | "name" | "slug" | "status">): Project {
  return {
    organizationId,
    description: `${partial.name} description`,
    createdBy: null,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
    ...partial,
  };
}

const catalog: Project[] = [
  project({
    id: asProjectId("11111111-1111-4111-8111-111111111111"),
    name: "Platform API",
    slug: "platform-api",
    status: "active",
  }),
  project({
    id: asProjectId("22222222-2222-4222-8222-222222222222"),
    name: "Checkout Edge",
    slug: "checkout-edge",
    status: "provisioning",
  }),
];

describe("catalog metrics", () => {
  it("counts projects by status without inventing extra buckets", () => {
    const counts = countProjectsByStatus(catalog);
    expect(counts).toHaveLength(3);
    expect(countByStatus(catalog, "active")).toBe(1);
    expect(countByStatus(catalog, "archived")).toBe(0);
  });

  it("filters by query and status", () => {
    expect(filterProjects(catalog, { query: "platform", status: "all" })).toHaveLength(1);
    expect(filterProjects(catalog, { query: "", status: "archived" })).toHaveLength(0);
    expect(filterProjects(catalog, { query: "edge", status: "provisioning" })).toHaveLength(1);
  });
});
