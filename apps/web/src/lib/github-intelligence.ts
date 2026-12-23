import type { StoredAnalysis } from "@/lib/github-store";

export type IntelligenceEvidence = {
  label: string;
  filePath: string;
  line: number | null;
  detail: string | null;
};

export type RepositoryIntelligenceView = {
  commitSha: string;
  overview: {
    indexedCount: number;
    skippedCount: number;
    languageCount: number;
    endpointCount: number;
    schemaCount: number;
    symbolCount: number;
  };
  stack: {
    languages: string[];
    frameworks: string[];
    buildSystems: string[];
    packageManagers: string[];
  };
  structure: { path: string; fileCount: number }[];
  architecture: IntelligenceEvidence[];
  apis: IntelligenceEvidence[];
  database: IntelligenceEvidence[];
  dependencies: IntelligenceEvidence[];
  businessLogic: IntelligenceEvidence[];
  skipped: IntelligenceEvidence[];
};

const AUTH_NAME = /auth|session|jwt|rbac|oauth|permission|authorize/iu;
const KNOWN_INTEGRATIONS = new Set([
  "stripe",
  "@supabase/supabase-js",
  "@supabase/ssr",
  "openai",
  "@anthropic-ai/sdk",
  "@aws-sdk/client-s3",
  "aws-sdk",
  "axios",
  "ioredis",
  "redis",
  "pg",
  "postgres",
  "mongodb",
  "mongoose",
  "prisma",
  "@prisma/client",
  "twilio",
  "firebase",
  "graphql",
  "socket.io",
  "@octokit/rest",
  "octokit",
]);
const ENTRY_PATHS = new Set([
  "src/index.ts",
  "src/index.js",
  "src/main.ts",
  "src/main.js",
  "src/server.ts",
  "src/server.js",
  "src/app.ts",
  "src/app.js",
  "app/page.tsx",
  "pages/index.tsx",
  "main.py",
  "app.py",
  "cmd/main.go",
]);

export function intelligenceFromAnalysis(analysis: StoredAnalysis | null): RepositoryIntelligenceView | null {
  if (!analysis || analysis.status === "failed") {
    return null;
  }
  const indexed = analysis.files.filter((row) => row.file.indexed);
  return {
    commitSha: analysis.commitSha,
    overview: {
      indexedCount: analysis.stats.indexedCount,
      skippedCount: analysis.stats.skippedCount,
      languageCount: analysis.languages.length,
      endpointCount: analysis.stats.endpointCount,
      schemaCount: analysis.stats.schemaCount,
      symbolCount: analysis.stats.symbolCount,
    },
    stack: {
      languages: analysis.languages,
      frameworks: analysis.frameworks,
      buildSystems: analysis.buildSystems,
      packageManagers: analysis.packageManagers,
    },
    structure: directoryCounts(indexed),
    architecture: architectureEvidence(indexed),
    apis: apiEvidence(indexed),
    database: databaseEvidence(indexed),
    dependencies: dependencyEvidence(analysis, indexed),
    businessLogic: businessLogicEvidence(indexed),
    skipped: skippedEvidence(analysis.files),
  };
}

function directoryCounts(files: StoredAnalysis["files"]): { path: string; fileCount: number }[] {
  const counts = new Map<string, number>();
  for (const row of files) {
    const slash = row.file.path.lastIndexOf("/");
    const directory = slash === -1 ? "." : row.file.path.slice(0, slash);
    counts.set(directory, (counts.get(directory) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([path, fileCount]) => ({ path, fileCount }))
    .sort((left, right) => left.path.localeCompare(right.path))
    .slice(0, 80);
}

function architectureEvidence(files: StoredAnalysis["files"]): IntelligenceEvidence[] {
  const evidence: IntelligenceEvidence[] = [];
  for (const row of files) {
    if (ENTRY_PATHS.has(row.file.path) || /(?:^|\/)(app|api|server|backend|frontend|web)(?:\/|$)/u.test(row.file.path)) {
      evidence.push({
        label: moduleRole(row.file.path),
        filePath: row.file.path,
        line: null,
        detail: row.file.classification,
      });
    }
    for (const symbol of row.symbols) {
      if (AUTH_NAME.test(symbol.name) || /(?:^|\/)auth(?:\/|$)/iu.test(row.file.path)) {
        evidence.push({
          label: `Auth symbol ${symbol.name}`,
          filePath: row.file.path,
          line: symbol.startLine,
          detail: symbol.kind,
        });
      }
    }
  }
  return uniqueEvidence(evidence).slice(0, 80);
}

function apiEvidence(files: StoredAnalysis["files"]): IntelligenceEvidence[] {
  const evidence: IntelligenceEvidence[] = [];
  for (const row of files) {
    for (const endpoint of row.endpoints) {
      evidence.push({
        label: `${endpoint.method} ${endpoint.path}`,
        filePath: row.file.path,
        line: null,
        detail: endpoint.framework,
      });
    }
  }
  return evidence;
}

function databaseEvidence(files: StoredAnalysis["files"]): IntelligenceEvidence[] {
  const evidence: IntelligenceEvidence[] = [];
  for (const row of files) {
    for (const object of row.schemaObjects) {
      evidence.push({
        label: `${object.kind} ${object.name}`,
        filePath: row.file.path,
        line: null,
        detail: object.excerpt || null,
      });
    }
  }
  return evidence;
}

function dependencyEvidence(
  analysis: StoredAnalysis,
  files: StoredAnalysis["files"],
): IntelligenceEvidence[] {
  const evidence: IntelligenceEvidence[] = analysis.dependencies.map((item) => ({
    label: item.name,
    filePath: item.sourcePath,
    line: null,
    detail: "declared",
  }));
  for (const row of files) {
    for (const item of row.imports) {
      const pkg = item.specifier.split("/")[0] ?? item.specifier;
      if (item.kind === "package" && KNOWN_INTEGRATIONS.has(pkg)) {
        evidence.push({
          label: item.specifier,
          filePath: row.file.path,
          line: null,
          detail: "import",
        });
      }
    }
  }
  return uniqueEvidence(evidence).slice(0, 120);
}

function businessLogicEvidence(files: StoredAnalysis["files"]): IntelligenceEvidence[] {
  const evidence: IntelligenceEvidence[] = [];
  for (const row of files) {
    if (row.file.classification !== "source") {
      continue;
    }
    for (const symbol of row.symbols) {
      if (symbol.kind === "function" || symbol.kind === "class" || symbol.kind === "method") {
        evidence.push({
          label: symbol.name,
          filePath: row.file.path,
          line: symbol.startLine,
          detail: symbol.kind,
        });
      }
    }
  }
  return evidence.slice(0, 80);
}

function skippedEvidence(files: StoredAnalysis["files"]): IntelligenceEvidence[] {
  return files
    .filter((row) => !row.file.indexed)
    .map((row) => ({
      label: row.file.path,
      filePath: row.file.path,
      line: null,
      detail: row.file.skipReason,
    }))
    .slice(0, 80);
}

function moduleRole(path: string): string {
  if (ENTRY_PATHS.has(path)) {
    return `Entry point ${path}`;
  }
  if (/(?:^|\/)api(?:\/|$)/u.test(path)) {
    return `API module ${path}`;
  }
  if (/(?:^|\/)(app|pages|frontend|web)(?:\/|$)/u.test(path)) {
    return `Frontend module ${path}`;
  }
  if (/(?:^|\/)(server|backend)(?:\/|$)/u.test(path)) {
    return `Backend module ${path}`;
  }
  return path;
}

function uniqueEvidence(items: IntelligenceEvidence[]): IntelligenceEvidence[] {
  const seen = new Set<string>();
  const unique: IntelligenceEvidence[] = [];
  for (const item of items) {
    const key = `${item.label}|${item.filePath}|${item.line ?? ""}|${item.detail ?? ""}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    unique.push(item);
  }
  return unique;
}
