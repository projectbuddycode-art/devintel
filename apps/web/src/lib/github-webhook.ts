import {
  hashWebhookPayload,
  planWebhookEvent,
  readGithubAppEnv,
  verifyGitHubSignature,
} from "@devintel/github";
import {
  applySupabaseWebhookPlan,
  markSupabaseWebhookDelivery,
  recordSupabaseWebhookDelivery,
  supabaseGithubEnabled,
} from "@/lib/github-supabase";
import { applyLocalWebhookPlan, recordWebhookDelivery } from "@/lib/github-store";
import { clientKeyFromRequest, consumeRateLimit } from "@/lib/rate-limit";
import { logger } from "@/lib/logger";

const WEBHOOK_RATE_LIMIT = 60;
const WEBHOOK_RATE_WINDOW_MS = 60_000;

export async function handleGithubWebhook(request: Request): Promise<Response> {
  const rate = consumeRateLimit(
    `github-webhook:${clientKeyFromRequest(request)}`,
    WEBHOOK_RATE_LIMIT,
    WEBHOOK_RATE_WINDOW_MS,
  );
  if (!rate.allowed) {
    logger.warn("github.webhook_rate_limited", {
      retryAfterMs: rate.retryAfterMs,
    });
    return Response.json(
      { ok: false, message: "Rate limit exceeded." },
      {
        status: 429,
        headers: {
          "Retry-After": String(Math.max(1, Math.ceil(rate.retryAfterMs / 1000))),
        },
      },
    );
  }

  const env = readGithubAppEnv();
  const raw = Buffer.from(await request.arrayBuffer());
  if (!env.configured) {
    return Response.json({ ok: false, message: env.reason }, { status: 503 });
  }

  const signature = request.headers.get("x-hub-signature-256");
  if (!verifyGitHubSignature(raw, signature, env.value.webhookSecret)) {
    return Response.json({ ok: false, message: "Invalid signature." }, { status: 401 });
  }

  const deliveryId = request.headers.get("x-github-delivery");
  const event = request.headers.get("x-github-event");
  if (!deliveryId || !event) {
    return Response.json({ ok: false, message: "Missing GitHub delivery headers." }, { status: 400 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(raw.toString("utf8"));
  } catch {
    return Response.json({ ok: false, message: "Webhook body was not JSON." }, { status: 400 });
  }

  const plan = planWebhookEvent(event, payload);
  const payloadHash = hashWebhookPayload(raw);
  const installationId = plan.kind === "ignore" ? undefined : plan.installationId;
  const action =
    plan.kind === "installation"
      ? plan.action
      : typeof payload === "object" && payload !== null && "action" in payload
        ? typeof (payload as { action: unknown }).action === "string"
          ? (payload as { action: string }).action
          : undefined
        : undefined;

  if (supabaseGithubEnabled()) {
    const recorded = await recordSupabaseWebhookDelivery({
      deliveryId,
      event,
      payloadHash,
      ...(action ? { action } : {}),
      ...(installationId ? { installationId } : {}),
    });
    if (recorded.duplicate && !recorded.retry) {
      return Response.json({ ok: true, duplicate: true });
    }
    try {
      const applied = await applySupabaseWebhookPlan(plan);
      await markSupabaseWebhookDelivery(
        deliveryId,
        plan.kind === "ignore" ? "ignored" : "processed",
      );
      return Response.json({
        ok: true,
        plan: plan.kind,
        duplicate: recorded.duplicate,
        queued: applied.queued,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Webhook processing failed.";
      await markSupabaseWebhookDelivery(deliveryId, "failed", message);
      return Response.json({ ok: false, message }, { status: 500 });
    }
  }

  const recorded = recordWebhookDelivery({
    deliveryId,
    event,
    rawBody: raw.toString("utf8"),
  });
  if (recorded.duplicate) {
    return Response.json({ ok: true, duplicate: true });
  }
  try {
    const applied = await applyLocalWebhookPlan(plan);
    return Response.json({
      ok: true,
      plan: plan.kind,
      duplicate: false,
      queued: applied.queued,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Webhook processing failed.";
    logger.error("github.webhook_local_failed", { error: message });
    return Response.json({ ok: false, message }, { status: 500 });
  }
}
