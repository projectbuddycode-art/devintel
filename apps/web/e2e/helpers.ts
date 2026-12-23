import { expect, type Page } from "@playwright/test";

export async function ensureWorkspace(page: Page): Promise<"local" | "authenticated"> {
  await page.goto("/projects");
  await page.waitForURL(/\/(projects|login|onboarding)/);

  if (!page.url().includes("/login") && !page.url().includes("/onboarding")) {
    await expect(page.getByTestId("create-project-form")).toBeVisible();
    return "local";
  }

  const email = process.env.E2E_USER_EMAIL?.trim();
  const password = process.env.E2E_USER_PASSWORD?.trim();
  if (!email || !password) {
    throw new Error(
      "Console redirected to /login. Set E2E_USER_EMAIL and E2E_USER_PASSWORD for authenticated staging.",
    );
  }

  if (page.url().includes("/login")) {
    await page.getByTestId("auth-email").fill(email);
    await page.getByTestId("auth-password").fill(password);
    await page.getByTestId("auth-submit").click();
    await page.waitForURL(/\/(dashboard|onboarding|projects)/);
  }

  if (page.url().includes("/onboarding")) {
    await page.getByTestId("onboarding-org-name").fill(`E2E Staging Org ${Date.now()}`);
    await page.getByTestId("onboarding-continue-name").click();
    await page.getByTestId("onboarding-continue-slug").click();
    await page.getByTestId("onboarding-finish").click();
    await page.waitForURL(/\/dashboard/);
  }

  await page.goto("/projects");
  await expect(page.getByTestId("create-project-form")).toBeVisible();
  return "authenticated";
}
