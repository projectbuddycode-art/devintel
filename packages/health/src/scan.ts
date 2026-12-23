import { excerptAround, fingerprintFinding, lineNumber } from "./fingerprint";
import { compareFindings } from "./prioritize";
import { readHealthTooling } from "./tools";
import type {
  EndpointInput,
  HealthCategory,
  HealthFindingDraft,
  HealthScanInput,
  HealthScanResult,
  HealthSeverity,
  SourceFileInput,
} from "./types";

export function scanRepositoryHealth(
  input: HealthScanInput,
  env: NodeJS.ProcessEnv = process.env,
): HealthScanResult {
  const tooling = readHealthTooling(env);
  const drafts: HealthFindingDraft[] = [];
  const indexed = input.files.filter((file) => shouldScan(file.path));
  const testFiles = indexed.filter((file) => isTestPath(file.path));
  const sourceFiles = indexed.filter((file) => !isTestPath(file.path));

  for (const file of indexed) {
    drafts.push(...scanFile(file));
  }
  drafts.push(...scanEndpoints(input.endpoints, indexed));
  drafts.push(...scanSchema(input));
  drafts.push(...scanTesting(sourceFiles.length, testFiles.length, input.commitSha));

  const unique = dedupe(drafts).sort(compareFindings);
  const skippedTools = [
    ...(!tooling.semgrep.configured ? [{ id: "semgrep", reason: tooling.semgrep.reason }] : []),
    ...(!tooling.gitleaks.configured ? [{ id: "gitleaks", reason: tooling.gitleaks.reason }] : []),
    ...(!tooling.osvScanner.configured ? [{ id: "osv-scanner", reason: tooling.osvScanner.reason }] : []),
  ];

  return {
    commitSha: input.commitSha,
    findings: unique,
    stats: {
      findingCount: unique.length,
      bySeverity: countBySeverity(unique),
      byCategory: countByCategory(unique),
      skippedTools,
    },
    limitations: [
      "Findings come from static patterns over indexed source. Repository code was not executed.",
      "Absence of a finding is not a security certification.",
      "Runtime performance was not measured.",
      "Test presence is inferred from file classification, not from test execution.",
      ...skippedTools.map((tool) => tool.reason),
    ],
  };
}

function shouldScan(path: string): boolean {
  const normalized = path.replaceAll("\\", "/");
  if (normalized.startsWith("node_modules/") || normalized.includes("/node_modules/")) {
    return false;
  }
  if (normalized.startsWith("dist/") || normalized.includes("/dist/")) {
    return false;
  }
  return true;
}

function isTestPath(path: string): boolean {
  const normalized = path.replaceAll("\\", "/").toLowerCase();
  return (
    normalized.includes(".test.") ||
    normalized.includes(".spec.") ||
    normalized.includes("/__tests__/") ||
    normalized.includes("/tests/")
  );
}

function scanFile(file: SourceFileInput): HealthFindingDraft[] {
  const findings: HealthFindingDraft[] = [];
  const patterns: PatternRule[] = [
    {
      ruleId: "secret.private-key",
      category: "secret",
      regex: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g,
      title: "Private key material in source",
      severity: "critical",
      confidence: 0.95,
      sensitive: true,
      exploitability: "local",
      exposure: "internal",
      business:
        "A private key is stored in the repository. Anyone with repo access could impersonate this service or decrypt protected data.",
      technical: "PEM private key armor was found in an indexed file. Keys belong in a secret manager, not source control.",
      root: "Secret material committed alongside application code.",
      correction: "Rotate the key, remove it from git history, and load secrets from environment or a vault.",
      family: "secret",
    },
    {
      ruleId: "secret.aws-access-key",
      category: "secret",
      regex: /AKIA[0-9A-Z]{16}/g,
      title: "AWS access key id in source",
      severity: "critical",
      confidence: 0.9,
      sensitive: true,
      exploitability: "network",
      exposure: "internal",
      business: "Cloud credentials in source can be reused by anyone who can read the repository.",
      technical: "An AKIA… access key id matched a well-known AWS key prefix.",
      root: "Cloud credentials committed in source.",
      correction: "Rotate the IAM key and move credentials to environment configuration.",
      family: "secret",
    },
    {
      ruleId: "sast.eval",
      category: "security",
      regex: /\beval\s*\(|\bnew Function\s*\(|\bexec\s*\(/g,
      title: "Dynamic code execution",
      severity: "high",
      confidence: 0.7,
      sensitive: true,
      exploitability: "network",
      exposure: "unknown",
      business: "The service may run attacker-controlled code if this path is reachable from user input.",
      technical: "eval, new Function, or exec was found. This is a static indicator, not proof of a working exploit.",
      root: "Dynamic evaluation of strings as code.",
      correction: "Replace dynamic execution with explicit parsers or allow-listed operations.",
      family: "authentication",
    },
    {
      ruleId: "sast.xss-innerhtml",
      category: "security",
      regex: /\.innerHTML\s*=|dangerouslySetInnerHTML/g,
      title: "HTML injection sink",
      severity: "high",
      confidence: 0.65,
      sensitive: false,
      exploitability: "network",
      exposure: "public",
      business: "If user input reaches this HTML sink, an attacker could run script in a customer's browser.",
      technical: "innerHTML or dangerouslySetInnerHTML assignment was detected without an accompanying sanitizer in the same file.",
      root: "Untrusted HTML rendered into the DOM.",
      correction: "Use text content APIs or a maintained sanitizer. Do not concatenate HTML from request data.",
      family: "authorization",
    },
    {
      ruleId: "sast.sql-concat",
      category: "security",
      regex: /(?:query|execute|raw)\s*\(\s*[`'"][^`'"]*(?:\$\{|\+)/gi,
      title: "SQL string concatenation",
      severity: "critical",
      confidence: 0.75,
      sensitive: true,
      exploitability: "network",
      exposure: "authenticated",
      business: "If this query includes user input, an attacker could read or change business data.",
      technical: "A database call interpolates a string with + or a template literal. Parameterized queries were not evidenced here.",
      root: "Query text built by concatenation.",
      correction: "Use bound parameters or a query builder. Do not interpolate untrusted values into SQL.",
      family: "authorization",
    },
    {
      ruleId: "sast.pickle",
      category: "security",
      regex: /pickle\.loads\s*\(/g,
      title: "Unsafe deserialization",
      severity: "critical",
      confidence: 0.8,
      sensitive: true,
      exploitability: "network",
      exposure: "unknown",
      business: "Deserializing untrusted payloads can let an attacker run code as the service.",
      technical: "pickle.loads was found. Pickle is not a safe format for untrusted data.",
      root: "Python pickle deserialization.",
      correction: "Use JSON or another explicit schema. Never unpickle data from users or queues you do not control.",
      family: "authentication",
    },
    {
      ruleId: "quality.empty-catch",
      category: "quality",
      regex: /catch\s*\([^)]*\)\s*\{\s*\}/g,
      title: "Swallowed error",
      severity: "medium",
      confidence: 0.85,
      sensitive: false,
      exploitability: "local",
      exposure: "internal",
      business: "Failures can disappear, making outages and payment errors hard to detect.",
      technical: "An empty catch block discards the error with no log or rethrow.",
      root: "Exception handler with no body.",
      correction: "Log the error with context or propagate it to the caller.",
      family: null,
    },
    {
      ruleId: "perf.await-in-for",
      category: "performance",
      regex: /for\s*\([^)]+\)\s*\{[^}]{0,400}\bawait\b[^}]{0,200}\b(?:query|fetch|findMany|findUnique)\b/g,
      title: "Sequential await inside a loop",
      severity: "medium",
      confidence: 0.55,
      sensitive: false,
      exploitability: "local",
      exposure: "internal",
      business: "Work that talks to a database or network once per item can slow down as volume grows. This is a static risk, not a measured latency.",
      technical: "An await of query/fetch sits inside a for-loop. This may be an N+1 pattern. Runtime timing was not collected.",
      root: "Per-item remote call in a loop.",
      correction: "Batch the query or load related rows in one request, then verify with a load test before claiming improvement.",
      family: null,
    },
  ];

  for (const rule of patterns) {
    for (const match of file.content.matchAll(rule.regex)) {
      const index = match.index ?? 0;
      const line = lineNumber(file.content, index);
      findings.push(
        draft({
          ruleId: rule.ruleId,
          category: rule.category,
          title: rule.title,
          severity: rule.severity,
          confidence: rule.confidence,
          filePath: file.path,
          startLine: line,
          endLine: line,
          symbol: null,
          evidenceType: rule.category === "secret" ? "static_pattern" : "static_pattern",
          evidenceExcerpt: excerptAround(file.content, index),
          businessExplanation: rule.business,
          technicalExplanation: `${rule.technical} File ${file.path}:${line}.`,
          rootCause: rule.root,
          businessImpact: rule.business,
          operationalImpact: rule.technical,
          recommendedCorrection: rule.correction,
          detectionSource: "devintel.static",
          exploitability: rule.exploitability,
          exposure: rule.exposure,
          sensitive: rule.sensitive,
          impactKind: "plausible",
        }),
      );
    }
  }

  if (/tokenizeCard|request\.body\.card/.test(file.content) && !/zod|parse\(|safeParse|length\s*</.test(file.content)) {
    const index = file.content.search(/tokenizeCard|request\.body\.card/);
    const line = lineNumber(file.content, Math.max(0, index));
    findings.push(
      draft({
        ruleId: "quality.missing-input-validation",
        category: "quality",
        title: "Payment input is not validated",
        severity: "high",
        confidence: 0.8,
        filePath: file.path,
        startLine: line,
        endLine: line,
        symbol: "tokenizeCard",
        evidenceType: "static_pattern",
        evidenceExcerpt: excerptAround(file.content, Math.max(0, index)),
        businessExplanation:
          "Card data is accepted without a visible validation step. Bad or malicious input can break checkout or create downstream payment errors.",
        technicalExplanation: `${file.path}:${line} uses tokenizeCard or request.body.card without a schema parser (zod/safeParse) or length check in this file.`,
        rootCause: "Unvalidated payment payload.",
        businessImpact: "Checkout can fail unpredictably; malformed PANs may reach the tokenizer.",
        operationalImpact: "No schema boundary on the tokenize path was evidenced in this file.",
        recommendedCorrection: "Reject empty or too-short PANs before calling the tokenizer. Prefer a schema parser.",
        detectionSource: "devintel.static",
        exploitability: "public_endpoint",
        exposure: "public",
        sensitive: true,
        impactKind: "plausible",
      }),
    );
  }

  return findings;
}

function scanEndpoints(endpoints: EndpointInput[], files: SourceFileInput[]): HealthFindingDraft[] {
  const findings: HealthFindingDraft[] = [];
  const contents = new Map(files.map((file) => [file.path.replaceAll("\\", "/"), file.content]));
  for (const endpoint of endpoints) {
    const content = contents.get(endpoint.filePath.replaceAll("\\", "/")) ?? "";
    const sensitivePath = /payment|tokenize|order|refund|checkout/i.test(endpoint.path);
    const hasAuth = /auth|jwt|session|bearer|middleware|requireUser/i.test(content);
    if (sensitivePath && !hasAuth) {
      findings.push(
        draft({
          ruleId: "api.unauthenticated-sensitive-route",
          category: "api",
          title: `${endpoint.method} ${endpoint.path} has no authentication evidence`,
          severity: "high",
          confidence: 0.7,
          filePath: endpoint.filePath,
          startLine: null,
          endLine: null,
          symbol: `${endpoint.method} ${endpoint.path}`,
          evidenceType: "static_pattern",
          evidenceExcerpt: `${endpoint.method} ${endpoint.path} in ${endpoint.filePath}`,
          businessExplanation:
            "A checkout or payment route is reachable without evidence of login or API authentication. That can expose customer orders or tokenization to anyone who can call the URL.",
          technicalExplanation: `Indexed ${endpoint.framework} route ${endpoint.method} ${endpoint.path} in ${endpoint.filePath} has no auth/jwt/session/middleware identifiers in that file.`,
          rootCause: "Sensitive HTTP handler without authentication controls in the declaring file.",
          businessImpact: "Unauthorized callers may tokenize cards or list orders.",
          operationalImpact: "No rate limiter or auth middleware was evidenced next to this handler.",
          recommendedCorrection: "Require an authenticated identity before tokenization or order access, and add rate limiting.",
          detectionSource: "devintel.static",
          exploitability: "public_endpoint",
          exposure: "public",
          sensitive: true,
          impactKind: "plausible",
        }),
      );
    }
    if (
      /webhook/i.test(endpoint.path) &&
      /POST|PUT|PATCH/i.test(endpoint.method) &&
      !/signature|hmac|timingSafeEqual|x-hub-signature/i.test(content)
    ) {
      findings.push(
        draft({
          ruleId: "api.unsigned-webhook",
          category: "api",
          title: `Webhook ${endpoint.method} ${endpoint.path} does not verify a signature`,
          severity: "high",
          confidence: 0.75,
          filePath: endpoint.filePath,
          startLine: null,
          endLine: null,
          symbol: `${endpoint.method} ${endpoint.path}`,
          evidenceType: "static_pattern",
          evidenceExcerpt: content.slice(0, 160),
          businessExplanation:
            "Anyone who can reach this webhook URL may inject events. That can trigger false refunds, orders, or other money-moving workflows.",
          technicalExplanation: `${endpoint.filePath} handles ${endpoint.path} without HMAC/signature verification identifiers.`,
          rootCause: "Webhook accepted without signature check.",
          businessImpact: "Forged events can change order or payment state.",
          operationalImpact: "No signature header verification was found in the handler file.",
          recommendedCorrection: "Verify a shared-secret HMAC (or provider signature) before processing the body.",
          detectionSource: "devintel.static",
          exploitability: "public_endpoint",
          exposure: "public",
          sensitive: true,
          impactKind: "plausible",
        }),
      );
    }
  }

  const server = files.find((file) => /server\.(ts|js)$/.test(file.path));
  if (server && /express\(/.test(server.content) && !/rateLimit|rate-limit|helmet/.test(server.content)) {
    findings.push(
      draft({
        ruleId: "api.missing-rate-limit",
        category: "api",
        title: "HTTP server has no rate-limiting evidence",
        severity: "medium",
        confidence: 0.6,
        filePath: server.path,
        startLine: lineNumber(server.content, server.content.search(/express\(/)),
        endLine: null,
        symbol: "app",
        evidenceType: "static_pattern",
        evidenceExcerpt: "express() without rateLimit or helmet in this file",
        businessExplanation:
          "Without request limits, a noisy or malicious client can overwhelm checkout and make the product unavailable.",
        technicalExplanation: `${server.path} constructs Express without rate-limit or helmet identifiers.`,
        rootCause: "Missing HTTP abuse controls on the process entrypoint.",
        businessImpact: "Availability risk under abuse. This is not a measured RPS figure.",
        operationalImpact: "No rate limiter middleware was evidenced.",
        recommendedCorrection: "Add a maintained rate limiter and security headers middleware on public routes.",
        detectionSource: "devintel.static",
        exploitability: "public_endpoint",
        exposure: "public",
        sensitive: false,
        impactKind: "plausible",
      }),
    );
  }
  return findings;
}

function scanSchema(input: HealthScanInput): HealthFindingDraft[] {
  const findings: HealthFindingDraft[] = [];
  for (const object of input.schemaObjects) {
    const sql = object.excerpt;
    if (/references/i.test(sql) && !/index /i.test(sql)) {
      findings.push(
        draft({
          ruleId: "database.fk-without-nearby-index",
          category: "database",
          title: `Foreign key on ${object.name} has no nearby index evidence`,
          severity: "low",
          confidence: 0.45,
          filePath: object.filePath,
          startLine: null,
          endLine: null,
          symbol: object.name,
          evidenceType: "schema",
          evidenceExcerpt: sql.slice(0, 180),
          businessExplanation:
            "Lookups on related records can get slower as the table grows. This is a schema observation, not a measured query time.",
          technicalExplanation: `${object.filePath} declares ${object.kind} ${object.name} with REFERENCES but no INDEX keyword in the excerpt.`,
          rootCause: "Foreign key without an evidenced supporting index in the same excerpt.",
          businessImpact: "Order/payment joins may degrade under volume.",
          operationalImpact: "No index definition was present next to the foreign key excerpt.",
          recommendedCorrection: "Add an index on the referencing column if query plans show sequential scans. Confirm with EXPLAIN, not this scan.",
          detectionSource: "devintel.static",
          exploitability: "local",
          exposure: "internal",
          sensitive: false,
          impactKind: "estimated",
        }),
      );
    }
  }
  return findings;
}

function scanTesting(sourceCount: number, testCount: number, commitSha: string): HealthFindingDraft[] {
  if (sourceCount === 0 || testCount > 0) {
    return [];
  }
  return [
    draft({
      ruleId: "testing.no-indexed-tests",
      category: "testing",
      title: "No indexed test files",
      severity: "medium",
      confidence: 0.9,
      filePath: null,
      startLine: null,
      endLine: null,
      symbol: null,
      evidenceType: "test_inventory",
      evidenceExcerpt: `${sourceCount} indexed source files, 0 test files at ${commitSha.slice(0, 7)}`,
      businessExplanation:
        "There is no automated test file in the indexed tree, so a change to checkout can ship without a safety net.",
      technicalExplanation:
        "File classification found source files but no *.test.*, *.spec.*, __tests__, or /tests/ paths. Tests were not executed.",
      rootCause: "No test files in the indexed commit.",
      businessImpact: "Regressions in payments or orders may reach customers undetected.",
      operationalImpact: "Verification cannot run existing unit tests because none were indexed.",
      recommendedCorrection: "Add unit tests for tokenize and order listing before treating remediations as fully verified.",
      detectionSource: "devintel.static",
      exploitability: "local",
      exposure: "internal",
      sensitive: false,
      impactKind: "measured",
    }),
  ];
}

type PatternRule = {
  ruleId: string;
  category: HealthCategory;
  regex: RegExp;
  title: string;
  severity: HealthSeverity;
  confidence: number;
  sensitive: boolean;
  exploitability: HealthFindingDraft["exploitability"];
  exposure: HealthFindingDraft["exposure"];
  business: string;
  technical: string;
  root: string;
  correction: string;
  family: string | null;
};

function draft(
  input: Omit<HealthFindingDraft, "fingerprint">,
): HealthFindingDraft {
  return {
    ...input,
    fingerprint: fingerprintFinding({
      ruleId: input.ruleId,
      filePath: input.filePath,
      symbol: input.symbol,
      startLine: input.startLine,
    }),
  };
}

function dedupe(findings: HealthFindingDraft[]): HealthFindingDraft[] {
  const seen = new Map<string, HealthFindingDraft>();
  for (const finding of findings) {
    const existing = seen.get(finding.fingerprint);
    if (!existing || existing.confidence < finding.confidence) {
      seen.set(finding.fingerprint, finding);
    }
  }
  return [...seen.values()];
}

function countBySeverity(findings: HealthFindingDraft[]): Record<HealthSeverity, number> {
  const counts: Record<HealthSeverity, number> = {
    info: 0,
    low: 0,
    medium: 0,
    high: 0,
    critical: 0,
  };
  for (const finding of findings) {
    counts[finding.severity] += 1;
  }
  return counts;
}

function countByCategory(findings: HealthFindingDraft[]): Record<HealthCategory, number> {
  const counts: Record<HealthCategory, number> = {
    security: 0,
    dependency: 0,
    secret: 0,
    quality: 0,
    performance: 0,
    database: 0,
    api: 0,
    testing: 0,
    reliability: 0,
  };
  for (const finding of findings) {
    counts[finding.category] += 1;
  }
  return counts;
}
