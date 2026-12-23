import { describe, expect, it } from "vitest";
import { isGithubConfigured, readPublicSupabaseEnv, readServiceSupabaseEnv } from "./env";
import { mapProject } from "./mappers";

describe("readPublicSupabaseEnv", () => {
  it("reports unconfigured when values are missing", () => {
    const result = readPublicSupabaseEnv({});
    expect(result.configured).toBe(false);
  });

  it("accepts valid public credentials", () => {
    const result = readPublicSupabaseEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    });

    expect(result).toEqual({
      configured: true,
      value: {
        url: "https://example.supabase.co",
        anonKey: "anon-key",
      },
    });
  });

  it("rejects a partial public configuration", () => {
    const result = readPublicSupabaseEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    });
    expect(result.configured).toBe(false);
  });
});

describe("readServiceSupabaseEnv", () => {
  it("requires the service role key", () => {
    const result = readServiceSupabaseEnv({
      NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    });
    expect(result.configured).toBe(false);
  });
});

describe("github configuration", () => {
  it("is unconfigured without both oauth values", () => {
    expect(isGithubConfigured({ GITHUB_CLIENT_ID: "abc" })).toBe(false);
    expect(
      isGithubConfigured({
        GITHUB_CLIENT_ID: "abc",
        GITHUB_CLIENT_SECRET: "secret",
      }),
    ).toBe(true);
  });
});

describe("mapProject", () => {
  it("maps snake_case rows to domain projects", () => {
    const project = mapProject({
      id: "11111111-1111-4111-8111-111111111111",
      organization_id: "00000000-0000-4000-8000-000000000000",
      name: "Platform",
      slug: "platform",
      description: null,
      status: "active",
      created_by: null,
      created_at: "2026-12-22T00:00:00.000Z",
      updated_at: "2026-12-22T00:00:00.000Z",
    });

    expect(project.organizationId).toBe("00000000-0000-4000-8000-000000000000");
    expect(project.slug).toBe("platform");
  });
});
