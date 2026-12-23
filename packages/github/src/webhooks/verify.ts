import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export function verifyGitHubSignature(
  rawBody: string | Uint8Array,
  signatureHeader: string | null,
  secret: string,
): boolean {
  if (!signatureHeader || !signatureHeader.startsWith("sha256=")) {
    return false;
  }
  const actualHex = signatureHeader.slice("sha256=".length);
  const expectedHex = createHmac("sha256", secret).update(rawBody).digest("hex");
  const actual = Buffer.from(actualHex, "hex");
  const expected = Buffer.from(expectedHex, "hex");
  if (actual.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(actual, expected);
}

export function hashWebhookPayload(rawBody: string | Uint8Array): string {
  return createHash("sha256").update(rawBody).digest("hex");
}

export function signGitHubPayload(rawBody: string | Uint8Array, secret: string): string {
  return `sha256=${createHmac("sha256", secret).update(rawBody).digest("hex")}`;
}
