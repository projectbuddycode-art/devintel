import { createHash } from "node:crypto";
import { classifyPath, type FileClassification } from "../classify/files";
import {
  detectBuildSystems,
  detectFrameworks,
  detectPackageManagers,
  extractDeclaredDependencies,
  type DeclaredDependency,
} from "../classify/framework";
import { detectLanguage } from "../classify/language";
import { extractEndpoints, type ExtractedEndpoint } from "../parse/endpoints";
import { extractImports, type ExtractedImport } from "../parse/imports";
import { extractSchemaObjects, type ExtractedSchemaObject } from "../parse/schema";
import { extractSymbols, type ExtractedSymbol } from "../parse/symbols";

export type SourceFile = {
  path: string;
  content: string;
  gitSha?: string;
};

export type AnalyzedFile = {
  path: string;
  language: string | null;
  classification: FileClassification;
  contentHash: string;
  byteSize: number;
  indexed: boolean;
  skipReason: string | null;
};

export type EvidenceRecord = {
  filePath: string;
  symbol: string | null;
  contentHash: string;
  commitSha: string;
  kind: "file" | "symbol" | "import" | "endpoint" | "schema";
};

export type FileAnalysis = {
  file: AnalyzedFile;
  symbols: ExtractedSymbol[];
  imports: ExtractedImport[];
  endpoints: ExtractedEndpoint[];
  schemaObjects: ExtractedSchemaObject[];
};

export type RepositoryAnalysis = {
  commitSha: string;
  duplicate: boolean;
  languages: string[];
  frameworks: string[];
  buildSystems: string[];
  packageManagers: string[];
  dependencies: DeclaredDependency[];
  files: FileAnalysis[];
  evidence: EvidenceRecord[];
  stats: {
    fileCount: number;
    skippedCount: number;
    indexedCount: number;
    symbolCount: number;
    importCount: number;
    endpointCount: number;
    schemaCount: number;
    evidenceCount: number;
  };
};

export type AnalyzeRepositoryInput = {
  commitSha: string;
  files: SourceFile[];
  previousCommitSha?: string | null;
  previousHashes?: ReadonlyMap<string, string>;
};

export function hashContent(content: string): string {
  return createHash("sha256").update(content).digest("hex");
}

export function analyzeRepository(input: AnalyzeRepositoryInput): RepositoryAnalysis {
  if (input.previousCommitSha && input.previousCommitSha === input.commitSha) {
    return emptyAnalysis(input.commitSha, true);
  }

  const contents = new Map<string, string>();
  for (const file of input.files) {
    contents.set(file.path.replaceAll("\\", "/"), file.content);
  }
  const frameworks = detectFrameworks(contents);
  const buildSystems = detectBuildSystems(contents);
  const packageManagers = detectPackageManagers(contents);
  const dependencies = extractDeclaredDependencies(contents);
  const files: FileAnalysis[] = [];
  const evidence: EvidenceRecord[] = [];
  const languages = new Set<string>();

  for (const file of input.files) {
    const path = file.path.replaceAll("\\", "/");
    const contentHash = hashContent(file.content);
    const previous = input.previousHashes?.get(path);
    const classified = classifyPath(path, file.content.length);
    const language = classified.skip ? null : detectLanguage(path);
    if (language) {
      languages.add(language);
    }

    const analyzedFile: AnalyzedFile = {
      path,
      language,
      classification: classified.classification,
      contentHash,
      byteSize: file.content.length,
      indexed: !classified.skip,
      skipReason: classified.reason,
    };

    if (classified.skip) {
      files.push({
        file: analyzedFile,
        symbols: [],
        imports: [],
        endpoints: [],
        schemaObjects: [],
      });
      continue;
    }

    if (previous && previous === contentHash) {
      files.push({
        file: analyzedFile,
        symbols: [],
        imports: [],
        endpoints: [],
        schemaObjects: [],
      });
      evidence.push({
        filePath: path,
        symbol: null,
        contentHash,
        commitSha: input.commitSha,
        kind: "file",
      });
      continue;
    }

    const symbols = extractSymbols(path, file.content);
    const imports = extractImports(path, file.content);
    const endpoints = extractEndpoints(path, file.content);
    const schemaObjects = extractSchemaObjects(path, file.content);
    files.push({ file: analyzedFile, symbols, imports, endpoints, schemaObjects });
    evidence.push({
      filePath: path,
      symbol: null,
      contentHash,
      commitSha: input.commitSha,
      kind: "file",
    });
    for (const symbol of symbols) {
      evidence.push({
        filePath: path,
        symbol: symbol.name,
        contentHash,
        commitSha: input.commitSha,
        kind: "symbol",
      });
    }
    for (const item of imports) {
      evidence.push({
        filePath: path,
        symbol: item.specifier,
        contentHash,
        commitSha: input.commitSha,
        kind: "import",
      });
    }
    for (const endpoint of endpoints) {
      evidence.push({
        filePath: path,
        symbol: `${endpoint.method} ${endpoint.path}`,
        contentHash,
        commitSha: input.commitSha,
        kind: "endpoint",
      });
    }
    for (const object of schemaObjects) {
      evidence.push({
        filePath: path,
        symbol: object.name,
        contentHash,
        commitSha: input.commitSha,
        kind: "schema",
      });
    }
  }

  const indexed = files.filter((row) => row.file.indexed);
  return {
    commitSha: input.commitSha,
    duplicate: false,
    languages: [...languages].sort(),
    frameworks,
    buildSystems,
    packageManagers,
    dependencies,
    files,
    evidence,
    stats: {
      fileCount: files.length,
      skippedCount: files.filter((row) => !row.file.indexed).length,
      indexedCount: indexed.length,
      symbolCount: files.reduce((sum, row) => sum + row.symbols.length, 0),
      importCount: files.reduce((sum, row) => sum + row.imports.length, 0),
      endpointCount: files.reduce((sum, row) => sum + row.endpoints.length, 0),
      schemaCount: files.reduce((sum, row) => sum + row.schemaObjects.length, 0),
      evidenceCount: evidence.length,
    },
  };
}

export function mergeRepositoryAnalysis(
  previous: RepositoryAnalysis | null,
  next: RepositoryAnalysis,
  deletedPaths: readonly string[] = [],
): RepositoryAnalysis {
  if (!previous || next.duplicate) {
    return next;
  }
  const deleted = new Set(deletedPaths);
  const replaced = new Set(next.files.map((row) => row.file.path));
  const files = [
    ...previous.files.filter((row) => !deleted.has(row.file.path) && !replaced.has(row.file.path)),
    ...next.files,
  ];
  const evidence = [
    ...previous.evidence.filter((row) => !deleted.has(row.filePath) && !replaced.has(row.filePath)),
    ...next.evidence,
  ];
  const languages = [...new Set(files.flatMap((row) => (row.file.language ? [row.file.language] : [])))].sort();
  const manifestsTouched = next.files.some((row) => isManifestPath(row.file.path));
  const indexed = files.filter((row) => row.file.indexed);
  return {
    commitSha: next.commitSha,
    duplicate: false,
    languages,
    frameworks: manifestsTouched ? next.frameworks : previous.frameworks,
    buildSystems: manifestsTouched ? next.buildSystems : previous.buildSystems,
    packageManagers: manifestsTouched ? next.packageManagers : previous.packageManagers,
    dependencies: manifestsTouched ? next.dependencies : previous.dependencies,
    files,
    evidence,
    stats: {
      fileCount: files.length,
      skippedCount: files.filter((row) => !row.file.indexed).length,
      indexedCount: indexed.length,
      symbolCount: files.reduce((sum, row) => sum + row.symbols.length, 0),
      importCount: files.reduce((sum, row) => sum + row.imports.length, 0),
      endpointCount: files.reduce((sum, row) => sum + row.endpoints.length, 0),
      schemaCount: files.reduce((sum, row) => sum + row.schemaObjects.length, 0),
      evidenceCount: evidence.length,
    },
  };
}

function isManifestPath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  const name = normalized.slice(normalized.lastIndexOf("/") + 1);
  return (
    name === "package.json" ||
    name === "pyproject.toml" ||
    name === "requirements.txt" ||
    name === "go.mod" ||
    name === "Cargo.toml" ||
    name === "composer.json" ||
    name === "Gemfile"
  );
}

function emptyAnalysis(commitSha: string, duplicate: boolean): RepositoryAnalysis {
  return {
    commitSha,
    duplicate,
    languages: [],
    frameworks: [],
    buildSystems: [],
    packageManagers: [],
    dependencies: [],
    files: [],
    evidence: [],
    stats: {
      fileCount: 0,
      skippedCount: 0,
      indexedCount: 0,
      symbolCount: 0,
      importCount: 0,
      endpointCount: 0,
      schemaCount: 0,
      evidenceCount: 0,
    },
  };
}
