import { describe, expect, it } from "vitest";
import { isOrganizationRole, roleAllows } from "./role";

describe("organization roles", () => {
  it("accepts known roles", () => {
    expect(isOrganizationRole("owner")).toBe(true);
    expect(isOrganizationRole("superadmin")).toBe(false);
  });

  it("enforces the authorization ladder", () => {
    expect(roleAllows("viewer", "read")).toBe(true);
    expect(roleAllows("viewer", "write")).toBe(false);
    expect(roleAllows("member", "write")).toBe(true);
    expect(roleAllows("member", "admin")).toBe(false);
    expect(roleAllows("admin", "admin")).toBe(true);
    expect(roleAllows("admin", "owner")).toBe(false);
    expect(roleAllows("owner", "owner")).toBe(true);
  });
});
