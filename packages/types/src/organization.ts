import type { OrganizationId, ProfileId } from "./ids";

export type Organization = {
  id: OrganizationId;
  name: string;
  slug: string;
  createdBy: ProfileId | null;
  createdAt: string;
  updatedAt: string;
};
