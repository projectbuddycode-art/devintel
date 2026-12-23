import type {
  AlignmentSubject,
  ArchitectureComponent,
  CodeEndpoint,
  CodeImport,
  CodeSchemaObject,
  CodeSymbol,
  MatchedEvidence,
  TestResult,
} from "./types";

const STOPWORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "without",
  "from",
  "that",
  "this",
  "shall",
  "should",
  "must",
  "will",
  "service",
  "system",
  "when",
  "then",
  "given",
  "only",
  "into",
  "over",
  "than",
  "through",
  "returning",
  "complete",
  "allowed",
  "require",
  "requires",
]);

const PAN_PATTERNS = /\b(pan|card_number|raw_card|primary_account_number)\b/i;

export function significantTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9_/]+/g, " ")
    .split(/\s+/)
    .map((token) => token.trim())
    .filter((token) => token.length >= 4 && !STOPWORDS.has(token));
}

export function isProhibition(statement: string): boolean {
  return /\b(shall not|must not|do not|never)\b/i.test(statement) && /\b(persist|store|write|save)\b/i.test(statement);
}

function quotedPath(statement: string): string | null {
  const match = statement.match(/['"`](\/[A-Za-z0-9_/{}.:-]+)['"`]/);
  return match?.[1] ?? null;
}

function methodPath(statement: string): { method: string; path: string } | null {
  const match = statement.match(/\b(GET|POST|PUT|PATCH|DELETE)\s+(\/[^\s,]+)/i);
  const method = match?.[1];
  const path = match?.[2];
  if (!method || !path) {
    return null;
  }
  return { method: method.toUpperCase(), path };
}

function pathSegments(path: string): string[] {
  return path
    .split("/")
    .map((segment) => segment.replace(/^:/, "").toLowerCase())
    .filter((segment) => segment.length >= 3);
}

export function matchEndpoints(subject: AlignmentSubject, endpoints: readonly CodeEndpoint[]): MatchedEvidence[] {
  const explicit = methodPath(subject.statement);
  const quoted = quotedPath(subject.statement);
  const tokens = significantTokens(`${subject.title} ${subject.statement}`);
  const matched: MatchedEvidence[] = [];

  for (const endpoint of endpoints) {
    if (explicit && explicit.method === endpoint.method && explicit.path === endpoint.path) {
      matched.push(endpointEvidence(endpoint, "Declared method and path match an indexed route."));
      continue;
    }
    if (quoted && quoted === endpoint.path) {
      matched.push(endpointEvidence(endpoint, "Quoted path matches an indexed route."));
      continue;
    }
    const segments = pathSegments(endpoint.path);
    const overlap = segments.filter((segment) => tokens.includes(segment));
    if (overlap.length >= 2) {
      matched.push(
        endpointEvidence(
          endpoint,
          `Indexed route ${endpoint.method} ${endpoint.path} shares path segments [${overlap.join(", ")}] with the statement.`,
        ),
      );
    }
  }
  return matched;
}

function endpointEvidence(endpoint: CodeEndpoint, detail: string): MatchedEvidence {
  return {
    kind: "endpoint",
    structural: true,
    filePath: endpoint.filePath,
    symbol: `${endpoint.method} ${endpoint.path}`,
    contentHash: endpoint.contentHash,
    commitSha: null,
    detail,
  };
}

const GENERIC_SCHEMA_PARTS = new Set(["payment", "order", "user", "account", "status", "entry", "entries"]);

export function matchSchema(
  subject: AlignmentSubject,
  objects: readonly CodeSchemaObject[],
): MatchedEvidence[] {
  const tokens = significantTokens(`${subject.title} ${subject.statement}`);
  const matched: MatchedEvidence[] = [];
  for (const object of objects) {
    const name = object.name.toLowerCase().replace(/^public\./, "");
    const parts = name.split(/[._]/).filter((part) => part.length >= 4);
    const overlap = parts.filter((part) => tokens.some((token) => similarToken(part, token)));
    const distinctive = overlap.filter((part) => !GENERIC_SCHEMA_PARTS.has(part) && part.length >= 5);
    if (tokens.includes(name) || distinctive.length >= 1 || overlap.length >= 2) {
      matched.push({
        kind: "schema",
        structural: true,
        filePath: object.filePath,
        symbol: object.name,
        contentHash: object.contentHash,
        commitSha: null,
        detail: `Indexed ${object.kind} ${object.name} matches a domain noun in the statement.`,
      });
    }
  }
  return matched;
}

function similarToken(left: string, right: string): boolean {
  if (left === right) {
    return true;
  }
  const stem = left.slice(0, 5);
  return stem.length >= 5 && (right.startsWith(stem) || left.startsWith(right.slice(0, 5)));
}

export function matchImports(subject: AlignmentSubject, imports: readonly CodeImport[]): MatchedEvidence[] {
  const tokens = significantTokens(`${subject.title} ${subject.statement}`);
  const matched: MatchedEvidence[] = [];
  for (const item of imports) {
    const specifier = item.specifier.toLowerCase();
    if (specifier.startsWith(".") || specifier.startsWith("/")) {
      continue;
    }
    const parts = specifier.split("/").flatMap((part) => part.split("-"));
    if (parts.some((part) => tokens.includes(part) && part.length >= 5)) {
      matched.push({
        kind: "import",
        structural: true,
        filePath: item.filePath,
        symbol: item.specifier,
        contentHash: item.contentHash,
        commitSha: null,
        detail: `Package import ${item.specifier} matches a stated dependency.`,
      });
    }
  }
  return matched;
}

export function matchNameOnly(subject: AlignmentSubject, symbols: readonly CodeSymbol[]): MatchedEvidence[] {
  const tokens = significantTokens(`${subject.title} ${subject.statement}`);
  const matched: MatchedEvidence[] = [];
  for (const symbol of symbols) {
    const parts = splitIdentifier(symbol.name);
    if (parts.some((part) => part.length >= 5 && tokensOverlap(part, tokens))) {
      matched.push({
        kind: "name",
        structural: false,
        filePath: symbol.filePath,
        symbol: symbol.name,
        contentHash: symbol.contentHash,
        commitSha: null,
        detail: `Symbol ${symbol.name} overlaps a statement token. Name overlap is not sufficient evidence.`,
      });
    }
  }
  return matched;
}

function tokensOverlap(part: string, tokens: readonly string[]): boolean {
  return tokens.some(
    (token) => token === part || token === `${part}s` || part === `${token}s` || token === part.replace(/s$/, ""),
  );
}

function splitIdentifier(name: string): string[] {
  return name
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/[_-]/g, " ")
    .toLowerCase()
    .split(/\s+/)
    .filter((part) => part.length >= 3);
}

export function matchArchitecture(
  subject: AlignmentSubject,
  components: readonly ArchitectureComponent[],
): MatchedEvidence[] {
  if (components.length === 0) {
    return [];
  }
  const tokens = significantTokens(`${subject.title} ${subject.statement}`);
  return components.flatMap((component) => {
    const name = component.name.toLowerCase();
    if (!tokens.some((token) => name.includes(token) && token.length >= 6)) {
      return [];
    }
    return [
      {
        kind: "architecture" as const,
        structural: true,
        filePath: null,
        symbol: component.key,
        contentHash: null,
        commitSha: null,
        detail: `Architecture component ${component.name} is recorded for this domain.`,
      },
    ];
  });
}

export function matchTests(subject: AlignmentSubject, tests: readonly TestResult[]): MatchedEvidence[] {
  const linked = tests.filter((test) => {
    if (test.requirementRef && test.requirementRef === subject.ref) {
      return true;
    }
    return test.name.toUpperCase().includes(subject.ref.toUpperCase());
  });
  return linked.map((test) => ({
    kind: "test" as const,
    structural: test.status === "passed" || test.status === "failed",
    filePath: null,
    symbol: test.name,
    contentHash: null,
    commitSha: null,
    detail: `Supplied test ${test.name} is ${test.status}. Outcomes are not inferred.`,
  }));
}

export function matchProhibition(
  subject: AlignmentSubject,
  schemaObjects: readonly CodeSchemaObject[],
): MatchedEvidence[] {
  if (!isProhibition(subject.statement)) {
    return [];
  }
  const related = schemaObjects.filter((object) => prohibitionSchemaRelated(subject, object));
  if (related.length === 0) {
    return [];
  }
  const violations = related.filter(
    (object) => PAN_PATTERNS.test(object.excerpt) || PAN_PATTERNS.test(object.name),
  );
  if (violations.length > 0) {
    return violations.map((object) => ({
      kind: "prohibition" as const,
      structural: true,
      filePath: object.filePath,
      symbol: object.name,
      contentHash: object.contentHash,
      commitSha: null,
      detail: `Schema object ${object.name} contains a PAN-like field, which conflicts with the prohibition.`,
    }));
  }
  const first = related[0];
  if (!first) {
    return [];
  }
  return [
    {
      kind: "prohibition",
      structural: true,
      filePath: first.filePath,
      symbol: first.name,
      contentHash: first.contentHash,
      commitSha: null,
      detail: `Indexed schema ${first.name} does not declare PAN-like columns.`,
    },
  ];
}

function prohibitionSchemaRelated(subject: AlignmentSubject, object: CodeSchemaObject): boolean {
  const haystack = `${subject.title} ${subject.statement}`.toLowerCase();
  const name = object.name.toLowerCase();
  const tokens = significantTokens(haystack);
  if (tokens.some((token) => name.includes(token) && token.length >= 5)) {
    return true;
  }
  if (/\b(card|pan|payment|token|checkout)\b/.test(haystack) && /payment|token|card/.test(name)) {
    return true;
  }
  return false;
}

export function collectEvidence(
  subject: AlignmentSubject,
  input: {
    endpoints: readonly CodeEndpoint[];
    schemaObjects: readonly CodeSchemaObject[];
    imports: readonly CodeImport[];
    symbols: readonly CodeSymbol[];
    architecture: readonly ArchitectureComponent[];
    testResults: readonly TestResult[];
    commitSha: string | null;
  },
): MatchedEvidence[] {
  const evidence = [
    ...matchEndpoints(subject, input.endpoints),
    ...matchSchema(subject, input.schemaObjects),
    ...matchImports(subject, input.imports),
    ...matchProhibition(subject, input.schemaObjects),
    ...matchArchitecture(subject, input.architecture),
    ...matchTests(subject, input.testResults),
    ...matchNameOnly(subject, input.symbols),
  ];
  return evidence.map((item) => ({
    ...item,
    commitSha: item.commitSha ?? input.commitSha,
  }));
}
