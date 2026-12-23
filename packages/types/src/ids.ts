export type OrganizationId = string & { readonly __brand: "OrganizationId" };
export type ProjectId = string & { readonly __brand: "ProjectId" };
export type JobId = string & { readonly __brand: "JobId" };
export type ProfileId = string & { readonly __brand: "ProfileId" };

export function asOrganizationId(value: string): OrganizationId {
  return value as OrganizationId;
}

export function asProjectId(value: string): ProjectId {
  return value as ProjectId;
}

export function asJobId(value: string): JobId {
  return value as JobId;
}

export function asProfileId(value: string): ProfileId {
  return value as ProfileId;
}
