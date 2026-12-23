import {
  asJobId,
  asOrganizationId,
  asProfileId,
  asProjectId,
  type Job,
  type Membership,
  type Organization,
  type Profile,
  type Project,
} from "@devintel/types";
import type {
  JobRow,
  MembershipRow,
  OrganizationRow,
  ProfileRow,
  ProjectRow,
} from "./schema";

export function mapOrganization(row: OrganizationRow): Organization {
  return {
    id: asOrganizationId(row.id),
    name: row.name,
    slug: row.slug,
    createdBy: row.created_by ? asProfileId(row.created_by) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProfile(row: ProfileRow): Profile {
  return {
    id: asProfileId(row.id),
    fullName: row.full_name,
    avatarUrl: row.avatar_url,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapMembership(row: MembershipRow): Membership {
  return {
    id: row.id,
    organizationId: asOrganizationId(row.organization_id),
    profileId: asProfileId(row.profile_id),
    role: row.role,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapProject(row: ProjectRow): Project {
  return {
    id: asProjectId(row.id),
    organizationId: asOrganizationId(row.organization_id),
    name: row.name,
    slug: row.slug,
    description: row.description,
    status: row.status,
    createdBy: row.created_by ? asProfileId(row.created_by) : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function mapJob(row: JobRow): Job {
  return {
    id: asJobId(row.id),
    organizationId: asOrganizationId(row.organization_id),
    projectId: row.project_id ? asProjectId(row.project_id) : null,
    kind: row.kind,
    status: row.status,
    payload: asRecord(row.payload),
    result: row.result === null ? null : asRecord(row.result),
    error: row.error,
    attempts: row.attempts,
    availableAt: row.available_at,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function asRecord(value: unknown): Record<string, never> {
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    return value as Record<string, never>;
  }

  return {};
}
