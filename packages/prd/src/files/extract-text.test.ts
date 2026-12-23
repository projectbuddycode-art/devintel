import { describe, expect, it } from "vitest";
import { extractText } from "./extract-text";

describe("extractText", () => {
  it("reads UTF-8 markdown and text", async () => {
    const bytes = new TextEncoder().encode("# Title\n\nBody copy.");
    const markdown = await extractText(bytes, "md");
    const text = await extractText(bytes, "txt");
    expect(markdown).toEqual({ ok: true, text: "# Title\n\nBody copy." });
    expect(text).toEqual({ ok: true, text: "# Title\n\nBody copy." });
  });

  it("renders CSV as a markdown table", async () => {
    const bytes = new TextEncoder().encode("id,statement\nREQ-10,Checkout shall tokenize cards\n");
    const result = await extractText(bytes, "csv");
    expect(result.ok).toBe(true);
    if (!result.ok) {
      return;
    }
    expect(result.text).toContain("| id | statement |");
    expect(result.text).toContain("REQ-10");
  });
});
