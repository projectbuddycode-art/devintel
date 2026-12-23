import type {
  AlignmentInput,
  AlignmentSubject,
  CodeEndpoint,
  CodeEvidence,
  CodeImport,
  CodeSchemaObject,
  CodeSymbol,
} from "./types";

export type IndexedFileSlice = {
  file: {
    path: string;
    contentHash: string;
    indexed: boolean;
  };
  symbols: { name: string; kind: string; signature: string }[];
  imports: { specifier: string }[];
  endpoints: { method: string; path: string; framework: string }[];
  schemaObjects: { kind: string; name: string; excerpt: string }[];
};

export function slicesFromIndexedFiles(
  files: readonly IndexedFileSlice[],
  evidence: readonly CodeEvidence[],
  commitSha: string | null,
  extras: {
    subjects: AlignmentSubject[];
    architecture: AlignmentInput["architecture"];
    testResults: AlignmentInput["testResults"];
  },
): AlignmentInput {
  const indexed = files.filter((row) => row.file.indexed);
  const endpoints: CodeEndpoint[] = [];
  const schemaObjects: CodeSchemaObject[] = [];
  const imports: CodeImport[] = [];
  const symbols: CodeSymbol[] = [];
  for (const row of indexed) {
    for (const endpoint of row.endpoints) {
      endpoints.push({
        ...endpoint,
        filePath: row.file.path,
        contentHash: row.file.contentHash,
      });
    }
    for (const object of row.schemaObjects) {
      schemaObjects.push({
        ...object,
        filePath: row.file.path,
        contentHash: row.file.contentHash,
      });
    }
    for (const item of row.imports) {
      imports.push({
        specifier: item.specifier,
        filePath: row.file.path,
        contentHash: row.file.contentHash,
      });
    }
    for (const symbol of row.symbols) {
      symbols.push({
        ...symbol,
        filePath: row.file.path,
        contentHash: row.file.contentHash,
      });
    }
  }
  return {
    commitSha,
    subjects: extras.subjects,
    endpoints,
    schemaObjects,
    imports,
    symbols,
    evidence: [...evidence],
    architecture: extras.architecture,
    testResults: extras.testResults,
    indexedFileCount: indexed.length,
  };
}
