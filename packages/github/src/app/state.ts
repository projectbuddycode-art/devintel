import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const installStateSchema = z.object({
  organizationId: z.string().uuid(),
  projectId: z.string().uuid(),
  exp: z.number().int().positive(),
});

export type InstallState = z.infer<typeof installStateSchema>;

export function createInstallState(
  input: { organizationId: string; projectId: string },
  secret: string,
  nowMs: number = Date.now(),
): string {
  const body: InstallState = {
    organizationId: input.organizationId,
    projectId: input.projectId,
    exp: nowMs + 15 * 60 * 1000,
  };
  const encoded = Buffer.from(JSON.stringify(body)).toString("base64url");
  const mac = createHmac("sha256", secret).update(encoded).digest("base64url");
  return `${encoded}.${mac}`;
}

export function parseInstallState(
  value: string,
  secret: string,
  nowMs: number = Date.now(),
): { ok: true; state: InstallState } | { ok: false; message: string } {
  const parts = value.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, message: "Install state is malformed." };
  }
  const [encoded, mac] = parts;
  const expected = createHmac("sha256", secret).update(encoded).digest("base64url");
  const left = Buffer.from(mac);
  const right = Buffer.from(expected);
  if (left.length !== right.length || !timingSafeEqual(left, right)) {
    return { ok: false, message: "Install state signature is invalid." };
  }
  let parsedJson: unknown;
  try {
    parsedJson = JSON.parse(Buffer.from(encoded, "base64url").toString("utf8"));
  } catch {
    return { ok: false, message: "Install state payload is not valid JSON." };
  }
  const parsed = installStateSchema.safeParse(parsedJson);
  if (!parsed.success) {
    return { ok: false, message: "Install state payload is invalid." };
  }
  if (parsed.data.exp < nowMs) {
    return { ok: false, message: "Install state has expired." };
  }
  return { ok: true, state: parsed.data };
}

export function githubAppInstallUrl(appSlug: string, state: string): string {
  const url = new URL(`https://github.com/apps/${appSlug}/installations/new`);
  url.searchParams.set("state", state);
  return url.toString();
}
