import type { OrganizationId, ProfileId } from "./ids";
import type { OrganizationRole } from "./role";

export type Profile = {
  id: ProfileId;
  fullName: string | null;
  avatarUrl: string | null;
  createdAt: string;
  updatedAt: string;
};

export type Membership = {
  id: string;
  organizationId: OrganizationId;
  profileId: ProfileId;
  role: OrganizationRole;
  createdAt: string;
  updatedAt: string;
};
