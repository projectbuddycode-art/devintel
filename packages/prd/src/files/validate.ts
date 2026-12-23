import {
  MAX_UPLOAD_BYTES,
  SOURCE_FORMATS,
  sourceFormatSchema,
  type SourceFormat,
} from "../schemas";

const EXTENSION_TO_FORMAT: Record<string, SourceFormat> = {
  ".pdf": "pdf",
  ".docx": "docx",
  ".txt": "txt",
  ".md": "md",
  ".markdown": "md",
  ".csv": "csv",
};

const MIME_TO_FORMAT: Partial<Record<string, SourceFormat>> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "text/plain": "txt",
  "text/markdown": "md",
  "text/csv": "csv",
};

export type FileValidationSuccess = {
  ok: true;
  format: SourceFormat;
  filename: string;
  mimeType: string;
  byteSize: number;
};

export type FileValidationFailure = {
  ok: false;
  message: string;
};

export type FileValidationResult = FileValidationSuccess | FileValidationFailure;

export function extensionOf(filename: string): string {
  const index = filename.lastIndexOf(".");
  if (index <= 0) {
    return "";
  }
  return filename.slice(index).toLowerCase();
}

export function detectSourceFormat(input: {
  filename: string;
  mimeType: string;
}): SourceFormat | null {
  const fromName = EXTENSION_TO_FORMAT[extensionOf(input.filename)];
  if (fromName) {
    return fromName;
  }
  const mime = input.mimeType.toLowerCase();
  return MIME_TO_FORMAT[mime] ?? null;
}

export function validateUpload(input: {
  filename: string;
  mimeType: string;
  byteSize: number;
}): FileValidationResult {
  const filename = input.filename.trim();
  if (filename.length === 0) {
    return { ok: false, message: "A file name is required." };
  }
  if (input.byteSize <= 0) {
    return { ok: false, message: "The file is empty." };
  }
  if (input.byteSize > MAX_UPLOAD_BYTES) {
    return {
      ok: false,
      message: `Files larger than ${MAX_UPLOAD_BYTES / (1024 * 1024)} MB are not accepted.`,
    };
  }
  const format = detectSourceFormat(input);
  if (!format) {
    return {
      ok: false,
      message: `Unsupported type. Allowed: ${SOURCE_FORMATS.join(", ")}.`,
    };
  }
  const parsed = sourceFormatSchema.safeParse(format);
  if (!parsed.success) {
    return { ok: false, message: "Unsupported source format." };
  }
  return {
    ok: true,
    format: parsed.data,
    filename,
    mimeType: input.mimeType || `application/octet-stream`,
    byteSize: input.byteSize,
  };
}
