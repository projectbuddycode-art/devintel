import { extensionOf, fileNameOf } from "./files";

const EXTENSION_LANGUAGE: Record<string, string> = {
  ".ts": "TypeScript",
  ".tsx": "TypeScript",
  ".js": "JavaScript",
  ".jsx": "JavaScript",
  ".mjs": "JavaScript",
  ".cjs": "JavaScript",
  ".py": "Python",
  ".go": "Go",
  ".rs": "Rust",
  ".java": "Java",
  ".rb": "Ruby",
  ".php": "PHP",
  ".sql": "SQL",
  ".prisma": "Prisma",
  ".md": "Markdown",
  ".json": "JSON",
  ".toml": "TOML",
  ".yml": "YAML",
  ".yaml": "YAML",
};

export function detectLanguage(path: string): string | null {
  const name = fileNameOf(path);
  if (name === "dockerfile") {
    return "Dockerfile";
  }
  return EXTENSION_LANGUAGE[extensionOf(path)] ?? null;
}
