import { collectEvidence } from "./match";
import { scoreAlignment } from "./score";
import type {
  AlignmentFinding,
  AlignmentInput,
  AlignmentResult,
  AlignmentStatus,
  MatchedEvidence,
} from "./types";

export function alignProject(input: AlignmentInput): AlignmentResult {
  const findings = input.subjects.map((subject) => {
    const evidence = collectEvidence(subject, {
      endpoints: input.endpoints,
      schemaObjects: input.schemaObjects,
      imports: input.imports,
      symbols: input.symbols,
      architecture: input.architecture,
      testResults: input.testResults,
      commitSha: input.commitSha,
    });
    return toFinding(subject, evidence, input.commitSha);
  });

  return {
    findings,
    scores: scoreAlignment(input, findings),
    commitSha: input.commitSha,
  };
}

function toFinding(
  subject: AlignmentInput["subjects"][number],
  evidence: MatchedEvidence[],
  commitSha: string | null,
): AlignmentFinding {
  const status = decideStatus(subject, evidence);
  const primary = primaryEvidence(evidence);
  return {
    requirementId: subject.id,
    requirementRef: subject.ref,
    status,
    source: "deterministic",
    severity: severityFor(status),
    title: `${subject.ref}: ${statusLabel(status)}`,
    explanation: explain(subject, status, evidence),
    filePath: primary?.filePath ?? null,
    symbol: primary?.symbol ?? null,
    contentHash: primary?.contentHash ?? null,
    commitSha: primary?.commitSha ?? commitSha,
    businessImpact: businessImpact(subject, status),
    technicalImpact: technicalImpact(status, evidence),
    confidence: confidenceFor(status, evidence),
    recommendedCorrection: correctionFor(subject, status),
    verificationSteps: verificationFor(subject, status),
    evidence,
    aiConclusion: null,
  };
}

export function decideStatus(
  subject: AlignmentInput["subjects"][number],
  evidence: MatchedEvidence[],
): AlignmentStatus {
  const prohibitionHits = evidence.filter((item) => item.kind === "prohibition");
  const prohibitionViolation = prohibitionHits.some((item) => item.detail.includes("conflicts"));
  const failedTests = evidence.filter((item) => item.kind === "test" && item.detail.includes("failed"));
  if (prohibitionViolation || failedTests.length > 0) {
    return "conflicting";
  }

  const structuralKinds = new Set(
    evidence.filter((item) => item.structural && item.kind !== "name").map((item) => item.kind),
  );
  const passingTests = evidence.filter((item) => item.kind === "test" && item.detail.includes("passed"));
  const nameOnly = evidence.some((item) => item.kind === "name");

  if (structuralKinds.size === 0) {
    return nameOnly ? "unverified" : "missing";
  }

  const criteriaSupported = subject.acceptanceCriteria.every((criterion) =>
    criterionHasSupport(criterion, evidence),
  );
  if (structuralKinds.size >= 2 && passingTests.length > 0 && criteriaSupported) {
    return "implemented";
  }
  return "partial";
}

function criterionHasSupport(criterion: string, evidence: MatchedEvidence[]): boolean {
  const structural = evidence.filter((item) => item.structural);
  if (structural.length === 0) {
    return false;
  }
  const tokens = criterion.toLowerCase();
  return structural.some((item) => {
    const haystack = `${item.detail} ${item.symbol ?? ""} ${item.filePath ?? ""}`.toLowerCase();
    if (/\btoken\b/.test(tokens) && /token/.test(haystack)) {
      return true;
    }
    if (/\bpan\b/.test(tokens) && item.kind === "prohibition") {
      return true;
    }
    return item.kind === "endpoint" || item.kind === "schema" || item.kind === "test";
  });
}

function primaryEvidence(evidence: MatchedEvidence[]): MatchedEvidence | null {
  return (
    evidence.find((item) => item.kind === "endpoint") ??
    evidence.find((item) => item.kind === "schema") ??
    evidence.find((item) => item.structural) ??
    evidence[0] ??
    null
  );
}

function severityFor(status: AlignmentStatus): AlignmentFinding["severity"] {
  switch (status) {
    case "conflicting":
      return "high";
    case "missing":
      return "medium";
    case "partial":
      return "low";
    case "unverified":
    case "implemented":
      return "info";
  }
}

function statusLabel(status: AlignmentStatus): string {
  switch (status) {
    case "implemented":
      return "implemented with tests and structural evidence";
    case "partial":
      return "partial implementation evidence";
    case "missing":
      return "missing implementation evidence";
    case "unverified":
      return "unverified; name overlap only";
    case "conflicting":
      return "conflicting evidence";
  }
}

function explain(
  subject: AlignmentInput["subjects"][number],
  status: AlignmentStatus,
  evidence: MatchedEvidence[],
): string {
  const details = evidence.map((item) => item.detail).join(" ");
  switch (status) {
    case "implemented":
      return `${subject.ref} has at least two independent structural evidence kinds and a supplied passing test. ${details}`;
    case "partial":
      return `${subject.ref} has structural code evidence, but tests or acceptance criteria are incomplete. Filename and function names were not treated as proof. ${details}`;
    case "unverified":
      return `${subject.ref} only matches a symbol or file token. That is not sufficient to mark the requirement implemented. ${details}`;
    case "missing":
      return `${subject.ref} has no matching indexed endpoint, schema object, import, architecture component, or supplied test.`;
    case "conflicting":
      return `${subject.ref} has evidence that contradicts the statement, such as a failed test or a prohibited schema field. ${details}`;
  }
}

function businessImpact(
  subject: AlignmentInput["subjects"][number],
  status: AlignmentStatus,
): string {
  if (status === "implemented") {
    return `${subject.ref} can be treated as covered for planning; remaining risk is regression.`;
  }
  if (status === "conflicting") {
    return `${subject.ref} may expose customers to a behavior the blueprint forbids.`;
  }
  if (status === "missing") {
    return `The promised capability in ${subject.ref} is not evidenced in the current index, so delivery claims should stay open.`;
  }
  return `${subject.ref} is not fully evidenced, so product claims should stay qualified.`;
}

function technicalImpact(status: AlignmentStatus, evidence: MatchedEvidence[]): string {
  const files = [...new Set(evidence.flatMap((item) => (item.filePath ? [item.filePath] : [])))];
  if (status === "implemented") {
    return `Keep the indexed routes and schema objects under review. Files: ${files.join(", ") || "none"}.`;
  }
  if (status === "conflicting") {
    return `Resolve the conflicting schema field or failed test before relying on the current commit.`;
  }
  return `Add structural evidence (HTTP route, schema object, import, or a supplied test) rather than renaming functions.`;
}

function confidenceFor(status: AlignmentStatus, evidence: MatchedEvidence[]): number {
  const structural = new Set(evidence.filter((item) => item.structural).map((item) => item.kind)).size;
  const tests = evidence.some((item) => item.kind === "test" && item.detail.includes("passed"));
  if (status === "conflicting") {
    return 0.8;
  }
  if (status === "missing") {
    return 0.7;
  }
  if (status === "unverified") {
    return 0.3;
  }
  if (status === "implemented" && tests && structural >= 2) {
    return 0.88;
  }
  if (structural >= 2) {
    return 0.72;
  }
  return 0.55;
}

function correctionFor(
  subject: AlignmentInput["subjects"][number],
  status: AlignmentStatus,
): string {
  switch (status) {
    case "implemented":
      return "No correction required from this run. Keep the linked tests in CI.";
    case "partial":
      return `Complete remaining acceptance criteria for ${subject.ref} and attach a real test result. Do not treat a similarly named function as done.`;
    case "unverified":
      return `Replace name-only symbols with an observable route, schema object, or supplied test for ${subject.ref}.`;
    case "missing":
      return `Implement ${subject.ref} as an indexed HTTP route and/or schema object that matches the statement, then supply a test result.`;
    case "conflicting":
      return `Remove or rename prohibited fields and fix failing tests linked to ${subject.ref}.`;
  }
}

function verificationFor(
  subject: AlignmentInput["subjects"][number],
  status: AlignmentStatus,
): string {
  const criteria =
    subject.acceptanceCriteria.length > 0
      ? subject.acceptanceCriteria.map((item) => `- ${item}`).join("\n")
      : `- Exercise the behavior stated in ${subject.ref}.`;
  if (status === "implemented") {
    return `Re-run the supplied tests for ${subject.ref} against the recorded commit SHA.\n${criteria}`;
  }
  return `Do not mark ${subject.ref} verified until a supplied test passes and structural evidence remains.\n${criteria}`;
}
