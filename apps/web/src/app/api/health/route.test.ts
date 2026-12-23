import { describe, expect, it } from "vitest";
import { GET } from "./route";

describe("health route", () => {
  it("reports process health without secrets", async () => {
    const response = await GET();
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      ok: boolean;
      service: string;
      integrations: Record<string, string>;
    };
    expect(body.ok).toBe(true);
    expect(body.service).toBe("devintel-web");
    expect(JSON.stringify(body)).not.toMatch(/service_role|private_key|SECRET/i);
  });
});
