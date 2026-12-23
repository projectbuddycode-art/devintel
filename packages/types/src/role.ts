export const ORGANIZATION_ROLES = ["owner", "admin", "member", "viewer"] as const;

export type OrganizationRole = (typeof ORGANIZATION_ROLES)[number];

export const ACCESS_ACTIONS = ["read", "write", "admin", "owner"] as const;

export type AccessAction = (typeof ACCESS_ACTIONS)[number];

export const ROLE_RANK: Record<OrganizationRole, number> = {
  viewer: 1,
  member: 2,
  admin: 3,
  owner: 4,
};

export const ACTION_MIN_RANK: Record<AccessAction, number> = {
  read: ROLE_RANK.viewer,
  write: ROLE_RANK.member,
  admin: ROLE_RANK.admin,
  owner: ROLE_RANK.owner,
};

export function isOrganizationRole(value: string): value is OrganizationRole {
  return (ORGANIZATION_ROLES as readonly string[]).includes(value);
}

export function roleAllows(role: OrganizationRole, action: AccessAction): boolean {
  return ROLE_RANK[role] >= ACTION_MIN_RANK[action];
}
