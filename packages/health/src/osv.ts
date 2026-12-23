import { fingerprintFinding } from "./fingerprint";
import type { DeclaredDependencyInput, HealthFindingDraft } from "./types";

type OsvFetch = typeof fetch;

export async function queryOsvAdvisories(
  dependencies: readonly DeclaredDependencyInput[],
  fetchImpl: OsvFetch = fetch,
): Promise<HealthFindingDraft[]> {
  const findings: HealthFindingDraft[] = [];
  for (const dependency of dependencies.slice(0, 40)) {
    if (!dependency.version) {
      continue;
    }
    const ecosystem = ecosystemFor(dependency.sourcePath);
    if (!ecosystem) {
      continue;
    }
    let payload: unknown;
    try {
      const response = await fetchImpl("https://api.osv.dev/v1/query", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          package: { name: dependency.name, ecosystem },
          version: dependency.version.replace(/^[\^~>=<]+/u, ""),
        }),
      });
      if (!response.ok) {
        continue;
      }
      payload = await response.json();
    } catch {
      continue;
    }
    const vulns = vulnsFrom(payload);
    for (const vuln of vulns) {
      findings.push({
        fingerprint: fingerprintFinding({
          ruleId: `dependency.osv.${vuln.id}`,
          filePath: dependency.sourcePath,
          symbol: dependency.name,
          startLine: null,
        }),
        ruleId: `dependency.osv.${vuln.id}`,
        category: "dependency",
        title: `${dependency.name} has advisory ${vuln.id}`,
        businessExplanation: `${dependency.name} ${dependency.version} is listed in OSV as ${vuln.summary}. This is an advisory match, not proof that the running service is exploitable.`,
        technicalExplanation: `OSV returned ${vuln.id} for ${ecosystem}:${dependency.name}@${dependency.version}. Source: ${dependency.sourcePath}.`,
        severity: vuln.severity,
        confidence: 0.7,
        evidenceType: "dependency_advisory",
        filePath: dependency.sourcePath,
        startLine: null,
        endLine: null,
        symbol: dependency.name,
        rootCause: "Declared dependency version matches an OSV advisory.",
        businessImpact: "A known issue in a library the project declared. Exploitability depends on how the package is used.",
        operationalImpact: vuln.summary,
        recommendedCorrection: `Upgrade ${dependency.name} to a version that OSV does not list for this advisory, then re-scan.`,
        detectionSource: "osv.dev",
        exploitability: "unknown",
        exposure: "unknown",
        sensitive: false,
        impactKind: "plausible",
        evidenceExcerpt: vuln.summary,
      });
    }
  }
  return findings;
}

function ecosystemFor(sourcePath: string): "npm" | "PyPI" | "Go" | null {
  const name = sourcePath.replaceAll("\\", "/").split("/").at(-1) ?? "";
  if (name === "package.json") {
    return "npm";
  }
  if (name === "requirements.txt" || name === "pyproject.toml") {
    return "PyPI";
  }
  if (name === "go.mod") {
    return "Go";
  }
  return null;
}

function vulnsFrom(payload: unknown): { id: string; summary: string; severity: HealthFindingDraft["severity"] }[] {
  if (typeof payload !== "object" || payload === null || !("vulns" in payload)) {
    return [];
  }
  const vulns = (payload as { vulns: unknown }).vulns;
  if (!Array.isArray(vulns)) {
    return [];
  }
  const results: { id: string; summary: string; severity: HealthFindingDraft["severity"] }[] = [];
  for (const item of vulns) {
    if (typeof item !== "object" || item === null) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const id = typeof record["id"] === "string" ? record["id"] : null;
    const summary = typeof record["summary"] === "string" ? record["summary"] : "OSV advisory";
    if (!id) {
      continue;
    }
    results.push({ id, summary, severity: "high" });
  }
  return results;
}
