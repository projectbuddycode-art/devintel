import { handleGithubWebhook } from "@/lib/github-webhook";

export async function POST(request: Request): Promise<Response> {
  return handleGithubWebhook(request);
}
