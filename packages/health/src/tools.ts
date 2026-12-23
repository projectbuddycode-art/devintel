export type ToolingState = {
  semgrep: { configured: boolean; reason: string };
  gitleaks: { configured: boolean; reason: string };
  osvScanner: { configured: boolean; reason: string };
};

export function readHealthTooling(env: NodeJS.ProcessEnv = process.env): ToolingState {
  return {
    semgrep: toolState(env.SEMGREP_BIN, "Semgrep CLI is not configured (SEMGREP_BIN). Built-in static patterns are used instead."),
    gitleaks: toolState(
      env.GITLEAKS_BIN,
      "Gitleaks CLI is not configured (GITLEAKS_BIN). Built-in secret patterns are used instead.",
    ),
    osvScanner: toolState(
      env.OSV_SCANNER_BIN,
      "OSV-Scanner CLI is not configured (OSV_SCANNER_BIN). Optional OSV API queries are used for declared package.json dependencies when enabled.",
    ),
  };
}

function toolState(value: string | undefined, missing: string): { configured: boolean; reason: string } {
  const trimmed = value?.trim();
  if (!trimmed) {
    return { configured: false, reason: missing };
  }
  return { configured: true, reason: trimmed };
}
