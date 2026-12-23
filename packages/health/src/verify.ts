import { scanRepositoryHealth } from "./scan";
import { applyPatchToFiles } from "./patch";
import type {
  HealthScanInput,
  ProposedPatch,
  VerificationCheck,
  VerificationOutcome,
} from "./types";

export function verifyPatchStatically(input: {
  scan: HealthScanInput;
  patch: ProposedPatch;
  fingerprint: string;
}): VerificationOutcome {
  const patchedFiles = applyPatchToFiles(input.scan.files, input.patch);
  const rescanned = scanRepositoryHealth({
    ...input.scan,
    files: patchedFiles,
  });
  const stillPresent = rescanned.findings.some((finding) => finding.fingerprint === input.fingerprint);
  const checks: VerificationCheck[] = [
    {
      name: "static-rescan",
      command: null,
      status: stillPresent ? "failed" : "passed",
      detail: stillPresent
        ? "The original finding fingerprint is still present after the patch."
        : "The original finding fingerprint is gone after applying the patch in memory.",
    },
    {
      name: "unit-tests",
      command: null,
      status: "skipped",
      detail: "Repository tests were not executed. Untrusted project scripts do not run in this verifier.",
    },
    {
      name: "typecheck",
      command: null,
      status: "skipped",
      detail: "Project typecheck was not executed in an isolated environment.",
    },
    {
      name: "lint",
      command: null,
      status: "skipped",
      detail: "Project lint was not executed in an isolated environment.",
    },
    {
      name: "build",
      command: null,
      status: "skipped",
      detail: "Project build was not executed.",
    },
    {
      name: "security-scan",
      command: null,
      status: stillPresent ? "failed" : "passed",
      detail: "Built-in static rules were re-run on the patched files only.",
    },
  ];

  return {
    patchHash: input.patch.hash,
    status: stillPresent ? "failed" : "passed",
    checks,
    environment: "static-rescan",
    limitations: [
      "Verification is a static re-scan of the patched files.",
      "It does not prove runtime correctness, full regression coverage, or production safety.",
      rescanned.limitations[0] ?? "Static analysis only.",
    ],
  };
}
