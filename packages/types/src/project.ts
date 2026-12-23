import type { OrganizationId, ProfileId, ProjectId } from "./ids";

export const PROJECT_STATUSES = ["provisioning", "active", "archived"] as const;

export type ProjectStatus = (typeof PROJECT_STATUSES)[number];

export type Project = {
  id: ProjectId;
  organizationId: OrganizationId;
  name: string;
  slug: string;
  description: string | null;
  status: ProjectStatus;
  createdBy: ProfileId | null;
  createdAt: string;
  updatedAt: string;
};

export function isProjectStatus(value: string): value is ProjectStatus {
  return (PROJECT_STATUSES as readonly string[]).includes(value);
}
