import { describe, expect, it } from "vitest";
import {
  isLocalDevelopmentAccessEnabled,
  isLocalTestAuthEnabled,
  LOCAL_TEST_EMAIL,
  LOCAL_TEST_PASSWORD,
  matchesLocalTestLogin,
} from "./local-auth";

describe("local test auth", () => {
  it("requires an explicit local development access flag", () => {
    expect(isLocalDevelopmentAccessEnabled({})).toBe(false);
    expect(isLocalDevelopmentAccessEnabled({ DEVINTEL_LOCAL_ACCESS: "0" })).toBe(false);
    expect(isLocalDevelopmentAccessEnabled({ DEVINTEL_LOCAL_ACCESS: "1" })).toBe(true);
  });

  it("is available only outside production when Supabase is unset", () => {
    expect(isLocalTestAuthEnabled({ NODE_ENV: "development" })).toBe(true);
    expect(isLocalTestAuthEnabled({ NODE_ENV: "test" })).toBe(true);
    expect(isLocalTestAuthEnabled({ NODE_ENV: "production" })).toBe(false);
    expect(
      isLocalTestAuthEnabled({
        NODE_ENV: "development",
        NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
        NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
      }),
    ).toBe(false);
  });

  it("accepts the local test login and rejects everything else", () => {
    expect(matchesLocalTestLogin(LOCAL_TEST_EMAIL, LOCAL_TEST_PASSWORD, { NODE_ENV: "development" })).toBe(
      true,
    );
    expect(
      matchesLocalTestLogin("DEV@devintel.local", LOCAL_TEST_PASSWORD, { NODE_ENV: "development" }),
    ).toBe(true);
    expect(matchesLocalTestLogin(LOCAL_TEST_EMAIL, "wrong-password", { NODE_ENV: "development" })).toBe(
      false,
    );
    expect(matchesLocalTestLogin(LOCAL_TEST_EMAIL, LOCAL_TEST_PASSWORD, { NODE_ENV: "production" })).toBe(
      false,
    );
  });
});
