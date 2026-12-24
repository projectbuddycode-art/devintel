import { expect, test } from "@playwright/test";
import { ensureWorkspace } from "./helpers";

const viewports = [
  { width: 1440, height: 900 },
  { width: 1366, height: 768 },
  { width: 1024, height: 768 },
  { width: 768, height: 1024 },
  { width: 390, height: 844 },
  { width: 360, height: 800 },
];

test("console routes have no horizontal overflow at required widths", async ({ page }) => {
  test.setTimeout(300_000);
  await ensureWorkspace(page);

  const projectLink = page.locator('a[href^="/projects/"]').first();
  let projectPath: string | null = null;
  if (await projectLink.count()) {
    projectPath = await projectLink.getAttribute("href");
  }

  const routes = [
    "/",
    "/dashboard",
    "/projects",
    "/findings",
    "/reports",
    "/notifications",
    "/settings",
    ...(projectPath
      ? [
          projectPath,
          `${projectPath}/repository`,
          `${projectPath}/health`,
          `${projectPath}/architecture`,
        ]
      : []),
  ];

  for (const viewport of viewports) {
    await page.setViewportSize(viewport);
    for (const route of routes) {
      await page.goto(route);
      await expect(page.locator("main")).toBeVisible();
      const dimensions = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(
        dimensions.scrollWidth,
        `${route} at ${viewport.width}px horizontal overflow`,
      ).toBeLessThanOrEqual(dimensions.clientWidth);
    }
  }
});
