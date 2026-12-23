"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import {
  applyHealthFixAction,
  decideHealthFindingAction,
  generateHealthFixAction,
  loadHealthFindingDetailAction,
  verifyHealthFixAction,
} from "@/lib/health-actions";
import type {
  StoredApproval,
  StoredApprovalReport,
  StoredHealthFinding,
  StoredHealthPatch,
  StoredVerification,
} from "@/lib/health-store";
import { useState } from "react";

type HealthFindingDetailProps = {
  projectId: string;
  initialFinding: StoredHealthFinding;
  initialPatch: StoredHealthPatch | null;
  initialVerification: StoredVerification | null;
  initialReport: StoredApprovalReport | null;
  initialApproval: StoredApproval | null;
};

export function HealthFindingDetail({
  projectId,
  initialFinding,
  initialPatch,
  initialVerification,
  initialReport,
  initialApproval,
}: HealthFindingDetailProps) {
  const [finding, setFinding] = useState(initialFinding);
  const [patch, setPatch] = useState(initialPatch);
  const [verification, setVerification] = useState(initialVerification);
  const [report, setReport] = useState(initialReport);
  const [approval, setApproval] = useState(initialApproval);
  const [comment, setComment] = useState("");
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function refresh(): Promise<void> {
    const snapshot = await loadHealthFindingDetailAction(projectId, finding.id);
    if (snapshot.finding) {
      setFinding(snapshot.finding);
    }
    setPatch(snapshot.patch);
    setVerification(snapshot.verification);
    setReport(snapshot.report);
    setApproval(snapshot.approval);
  }

  async function run(
    action: () => Promise<
      { ok: true; detail?: string | null } | { ok: false; message: string }
    >,
  ): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await action();
    if (!result.ok) {
      setPending(false);
      setMessage(result.message);
      return;
    }
    await refresh();
    setPending(false);
    if (result.detail) {
      setMessage(result.detail);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="font-heading text-lg font-semibold tracking-tight">{finding.title}</h2>
          <Badge variant={finding.severity === "critical" || finding.severity === "high" ? "destructive" : "secondary"}>
            {finding.severity}
          </Badge>
          <Badge variant="outline" data-testid="health-finding-status">
            {finding.status.replaceAll("_", " ")}
          </Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {finding.filePath ?? "repository"}
          {finding.startLine ? `:${finding.startLine}` : ""} · {finding.category} · confidence{" "}
          {Math.round(finding.confidence * 100)}%
        </p>
      </div>

      {message ? (
        <p className="text-sm text-destructive" data-testid="health-finding-message">
          {message}
        </p>
      ) : null}

      <Card data-testid="health-business">
        <CardHeader>
          <CardTitle>Business explanation</CardTitle>
          <CardDescription>Written for founders and operators. Impact kind: {finding.impactKind}.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <p>{finding.businessExplanation}</p>
          <p>
            <span className="font-medium">At risk. </span>
            {finding.businessImpact}
          </p>
          <p>
            <span className="font-medium">Recommendation. </span>
            {finding.recommendedCorrection}
          </p>
          <p className="text-xs text-muted-foreground">
            DevIntel does not estimate financial loss, breach probability, or monetary savings.
          </p>
        </CardContent>
      </Card>

      <details className="rounded-xl ring-1 ring-foreground/10" data-testid="health-technical">
        <summary className="cursor-pointer px-4 py-3 text-sm font-medium">Technical explanation</summary>
        <div className="space-y-3 border-t px-4 py-3 text-sm">
          <p>
            <span className="font-medium">Root cause. </span>
            {finding.rootCause}
          </p>
          <p>{finding.technicalExplanation}</p>
          {finding.evidenceExcerpt ? (
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{finding.evidenceExcerpt}</pre>
          ) : null}
          <p className="text-xs text-muted-foreground">
            Detection: {finding.detectionSource}. Evidence: {finding.evidenceType}.
          </p>
        </div>
      </details>

      <div className="flex flex-wrap gap-2">
        <Button
          data-testid="health-generate-fix"
          disabled={pending}
          onClick={() => void run(async () => generateHealthFixAction(projectId, finding.id))}
        >
          Generate fix
        </Button>
        <Button
          variant="outline"
          data-testid="health-verify"
          disabled={pending || !patch}
          onClick={() => void run(async () => verifyHealthFixAction(projectId, finding.id))}
        >
          Verify patch
        </Button>
        <Button
          data-testid="health-approve"
          disabled={pending || finding.status !== "awaiting_approval"}
          onClick={() => void run(async () => decideHealthFindingAction(projectId, finding.id, "approved", comment))}
        >
          Approve
        </Button>
        <Button
          variant="outline"
          data-testid="health-reject"
          disabled={pending || finding.status !== "awaiting_approval"}
          onClick={() =>
            void run(async () => decideHealthFindingAction(projectId, finding.id, "rejected", comment))
          }
        >
          Reject
        </Button>
        <Button
          data-testid="health-apply"
          disabled={pending || finding.status !== "approved"}
          onClick={() => void run(async () => applyHealthFixAction(projectId, finding.id))}
        >
          Push to GitHub
        </Button>
      </div>

      <Textarea
        data-testid="health-comment"
        placeholder="Rejection or change-request comment"
        value={comment}
        onChange={(event) => setComment(event.target.value)}
      />

      {patch ? (
        <Card data-testid="health-patch">
          <CardHeader>
            <CardTitle>Proposed patch</CardTitle>
            <CardDescription>
              Hash {patch.hash.slice(0, 12)} · generator {patch.generator} · base {patch.baseCommitSha.slice(0, 7)}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">
              {patch.files.map((file) => `--- ${file.path}\n${file.next}`).join("\n\n")}
            </pre>
          </CardContent>
        </Card>
      ) : null}

      {verification ? (
        <Card data-testid="health-verification">
          <CardHeader>
            <CardTitle>Verification</CardTitle>
            <CardDescription>
              {verification.status} in {verification.environment}. Skipped checks are not treated as passes.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {verification.checks.map((check) => (
              <p key={check.name}>
                <span className="font-medium">{check.name}:</span> {check.status} — {check.detail}
              </p>
            ))}
          </CardContent>
        </Card>
      ) : null}

      {report ? (
        <Card data-testid="health-report">
          <CardHeader>
            <CardTitle>Approval report</CardTitle>
            <CardDescription>
              {report.body.findingSummary}. Patch {report.patchHash.slice(0, 12)}.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <p>{report.body.businessProblem}</p>
            <p>
              <span className="font-medium">Expected benefit (inferred). </span>
              {report.body.expectedBenefit}
            </p>
            <p className="text-xs text-muted-foreground">{report.body.labels.inferredBenefits[0]}</p>
            <pre className="overflow-x-auto rounded-md bg-muted p-3 text-xs">{report.body.diff}</pre>
          </CardContent>
        </Card>
      ) : null}

      {approval ? (
        <p className="text-sm text-muted-foreground" data-testid="health-approval">
          Decision {approval.decision} at {approval.createdAt} for patch {approval.patchHash.slice(0, 12)}.
        </p>
      ) : null}
    </div>
  );
}
