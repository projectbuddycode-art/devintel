export type ExtractedSymbol = {
  kind: "function" | "class" | "type" | "interface" | "const" | "method";
  name: string;
  startLine: number;
  signature: string;
};

export function extractSymbols(path: string, content: string): ExtractedSymbol[] {
  if (path.endsWith(".py")) {
    return matchSymbols(content, [
      [/^(?:async\s+)?def\s+(\w+)/, "function"],
      [/^class\s+(\w+)/, "class"],
    ]);
  }
  if (path.endsWith(".go")) {
    return matchSymbols(content, [
      [/^func\s+(?:\([^)]+\)\s+)?(\w+)/, "function"],
      [/^type\s+(\w+)\s+struct/, "type"],
    ]);
  }
  if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(path)) {
    return matchSymbols(content, [
      [/^(?:export\s+)?(?:async\s+)?function\s+(\w+)/, "function"],
      [/^(?:export\s+)?class\s+(\w+)/, "class"],
      [/^(?:export\s+)?interface\s+(\w+)/, "interface"],
      [/^(?:export\s+)?type\s+(\w+)\s*=/, "type"],
      [/^(?:export\s+)?(?:const|let)\s+(\w+)\s*=/, "const"],
    ]);
  }
  return [];
}

function matchSymbols(
  content: string,
  patterns: [RegExp, ExtractedSymbol["kind"]][],
): ExtractedSymbol[] {
  const symbols: ExtractedSymbol[] = [];
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  lines.forEach((line, index) => {
    const trimmed = line.trim();
    for (const [pattern, kind] of patterns) {
      const match = trimmed.match(pattern);
      const name = match?.[1];
      if (name) {
        symbols.push({
          kind,
          name,
          startLine: index + 1,
          signature: trimmed.slice(0, 180),
        });
        break;
      }
    }
  });
  return symbols;
}
