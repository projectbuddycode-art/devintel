import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";
import { ensureWorkspace } from "./helpers";

const criticalRoutes = [
  "/dashboard",
  "/findings",
  "/reports",
  "/notifications",
  "/approvals",
  "/settings",
  "/projects",
];

test.describe("critical route accessibility", () => {
  test("public routes have no serious or critical axe violations", async ({ page }) => {
    for (const route of ["/", "/demo", "/login"]) {
      await page.goto(route);
      await expect(page.locator("main")).toBeVisible();

      for (const viewport of [
        { width: 1440, height: 900 },
        { width: 390, height: 844 },
      ]) {
        await page.setViewportSize(viewport);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        const seriousOrCritical = results.violations.filter(
          (violation) => violation.impact === "serious" || violation.impact === "critical",
        );
        expect(seriousOrCritical, `${route} at ${viewport.width}px`).toEqual([]);
      }
    }
  });

  test("critical routes have no serious or critical axe violations", async ({ page }) => {
    await ensureWorkspace(page);

    for (const route of criticalRoutes) {
      await page.goto(route);
      await expect(page.locator("main")).toBeVisible();

      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();

      const seriousOrCritical = results.violations.filter(
        (violation) => violation.impact === "serious" || violation.impact === "critical",
      );

      expect(
        seriousOrCritical,
        `${route}: ${seriousOrCritical.map((violation) => `${violation.id} (${violation.nodes.length})`).join(", ")}`,
      ).toEqual([]);
    }
  });

  test("project overview and architecture remain accessible at desktop and mobile widths", async ({ page }) => {
    await ensureWorkspace(page);
    await page.goto("/projects");

    const projectLink = page.locator('a[href^="/projects/"]').first();
    if (await projectLink.count()) {
      await projectLink.click();
      await expect(page.locator("main")).toBeVisible();

      for (const viewport of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
        await page.setViewportSize(viewport);
        const results = await new AxeBuilder({ page })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        const seriousOrCritical = results.violations.filter(
          (violation) => violation.impact === "serious" || violation.impact === "critical",
        );
        expect(seriousOrCritical, `${viewport.width}px project overview`).toEqual([]);
      }

      await page.goto(`${new URL(page.url()).pathname}/architecture`);
      await expect(page.locator("main")).toBeVisible();
      const architecture = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      const seriousOrCritical = architecture.violations.filter(
        (violation) => violation.impact === "serious" || violation.impact === "critical",
      );
      expect(seriousOrCritical).toEqual([]);
    }
  });
});
