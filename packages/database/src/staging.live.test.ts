import { afterAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import { createServiceClient } from "./clients";
import { readPublicSupabaseEnv, readServiceSupabaseEnv } from "./env";

const publicEnv = readPublicSupabaseEnv();
const serviceEnv = readServiceSupabaseEnv();
const live = publicEnv.configured && serviceEnv.configured;

describe.skipIf(!live)("live supabase staging", () => {
  const createdUserIds: string[] = [];
  const createdOrgIds: string[] = [];

  afterAll(async () => {
    if (!live) {
      return;
    }
    const admin = createServiceClient();
    for (const orgId of createdOrgIds) {
      await admin.from("projects").delete().eq("organization_id", orgId);
      await admin.from("organizations").delete().eq("id", orgId);
    }
    for (const userId of createdUserIds) {
      await admin.auth.admin.deleteUser(userId);
    }
  });

  it("signs up, persists a session, creates an org and project, and isolates a second org", async () => {
    if (!publicEnv.configured || !serviceEnv.configured) {
      return;
    }
    const admin = createServiceClient();
    const stamp = Date.now();
    const password = "DevIntel-live-1!";
    const userA = await admin.auth.admin.createUser({
      email: `devintel-a-${stamp}@example.test`,
      password,
      email_confirm: true,
    });
    const userB = await admin.auth.admin.createUser({
      email: `devintel-b-${stamp}@example.test`,
      password,
      email_confirm: true,
    });
    expect(userA.error).toBeNull();
    expect(userB.error).toBeNull();
    const userAId = userA.data.user?.id;
    const userBId = userB.data.user?.id;
    expect(userAId).toBeDefined();
    expect(userBId).toBeDefined();
    if (!userAId || !userBId) {
      return;
    }
    createdUserIds.push(userAId, userBId);

    const clientA = createClient(publicEnv.value.url, publicEnv.value.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signedIn = await clientA.auth.signInWithPassword({
      email: `devintel-a-${stamp}@example.test`,
      password,
    });
    expect(signedIn.error).toBeNull();
    expect(signedIn.data.session?.access_token).toBeTruthy();
    const session = await clientA.auth.getSession();
    expect(session.data.session?.user.id).toBe(userAId);

    const org = await clientA
      .from("organizations")
      .insert({
        name: `Live Org A ${stamp}`,
        slug: `live-org-a-${stamp}`,
        created_by: userAId,
      })
      .select("id")
      .maybeSingle();
    expect(org.error).toBeNull();
    const orgAId = org.data?.id;
    expect(orgAId).toBeDefined();
    if (!orgAId) {
      return;
    }
    createdOrgIds.push(orgAId);

    const membership = await clientA
      .from("memberships")
      .select("role")
      .eq("organization_id", orgAId)
      .eq("profile_id", userAId)
      .maybeSingle();
    expect(membership.data?.role).toBe("owner");

    const project = await clientA
      .from("projects")
      .insert({
        organization_id: orgAId,
        name: "Live Project",
        slug: `live-project-${stamp}`,
        status: "provisioning",
        created_by: userAId,
      })
      .select("id")
      .maybeSingle();
    expect(project.error).toBeNull();

    const signedOut = await clientA.auth.signOut();
    expect(signedOut.error).toBeNull();
    const afterSignOut = await clientA.auth.getUser();
    expect(afterSignOut.data.user).toBeNull();

    const clientB = createClient(publicEnv.value.url, publicEnv.value.anonKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const signedInB = await clientB.auth.signInWithPassword({
      email: `devintel-b-${stamp}@example.test`,
      password,
    });
    expect(signedInB.error).toBeNull();

    const hidden = await clientB.from("organizations").select("id").eq("id", orgAId);
    expect(hidden.data ?? []).toEqual([]);

    const forbidden = await clientB.from("projects").insert({
      organization_id: orgAId,
      name: "Cross tenant",
      slug: `cross-${stamp}`,
      status: "active",
      created_by: userBId,
    });
    expect(forbidden.error).not.toBeNull();
  });
});
