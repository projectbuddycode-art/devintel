import { expect, test } from "@playwright/test";
import { join } from "node:path";
import { ensureWorkspace } from "./helpers";

const checkoutPrd = join(process.cwd(), "../../packages/prd/fixtures/checkout-prd.md");

test.describe.configure({ mode: "serial" });

test("checkout PRD to alignment and Copilot proposal workflow", async ({ page }) => {
  await ensureWorkspace(page);
  const projectName = `Checkout E2E ${Date.now()}`;

  await page.getByTestId("create-project-name").fill(projectName);
  await page.getByTestId("create-project-description").fill("Controlled Playwright project");
  await expect(page.getByTestId("create-project-submit")).toBeEnabled();
  await page.getByTestId("create-project-submit").click();
  await page.waitForURL(/\/projects\/[0-9a-f-]{36}$/i);
  await expect(page.getByRole("heading", { name: projectName })).toBeVisible();
  await expect(page.getByTestId("project-nav-prd")).toBeVisible();

  await page.getByTestId("project-nav-understanding").click();
  await page.waitForURL(/\/understanding$/);
  await expect(page.getByTestId("project-brief")).toBeVisible();
  await page.getByTestId("project-nav-settings").click();
  await page.waitForURL(/\/settings$/);
  await expect(page.getByText("Project settings", { exact: true }).first()).toBeVisible();

  await page.getByTestId("project-nav-prd").click();
  await page.waitForURL(/\/prd$/);
  await page.getByTestId("prd-file").setInputFiles(checkoutPrd);
  await page.getByTestId("prd-ingest").click();
  await page.waitForURL(/\/prd\/review\/.+/);
  await expect(page.getByTestId("prd-run-status")).toHaveText(/awaiting review/i);
  await expect(page.getByTestId("prd-item-REQ-1")).toBeChecked();
  await page.getByTestId("prd-approve").click();
  await expect(page.getByTestId("prd-run-status")).toHaveText(/approved/i);

  await page.getByTestId("project-nav-requirements").click();
  await page.waitForURL(/\/requirements$/);
  await expect(page.getByTestId("requirement-row-REQ-1")).toContainText("tokenize");

  await page.getByTestId("project-nav-repository").click();
  await page.waitForURL(/\/repository$/);
  await expect(page.getByTestId("github-connect")).toBeVisible();
  await expect(page.getByTestId("github-connection-status")).toBeVisible();
  await page.getByTestId("repo-ingest-fixture").click();
  await expect(page.getByTestId("repo-list")).toContainText("checkout-edge");
  await expect(page.getByTestId("repo-intelligence-stack")).toContainText(/Express|Prisma|TypeScript/);
  await expect(page.getByTestId("repo-intelligence-api")).toContainText("/payments/tokenize");
  await expect(page.getByTestId("repo-intelligence-business")).toContainText("tokenizeCard");
  await expect(page.getByTestId("repo-intelligence-skipped")).toContainText("node_modules");
  await expect(page.getByTestId("repo-intelligence-sync")).toContainText(/succeeded|manual/);

  await page.getByTestId("project-nav-health").click();
  await page.waitForURL(/\/health$/);
  await page.getByTestId("health-scan").click();
  await expect(page.getByTestId("health-findings")).toContainText(/webhook|tokenize|unsigned/i);
  await page.getByTestId("health-finding-api.unsigned-webhook").click();
  await expect(page.getByTestId("health-business")).toContainText(/webhook/i);
  await page.getByTestId("health-generate-fix").click();
  await expect(page.getByTestId("health-patch")).toBeVisible();
  await page.getByTestId("health-verify").click();
  await expect(page.getByTestId("health-verification")).toContainText(/skipped/i);
  await expect(page.getByTestId("health-report")).toBeVisible();
  await page.getByTestId("health-approve").click();
  await expect(page.getByTestId("health-finding-status")).toContainText(/approved/i);
  await page.getByTestId("health-apply").click();
  await expect(page.getByTestId("health-finding-message")).toContainText(/GitHub write is not available|fixture/i);
  await expect(page.getByTestId("health-finding-status")).toContainText(/approved/i);

  await page.getByTestId("project-nav-intelligence").click();
  await page.waitForURL(/\/intelligence$/);
  await page.getByTestId("alignment-run-project").click();
  const findings = page.getByTestId("alignment-findings");
  await expect(findings).toContainText("REQ-1");
  await expect(findings).toContainText("partial");

  await page.getByTestId("project-nav-copilot").click();
  await page.waitForURL(/\/copilot$/);
  await page.getByTestId("copilot-new-conversation").click();
  await expect(page.getByTestId("copilot-composer")).toBeEnabled();
  await page.getByTestId("copilot-composer").fill("What is the status of REQ-1?");
  await page.getByTestId("copilot-send").click();
  await expect(page.getByTestId("copilot-messages")).toContainText("REQ-1");
  await expect(page.getByTestId("copilot-citations").first()).toContainText(/requirement:REQ-1|REQ-1/i);
  await expect(page.getByTestId("copilot-composer")).toBeEnabled();

  await page.getByTestId("copilot-composer").fill("Propose a change to REQ-1 for network tokens.");
  await page.getByTestId("copilot-send").click();
  const proposal = page.getByTestId("copilot-proposal").first();
  await expect(proposal).toContainText(/open/i);
  await page.getByTestId("copilot-proposal-reject").click();
  await expect(proposal).toContainText(/rejected/i);

  await page.getByTestId("project-nav-requirements").click();
  await expect(page.getByTestId("requirement-row-REQ-1")).toContainText("tokenize");
  await expect(page.getByTestId("requirement-row-REQ-1")).not.toContainText("network tokens");

  await page.getByTestId("project-nav-architecture").click();
  await page.waitForURL(/\/architecture$/);
  await expect(page.getByTestId("architecture-search")).toBeVisible();
  await expect(page.getByTestId("architecture-filter")).toBeVisible();

  await page.goto("/reports");
  await expect(page.getByTestId("report-explorer")).toBeVisible();
  await expect(page.getByTestId("report-export-pdf")).toBeVisible();
  await page.pdf({ format: "A4", printBackground: true, preferCSSPageSize: true });

  await page.goto("/notifications");
  await expect(page.getByTestId("notification-centre")).toBeVisible();
  await expect(page.getByTestId("notification-list")).toBeVisible();

  await page.goto("/dashboard");
  await expect(page.getByTestId("metric-projects")).toContainText(/[1-9]/);
  await expect(page.getByTestId("github-connect-panel")).toBeVisible();
  await expect(page.getByTestId("github-connect")).toBeVisible();
  await expect(page.getByTestId("dashboard-health")).toBeVisible();
  await expect(page.getByTestId("health-scan")).toBeVisible();

  await page.goto("/settings?tab=integrations");
  await expect(page.getByTestId("github-connect-panel")).toBeVisible();
  await expect(page.getByTestId("github-connection-status")).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("button", { name: "Open navigation" })).toBeVisible();
  await page.getByRole("button", { name: "Open navigation" }).click();
  await expect(page.getByRole("link", { name: "Notifications" })).toBeVisible();

  await expect(page.getByRole("link", { name: "Settings" })).toBeVisible();
  await expect(page.getByText("Sign in", { exact: true })).not.toBeVisible();
});
