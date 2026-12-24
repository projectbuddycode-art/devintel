import { expect, test } from "@playwright/test";

test.describe("premium homepage", () => {
  test("renders commercial sections and working conversion routes", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/DevIntel/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Understand Your Software.");
    await expect(page.getByRole("link", { name: "Book a Demo" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Explore the Platform" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "From business intent to verified implementation." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "One intelligence layer for your entire software project." })).toBeVisible();

    await page.getByRole("link", { name: "Book a demo" }).first().click();
    await page.waitForURL(/\/demo$/);
    await expect(page.getByTestId("demo-enquiry-form")).toBeVisible();

    await page.getByTestId("demo-enquiry-submit").click();
    await expect(page.getByText("Enter your name and a valid work email.", { exact: true })).toBeVisible();

    await page.getByLabel("Name").fill("QA Founder");
    await page.getByLabel("Work email").fill("qa@example.com");
    await page.getByLabel("Company").fill("Example Company");
    await page.getByLabel("Role").fill("Founder");
    await page.getByLabel("What would you like to improve?").fill("Requirement traceability");
    await page.getByTestId("demo-enquiry-submit").click();
    await expect(page.getByTestId("demo-enquiry-success")).toBeVisible();
  });

  test("uses static fallbacks for reduced motion and unavailable WebGL", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/");
    await expect(page.locator(".hyperspeed-canvas")).toHaveClass(/hyperspeed-static-fallback/);

    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.addInitScript(() => {
      const originalGetContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (contextId: string, ...args: unknown[]) {
        if (/webgl/i.test(contextId)) return null;
        return originalGetContext.apply(this, [contextId, ...args] as never);
      } as typeof HTMLCanvasElement.prototype.getContext;
    });
    await page.reload();
    await expect(page.locator(".hyperspeed-canvas")).toHaveClass(/hyperspeed-static-fallback/);
  });

  test("has no horizontal overflow at desktop, tablet and mobile widths", async ({ page }) => {
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 1366, height: 768 },
      { width: 1024, height: 768 },
      { width: 768, height: 1024 },
      { width: 390, height: 844 },
      { width: 360, height: 800 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto("/");
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(dimensions.scrollWidth, `${viewport.width}px homepage overflow`).toBeLessThanOrEqual(dimensions.clientWidth);
    }
  });
});
