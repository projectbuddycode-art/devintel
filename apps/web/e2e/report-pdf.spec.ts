import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { PDFParse } from "pdf-parse";
import { ensureWorkspace } from "./helpers";

test("generates and extracts the persisted reports view as a PDF", async ({ page }, testInfo) => {
  const hydrationErrors: string[] = [];
  page.on("pageerror", (error) => {
    if (/hydration|hydrated/i.test(error.message)) {
      hydrationErrors.push(error.message);
    }
  });
  await ensureWorkspace(page);
  await page.goto("/dashboard");
  await expect(page.getByTestId("dashboard-analyze-scan")).toBeVisible();
  await page.getByTestId("dashboard-analyze-scan").click();
  await page.waitForURL(/\/projects\/[^/]+\/health$/);
  await page.goto("/reports");
  await expect(hydrationErrors).toEqual([]);
  await expect(page.getByTestId("report-explorer")).toBeVisible();
  await expect(page.getByTestId("report-export-pdf")).toBeVisible();
  await page.getByRole("button", { name: "Security assessment" }).click();

  const pdfPath = testInfo.outputPath("devintel-report.pdf");
  await page.emulateMedia({ media: "print" });
  await page.pdf({
    path: pdfPath,
    format: "A4",
    printBackground: true,
    preferCSSPageSize: true,
  });

  const bytes = await readFile(pdfPath);
  expect(bytes.byteLength).toBeGreaterThan(1_000);

  const parser = new PDFParse({ data: bytes });
  const info = await parser.getInfo({ parsePageInfo: true });
  const textResult = await parser.getText();
  await parser.destroy();

  expect(info.total).toBeGreaterThanOrEqual(1);
  expect(info.pages.every((pdfPage) => pdfPage.width > 0 && pdfPage.height > 0)).toBe(true);

  const text = textResult.text.replace(/\s+/g, " ");
  expect(text).toContain("Executive summary");
  expect(text).toMatch(/Executive project report|Reports/i);
  expect(text).toMatch(/Projects|Assessment scope|Composite score/i);
  expect(text).toMatch(/Security assessment|Software health|Requirements coverage|Architecture/i);
  expect(text).toMatch(/critical|high|medium|low|info/i);
  expect(text).toContain("Limitations and unverified areas");
});
