import {
  asOrganizationId,
  asProfileId,
  roleAllows,
  type AccessAction,
  type Membership,
  type OrganizationRole,
} from "@devintel/types";

export class AuthorizationError extends Error {
  readonly code = "UNAUTHORIZED";

  constructor(message: string) {
    super(message);
    this.name = "AuthorizationError";
  }
}

export type UserAuthorizationContext = {
  kind: "user";
  profileId: string;
  membership: Membership | null;
};

export type ServiceAuthorizationContext = {
  kind: "service_role";
};

export type AuthorizationContext = UserAuthorizationContext | ServiceAuthorizationContext;

export const PRIVILEGED_OPERATIONS = [
  "jobs.claim",
  "jobs.complete",
  "jobs.fail",
] as const;

export type PrivilegedOperation = (typeof PRIVILEGED_OPERATIONS)[number];

export function createUserContext(input: {
  profileId: string;
  membership: Membership | null;
}): UserAuthorizationContext {
  return {
    kind: "user",
    profileId: input.profileId,
    membership: input.membership,
  };
}

export function createServiceContext(): ServiceAuthorizationContext {
  return { kind: "service_role" };
}

export function assertPrivilegedOperation(
  context: AuthorizationContext,
  operation: PrivilegedOperation,
): void {
  if (context.kind !== "service_role") {
    throw new AuthorizationError(
      `Operation ${operation} requires the service role and cannot be invoked by a user session.`,
    );
  }
}

export function assertOrganizationAccess(input: {
  context: AuthorizationContext;
  organizationId: string;
  action: AccessAction;
}): void {
  if (input.context.kind === "service_role") {
    return;
  }

  const membership = input.context.membership;
  if (!membership) {
    throw new AuthorizationError("Not a member of this organization.");
  }

  if (membership.organizationId !== asOrganizationId(input.organizationId)) {
    throw new AuthorizationError("Cross-organization access is denied.");
  }

  if (membership.profileId !== asProfileId(input.context.profileId)) {
    throw new AuthorizationError("Membership does not belong to the authenticated profile.");
  }

  if (!roleAllows(membership.role, input.action)) {
    throw new AuthorizationError(
      `Role ${membership.role} cannot perform ${input.action} in this organization.`,
    );
  }
}

export function assertProjectAccess(input: {
  context: AuthorizationContext;
  organizationId: string;
  projectOrganizationId: string;
  action: AccessAction;
}): void {
  if (input.organizationId !== input.projectOrganizationId) {
    throw new AuthorizationError("Project does not belong to the requested organization.");
  }

  assertOrganizationAccess({
    context: input.context,
    organizationId: input.organizationId,
    action: input.action,
  });
}

export function canAccessOrganization(input: {
  context: AuthorizationContext;
  organizationId: string;
  action: AccessAction;
}): boolean {
  try {
    assertOrganizationAccess(input);
    return true;
  } catch (error) {
    if (error instanceof AuthorizationError) {
      return false;
    }
    throw error;
  }
}

export function membershipFromRow(row: {
  id: string;
  organization_id: string;
  profile_id: string;
  role: OrganizationRole;
  created_at: string;
  updated_at: string;
}): Membership {
  return {
    id: row.id,
    organizationId: asOrganizationId(row.organization_id),
    profileId: asProfileId(row.profile_id),
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
