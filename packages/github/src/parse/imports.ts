export type ExtractedImport = {
  specifier: string;
  kind: "package" | "relative";
};

export function extractImports(path: string, content: string): ExtractedImport[] {
  const specifiers = new Set<string>();
  if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(path)) {
    const patterns = [
      /(?:import|export)\s+(?:type\s+)?(?:[^'"\n]+from\s+)?['"]([^'"]+)['"]/g,
      /require\(\s*['"]([^'"]+)['"]\s*\)/g,
      /import\(\s*['"]([^'"]+)['"]\s*\)/g,
    ];
    for (const pattern of patterns) {
      for (const match of content.matchAll(pattern)) {
        const specifier = match[1];
        if (specifier) {
          specifiers.add(specifier);
        }
      }
    }
  }
  if (path.endsWith(".py")) {
    for (const match of content.matchAll(/^from\s+(\S+)\s+import\s+/gm)) {
      if (match[1]) {
        specifiers.add(match[1]);
      }
    }
    for (const match of content.matchAll(/^import\s+([A-Za-z0-9_.]+)/gm)) {
      if (match[1]) {
        specifiers.add(match[1]);
      }
    }
  }
  if (path.endsWith(".go")) {
    for (const match of content.matchAll(/"([^"]+)"/g)) {
      const specifier = match[1];
      if (specifier && specifier.includes(".") && !specifier.startsWith("./")) {
        specifiers.add(specifier);
      }
    }
  }

  return [...specifiers].map((specifier) => ({
    specifier,
    kind: specifier.startsWith(".") || specifier.startsWith("/") ? "relative" : "package",
  }));
}
