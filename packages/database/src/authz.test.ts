import {
  asOrganizationId,
  asProfileId,
  type Membership,
} from "@devintel/types";
import { describe, expect, it } from "vitest";
import {
  assertOrganizationAccess,
  assertPrivilegedOperation,
  assertProjectAccess,
  AuthorizationError,
  canAccessOrganization,
  createServiceContext,
  createUserContext,
} from "./authz";

const orgA = asOrganizationId("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
const orgB = asOrganizationId("bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb");
const profileA = asProfileId("11111111-1111-4111-8111-111111111111");

function membership(overrides: Partial<Membership> = {}): Membership {
  return {
    id: "mem-1",
    organizationId: orgA,
    profileId: profileA,
    role: "member",
    createdAt: "2026-12-22T00:00:00.000Z",
    updatedAt: "2026-12-22T00:00:00.000Z",
    ...overrides,
  };
}

describe("organization isolation", () => {
  it("allows a member to read their organization", () => {
    const context = createUserContext({
      profileId: profileA,
      membership: membership(),
    });

    expect(
      canAccessOrganization({
        context,
        organizationId: orgA,
        action: "read",
      }),
    ).toBe(true);
  });

  it("denies a member of org A from accessing org B", () => {
    const context = createUserContext({
      profileId: profileA,
      membership: membership(),
    });

    expect(
      canAccessOrganization({
        context,
        organizationId: orgB,
        action: "read",
      }),
    ).toBe(false);

    expect(() =>
      assertOrganizationAccess({
        context,
        organizationId: orgB,
        action: "read",
      }),
    ).toThrow(AuthorizationError);
  });

  it("denies unauthenticated and non-member access", () => {
    const context = createUserContext({
      profileId: profileA,
      membership: null,
    });

    expect(
      canAccessOrganization({
        context,
        organizationId: orgA,
        action: "read",
      }),
    ).toBe(false);
  });
});

describe("role-based authorization", () => {
  it("prevents viewers from writing", () => {
    const context = createUserContext({
      profileId: profileA,
      membership: membership({ role: "viewer" }),
    });

    expect(() =>
      assertOrganizationAccess({
        context,
        organizationId: orgA,
        action: "write",
      }),
    ).toThrow(/cannot perform write/);
  });

  it("prevents members from administering", () => {
    const context = createUserContext({
      profileId: profileA,
      membership: membership({ role: "member" }),
    });

    expect(() =>
      assertOrganizationAccess({
        context,
        organizationId: orgA,
        action: "admin",
      }),
    ).toThrow(AuthorizationError);
  });

  it("allows owners to perform owner actions", () => {
    const context = createUserContext({
      profileId: profileA,
      membership: membership({ role: "owner" }),
    });

    expect(() =>
      assertOrganizationAccess({
        context,
        organizationId: orgA,
        action: "owner",
      }),
    ).not.toThrow();
  });
});

describe("project ownership", () => {
  it("rejects a project that belongs to another organization", () => {
    const context = createUserContext({
      profileId: profileA,
      membership: membership(),
    });

    expect(() =>
      assertProjectAccess({
        context,
        organizationId: orgA,
        projectOrganizationId: orgB,
        action: "read",
      }),
    ).toThrow(/does not belong/);
  });
});

describe("server-only privileged operations", () => {
  it("allows the service role to claim jobs", () => {
    expect(() => assertPrivilegedOperation(createServiceContext(), "jobs.claim")).not.toThrow();
  });

  it("rejects user sessions from privileged job mutations", () => {
    const context = createUserContext({
      profileId: profileA,
      membership: membership({ role: "owner" }),
    });

    expect(() => assertPrivilegedOperation(context, "jobs.claim")).toThrow(
      /requires the service role/,
    );
  });
});
