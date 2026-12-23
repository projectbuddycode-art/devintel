import { expect, test } from "@playwright/test";

test.describe("premium homepage", () => {
  test("renders commercial sections and working conversion routes", async ({ page }) => {
    await page.goto("/");
    await expect(page).toHaveTitle(/DevIntel/);
    await expect(page.getByRole("heading", { level: 1 })).toContainText("Know what your software actually delivers");
    await expect(page.getByRole("link", { name: "Book a demo" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Explore the platform" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "One intelligence layer between business intent and software execution." })).toBeVisible();
    await expect(page.getByRole("heading", { name: "From requirement traceability to controlled delivery." })).toBeVisible();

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
