import { describe, expect, it } from "vitest";
import { getIntegrationState } from "./integrations";

describe("getIntegrationState", () => {
  it("reports redis and the AI gateway as unconfigured when env is empty", () => {
    expect(getIntegrationState({} as NodeJS.ProcessEnv)).toEqual({
      supabase: "unconfigured",
      github: "unconfigured",
      redis: "unconfigured",
      aiGateway: "unconfigured",
    });
  });

  it("marks redis and the gateway configured from env", () => {
    const state = getIntegrationState({
      NODE_ENV: "test",
      REDIS_URL: "redis://localhost:6379",
      AI_GATEWAY_URL: "https://gateway.example/v1",
      AI_GATEWAY_API_KEY: "test-key",
    });
    expect(state.redis).toBe("configured");
    expect(state.aiGateway).toBe("configured");
  });
});
