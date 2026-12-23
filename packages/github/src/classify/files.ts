export const MAX_INDEX_FILE_BYTES = 256 * 1024;

const IGNORED_DIRECTORY_NAMES = new Set([
  "node_modules",
  "dist",
  "build",
  "out",
  ".git",
  ".next",
  ".turbo",
  "coverage",
  "vendor",
  "target",
  "__pycache__",
  ".venv",
  "venv",
  ".pnpm-store",
]);

const IGNORED_FILE_NAMES = new Set([
  "package-lock.json",
  "yarn.lock",
  "pnpm-lock.yaml",
  "bun.lock",
  "composer.lock",
  "cargo.lock",
  ".ds_store",
]);

const BINARY_EXTENSIONS = new Set([
  ".png",
  ".jpg",
  ".jpeg",
  ".gif",
  ".webp",
  ".ico",
  ".pdf",
  ".zip",
  ".gz",
  ".woff",
  ".woff2",
  ".ttf",
  ".eot",
  ".exe",
  ".dll",
  ".so",
  ".dylib",
  ".bin",
  ".wasm",
  ".mp4",
  ".mov",
]);

const SCHEMA_EXTENSIONS = new Set([".sql", ".prisma"]);
const DOC_EXTENSIONS = new Set([".md", ".mdx", ".rst", ".txt"]);
const CONFIG_NAMES = new Set([
  "package.json",
  "pyproject.toml",
  "go.mod",
  "cargo.toml",
  "gemfile",
  "composer.json",
  "pom.xml",
  "tsconfig.json",
  "next.config.ts",
  "next.config.js",
]);

export type FileClassification =
  | "source"
  | "config"
  | "schema"
  | "docs"
  | "test"
  | "generated"
  | "ignored";

export type ClassifiedPath = {
  path: string;
  classification: FileClassification;
  skip: boolean;
  reason: string | null;
};

export function extensionOf(path: string): string {
  const slash = path.lastIndexOf("/");
  const name = slash >= 0 ? path.slice(slash + 1) : path;
  const dot = name.lastIndexOf(".");
  if (dot <= 0) {
    return "";
  }
  return name.slice(dot).toLowerCase();
}

export function fileNameOf(path: string): string {
  const slash = path.lastIndexOf("/");
  return (slash >= 0 ? path.slice(slash + 1) : path).toLowerCase();
}

export function classifyPath(path: string, byteSize = 0): ClassifiedPath {
  const normalized = path.replaceAll("\\", "/");
  const segments = normalized.split("/");
  if (segments.some((segment) => IGNORED_DIRECTORY_NAMES.has(segment))) {
    return { path: normalized, classification: "ignored", skip: true, reason: "dependency or build directory" };
  }
  const name = fileNameOf(normalized);
  if (IGNORED_FILE_NAMES.has(name)) {
    return { path: normalized, classification: "ignored", skip: true, reason: "lockfile" };
  }
  const extension = extensionOf(normalized);
  if (BINARY_EXTENSIONS.has(extension)) {
    return { path: normalized, classification: "ignored", skip: true, reason: "binary" };
  }
  if (byteSize > MAX_INDEX_FILE_BYTES) {
    return { path: normalized, classification: "ignored", skip: true, reason: "file too large" };
  }
  if (name.endsWith(".min.js") || name.endsWith(".generated.ts") || name === "next-env.d.ts") {
    return { path: normalized, classification: "generated", skip: true, reason: "generated file" };
  }
  if (segments.includes("__tests__") || name.includes(".test.") || name.includes(".spec.") || segments.includes("fixtures")) {
    return { path: normalized, classification: "test", skip: false, reason: null };
  }
  if (SCHEMA_EXTENSIONS.has(extension) || normalized.includes("/migrations/") || name === "schema.prisma") {
    return { path: normalized, classification: "schema", skip: false, reason: null };
  }
  if (DOC_EXTENSIONS.has(extension)) {
    return { path: normalized, classification: "docs", skip: false, reason: null };
  }
  if (CONFIG_NAMES.has(name)) {
    return { path: normalized, classification: "config", skip: false, reason: null };
  }
  return { path: normalized, classification: "source", skip: false, reason: null };
}

export function shouldIndexPath(path: string, byteSize = 0): boolean {
  return !classifyPath(path, byteSize).skip;
}
