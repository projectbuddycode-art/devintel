import type { SourceFormat } from "../schemas";

export type TextExtractionResult =
  | { ok: true; text: string }
  | { ok: false; message: string };

function decodeUtf8(bytes: Uint8Array): string {
  return new TextDecoder("utf-8", { fatal: false }).decode(bytes);
}

function extractCsv(text: string): string {
  const lines = text.split(/\r?\n/).filter((line) => line.trim().length > 0);
  if (lines.length === 0) {
    return "";
  }
  return lines
    .map((line, index) => {
      const cells = line.split(",").map((cell) => cell.trim().replace(/^"|"$/g, ""));
      if (index === 0) {
        return `| ${cells.join(" | ")} |\n| ${cells.map(() => "---").join(" | ")} |`;
      }
      return `| ${cells.join(" | ")} |`;
    })
    .join("\n");
}

async function extractPdf(bytes: Uint8Array): Promise<TextExtractionResult> {
  try {
    const module = (await import("pdf-parse")) as {
      PDFParse?: new (input: { data: Uint8Array }) => { getText: () => Promise<{ text: string }> };
      default?: (data: Buffer) => Promise<{ text: string }>;
    };
    if (typeof module.PDFParse === "function") {
      const parser = new module.PDFParse({ data: bytes });
      const result = await parser.getText();
      return { ok: true, text: result.text.trim() };
    }
    if (typeof module.default === "function") {
      const result = await module.default(Buffer.from(bytes));
      return { ok: true, text: result.text.trim() };
    }
    return { ok: false, message: "The PDF parser did not expose a supported API." };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "PDF text extraction failed.",
    };
  }
}

async function extractDocx(bytes: Uint8Array): Promise<TextExtractionResult> {
  try {
    const mammoth = await import("mammoth");
    const result = await mammoth.extractRawText({ buffer: Buffer.from(bytes) });
    return { ok: true, text: result.value.trim() };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "DOCX text extraction failed.",
    };
  }
}

export async function extractText(
  bytes: Uint8Array,
  format: SourceFormat,
): Promise<TextExtractionResult> {
  switch (format) {
    case "txt":
    case "md": {
      const text = decodeUtf8(bytes).trim();
      if (text.length === 0) {
        return { ok: false, message: "The document did not contain extractable text." };
      }
      return { ok: true, text };
    }
    case "csv": {
      const text = extractCsv(decodeUtf8(bytes)).trim();
      if (text.length === 0) {
        return { ok: false, message: "The CSV file did not contain extractable rows." };
      }
      return { ok: true, text };
    }
    case "pdf":
      return extractPdf(bytes);
    case "docx":
      return extractDocx(bytes);
  }
}
