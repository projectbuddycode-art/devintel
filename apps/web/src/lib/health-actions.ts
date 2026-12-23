"use server";

import { createLocalProject } from "@/lib/catalog-store";
import { ingestFixtureRepository } from "@/lib/github-store";
import {
  applyApprovedHealthFix,
  decideHealthFinding,
  generateHealthFix,
  getHealthFinding,
  latestApproval,
  latestPatch,
  latestReport,
  latestVerification,
  listHealthWorkspace,
  markAllNotificationsRead,
  markNotificationRead,
  listOrganizationHealth,
  scanProjectHealth,
  verifyHealthFix,
  type HealthWorkspaceSnapshot,
  type StoredHealthFinding,
} from "@/lib/health-store";
import { getWorkspace } from "@/lib/workspace";
import { revalidatePath } from "next/cache";

export async function loadHealthWorkspaceAction(projectId: string): Promise<HealthWorkspaceSnapshot> {
  return listHealthWorkspace(projectId);
}

export async function markNotificationReadAction(
  notificationId: string,
  projectIds: string[],
): Promise<{ ok: true } | { ok: false; message: string }> {
  const notification = markNotificationRead(notificationId, projectIds);
  if (!notification) {
    return { ok: false, message: "Notification was not found in this workspace." };
  }
  revalidatePath("/notifications");
  revalidatePath("/activity");
  return { ok: true };
}

export async function markAllNotificationsReadAction(
  projectIds: string[],
): Promise<{ ok: true; count: number }> {
  const count = markAllNotificationsRead(projectIds);
  revalidatePath("/notifications");
  revalidatePath("/activity");
  return { ok: true, count };
}

export async function loadOrganizationHealthAction(
  projectIds: string[],
): Promise<HealthWorkspaceSnapshot> {
  return listOrganizationHealth(projectIds);
}

export async function analyzeSampleAndScanAction(
  projectId?: string,
): Promise<{ ok: true; projectId: string; scanId: string } | { ok: false; message: string }> {
  const workspace = getWorkspace();
  let project =
    (projectId ? workspace.projects.find((item) => item.id === projectId) : undefined) ??
    workspace.projects[0];
  if (!project) {
    const created = createLocalProject({ name: "Checkout Edge" });
    if (!created.ok) {
      return created;
    }
    project = created.project;
  }

  const ingested = await ingestFixtureRepository(project.id);
  if (!ingested.ok) {
    return ingested;
  }
  const scanned = await scanProjectHealth(project.id);
  if (!scanned.ok) {
    return scanned;
  }
  revalidatePath("/dashboard");
  revalidatePath("/projects");
  revalidatePath(`/projects/${project.id}`);
  revalidatePath(`/projects/${project.id}/health`);
  revalidatePath(`/projects/${project.id}/repository`);
  return { ok: true, projectId: project.id, scanId: scanned.scan.id };
}

export async function loadHealthFindingAction(
  projectId: string,
  findingId: string,
): Promise<{
  finding: StoredHealthFinding | null;
  workspace: HealthWorkspaceSnapshot;
}> {
  return {
    finding: getHealthFinding(projectId, findingId),
    workspace: listHealthWorkspace(projectId),
  };
}

export async function scanHealthAction(
  projectId: string,
): Promise<{ ok: true; scanId: string } | { ok: false; message: string }> {
  const result = await scanProjectHealth(projectId);
  if (!result.ok) {
    return result;
  }
  return { ok: true, scanId: result.scan.id };
}

export async function generateHealthFixAction(
  projectId: string,
  findingId: string,
): Promise<{ ok: true; patchId: string } | { ok: false; message: string }> {
  const result = generateHealthFix(projectId, findingId);
  if (!result.ok) {
    return result;
  }
  return { ok: true, patchId: result.patch.id };
}

export async function verifyHealthFixAction(
  projectId: string,
  findingId: string,
): Promise<{ ok: true; verificationId: string } | { ok: false; message: string }> {
  const result = verifyHealthFix(projectId, findingId);
  if (!result.ok) {
    return result;
  }
  return { ok: true, verificationId: result.verification.id };
}

export async function decideHealthFindingAction(
  projectId: string,
  findingId: string,
  decision: "approved" | "rejected" | "changes_requested",
  comment: string,
): Promise<{ ok: true; approvalId: string } | { ok: false; message: string }> {
  const result = decideHealthFinding(projectId, findingId, decision, comment.trim() ? comment : null);
  if (!result.ok) {
    return result;
  }
  return { ok: true, approvalId: result.approval.id };
}

export async function applyHealthFixAction(
  projectId: string,
  findingId: string,
): Promise<
  { ok: true; deliveryId: string; status: string; detail: string | null } | { ok: false; message: string }
> {
  const result = await applyApprovedHealthFix(projectId, findingId);
  if (!result.ok) {
    return result;
  }
  return {
    ok: true,
    deliveryId: result.delivery.id,
    status: result.delivery.status,
    detail: result.delivery.error,
  };
}

export async function loadHealthFindingDetailAction(projectId: string, findingId: string) {
  return {
    finding: getHealthFinding(projectId, findingId),
    patch: latestPatch(projectId, findingId),
    verification: latestVerification(projectId, findingId),
    report: latestReport(projectId, findingId),
    approval: latestApproval(projectId, findingId),
  };
}
