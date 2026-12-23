"use client";

import { EmptyState } from "@/components/states/empty-state";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  intelligenceFromAnalysis,
  type IntelligenceEvidence,
} from "@/lib/github-intelligence";
import type { StoredAnalysis, StoredRepository } from "@/lib/github-store";
import { CodeIcon } from "lucide-react";
import type { ReactNode } from "react";

type RepositoryIntelligencePanelProps = {
  repository: StoredRepository | null;
  analysis: StoredAnalysis | null;
};

export function RepositoryIntelligencePanel({
  repository,
  analysis,
}: RepositoryIntelligencePanelProps) {
  const intelligence = intelligenceFromAnalysis(analysis);

  if (!repository) {
    return (
      <EmptyState
        icon={<CodeIcon className="size-4" />}
        title="No repository selected"
        description="Connect a repository and start indexing to see source-backed intelligence."
        className="min-h-48"
      />
    );
  }

  if (!analysis || !intelligence) {
    return (
      <Card data-testid="repo-intelligence-empty">
        <CardHeader>
          <CardTitle>Repository intelligence</CardTitle>
          <CardDescription>
            {repository.fullName} has not been indexed yet. Start indexing to extract symbols, APIs, and
            schema evidence. Nothing here is inferred.
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <Section
        testId="repo-intelligence-overview"
        title="Overview"
        description={`Commit ${analysis.commitSha.slice(0, 7)}. Skipped files are listed separately and were not analyzed.`}
      >
        <div className="grid gap-3 sm:grid-cols-3">
          <Stat label="Indexed files" value={String(intelligence.overview.indexedCount)} />
          <Stat label="Skipped" value={String(intelligence.overview.skippedCount)} />
          <Stat label="Languages" value={String(intelligence.overview.languageCount)} />
          <Stat label="Endpoints" value={String(intelligence.overview.endpointCount)} />
          <Stat label="Schema objects" value={String(intelligence.overview.schemaCount)} />
          <Stat label="Symbols" value={String(intelligence.overview.symbolCount)} />
        </div>
      </Section>

      <Section
        testId="repo-intelligence-stack"
        title="Technology stack"
        description="Detected from manifests and indexed file languages. Missing lockfiles are not guessed."
      >
        <StackList label="Languages" values={intelligence.stack.languages} empty="No languages detected." />
        <StackList label="Frameworks" values={intelligence.stack.frameworks} empty="No frameworks detected." />
        <StackList
          label="Build systems"
          values={intelligence.stack.buildSystems}
          empty="No build system manifests were indexed."
        />
        <StackList
          label="Package managers"
          values={intelligence.stack.packageManagers}
          empty="No package manager field or language manifest was detected."
        />
      </Section>

      <Section
        testId="repo-intelligence-structure"
        title="Repository structure"
        description="Directories that contain indexed files."
      >
        <EvidenceTable
          empty="No indexed directories."
          headers={["Directory", "Indexed files"]}
          rows={intelligence.structure.map((row) => [row.path, String(row.fileCount)])}
        />
      </Section>

      <Section
        testId="repo-intelligence-architecture"
        title="Architecture"
        description="Entry points, API/frontend/backend path roles, and auth-named symbols from indexed source."
      >
        <EvidenceList
          empty="No architecture evidence was extracted from indexed files."
          items={intelligence.architecture}
        />
      </Section>

      <Section
        testId="repo-intelligence-api"
        title="API intelligence"
        description="HTTP routes parsed from source. Paths and frameworks come from the file that declared them."
      >
        <EvidenceList empty="No HTTP endpoints were discovered." items={intelligence.apis} />
      </Section>

      <Section
        testId="repo-intelligence-database"
        title="Database intelligence"
        description="Tables, models, and schema objects extracted from SQL, Prisma, and similar files."
      >
        <EvidenceList empty="No database schema objects were discovered." items={intelligence.database} />
      </Section>

      <Section
        testId="repo-intelligence-dependencies"
        title="Dependencies"
        description="Declared package.json / requirements / go.mod names, plus known integration imports."
      >
        <EvidenceList empty="No declared dependencies were parsed." items={intelligence.dependencies} />
      </Section>

      <Section
        testId="repo-intelligence-business"
        title="Business logic"
        description="Functions and classes extracted from source files. These are not approved PRD requirements."
      >
        <EvidenceList
          empty="No functions or classes were extracted from indexed source."
          items={intelligence.businessLogic}
        />
      </Section>

      <Section
        testId="repo-intelligence-skipped"
        title="Skipped files"
        description="Generated files, binaries, dependency directories, and oversize files were not analyzed."
      >
        <EvidenceList empty="No files were skipped." items={intelligence.skipped} />
      </Section>
    </div>
  );
}

function Section({
  title,
  description,
  testId,
  children,
}: {
  title: string;
  description: string;
  testId: string;
  children: ReactNode;
}) {
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">{children}</CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
      <p className="mt-1 text-sm font-medium">{value}</p>
    </div>
  );
}

function StackList({ label, values, empty }: { label: string; values: string[]; empty: string }) {
  if (values.length === 0) {
    return (
      <div>
        <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
        <p className="mt-1 text-sm text-muted-foreground">{empty}</p>
      </div>
    );
  }
  return (
    <div>
      <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {values.map((value) => (
          <Badge key={`${label}-${value}`} variant="secondary">
            {value}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function EvidenceList({ empty, items }: { empty: string; items: IntelligenceEvidence[] }) {
  if (items.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <ul className="divide-y rounded-lg border">
      {items.map((item) => (
        <li key={`${item.label}|${item.filePath}|${item.line ?? ""}`} className="px-3 py-2">
          <p className="font-medium">{item.label}</p>
          <p className="font-mono text-xs text-muted-foreground">
            {item.filePath}
            {item.line !== null ? `:${item.line}` : ""}
            {item.detail ? ` · ${item.detail}` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}

function EvidenceTable({
  empty,
  headers,
  rows,
}: {
  empty: string;
  headers: string[];
  rows: string[][];
}) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground">{empty}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[24rem] text-left text-sm">
        <thead className="border-b bg-muted/40 text-xs tracking-wide text-muted-foreground uppercase">
          <tr>
            {headers.map((header) => (
              <th key={header} className="px-3 py-2 font-medium">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row) => (
            <tr key={row.join("|")}>
              {row.map((cell) => (
                <td key={cell} className="px-3 py-2 font-mono text-xs">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
