import { roleAllows, type OrganizationRole } from "@devintel/types";

export function canViewFindings(role: OrganizationRole): boolean {
  return roleAllows(role, "read");
}

export function canGenerateFix(role: OrganizationRole): boolean {
  return roleAllows(role, "write");
}

export function canRunVerification(role: OrganizationRole): boolean {
  return roleAllows(role, "write");
}

export function canRequestApproval(role: OrganizationRole): boolean {
  return roleAllows(role, "write");
}

export function canApproveRemediation(role: OrganizationRole, sensitive: boolean): boolean {
  if (sensitive) {
    return roleAllows(role, "owner");
  }
  return roleAllows(role, "admin");
}

export function canRejectRemediation(role: OrganizationRole): boolean {
  return roleAllows(role, "admin");
}

export function canApplyToGithub(role: OrganizationRole): boolean {
  return roleAllows(role, "admin");
}

export function approvalIsStale(input: {
  approvedPatchHash: string;
  currentPatchHash: string;
  approvedBaseSha: string;
  currentCommitSha: string;
}): boolean {
  return (
    input.approvedPatchHash !== input.currentPatchHash || input.approvedBaseSha !== input.currentCommitSha
  );
}
