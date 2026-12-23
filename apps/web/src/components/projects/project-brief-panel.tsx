"use client";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { saveProjectBriefAction } from "@/lib/catalog-actions";
import {
  PROJECT_INDUSTRIES,
  PROJECT_MATURITIES,
  SOFTWARE_CATEGORIES,
  type ProjectBriefInput,
  type ProjectBriefSection,
  type StoredProjectBrief,
} from "@/lib/project-brief";
import { useState, type ReactNode } from "react";

type ProjectBriefPanelProps = {
  projectId: string;
  brief: StoredProjectBrief;
  sections: ProjectBriefSection[];
};

export function ProjectBriefPanel({ projectId, brief, sections }: ProjectBriefPanelProps) {
  const [editing, setEditing] = useState(false);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState<ProjectBriefInput>(brief);

  async function save(): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await saveProjectBriefAction({ projectId, brief: draft });
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    setEditing(false);
  }

  return (
    <Card data-testid="project-brief">
      <CardHeader className="flex flex-row items-start justify-between gap-3">
        <div>
          <CardTitle>Project brief</CardTitle>
          <CardDescription>
            Provided fields are what you entered. Derived fields come from stored repository, PRD,
            alignment, and health records.
          </CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => setEditing((value) => !value)}>
          {editing ? "Close editor" : "Edit brief"}
        </Button>
      </CardHeader>
      <CardContent className="space-y-4">
        {editing ? (
          <div className="grid gap-3 md:grid-cols-2">
            <Field label="Industry">
              <select
                className="h-8 rounded-lg border border-border bg-background px-2.5 text-sm"
                value={draft.industry}
                onChange={(event) =>
                  setDraft({ ...draft, industry: event.target.value as ProjectBriefInput["industry"] })
                }
              >
                <option value="">Not specified</option>
                {PROJECT_INDUSTRIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Software category">
              <select
                className="h-8 rounded-lg border border-border bg-background px-2.5 text-sm"
                value={draft.softwareCategory}
                onChange={(event) =>
                  setDraft({
                    ...draft,
                    softwareCategory: event.target.value as ProjectBriefInput["softwareCategory"],
                  })
                }
              >
                <option value="">Not specified</option>
                {SOFTWARE_CATEGORIES.map((item) => (
                  <option key={item} value={item}>
                    {item.replaceAll("_", " ")}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Maturity">
              <select
                className="h-8 rounded-lg border border-border bg-background px-2.5 text-sm"
                value={draft.maturity}
                onChange={(event) =>
                  setDraft({ ...draft, maturity: event.target.value as ProjectBriefInput["maturity"] })
                }
              >
                <option value="">Not specified</option>
                {PROJECT_MATURITIES.map((item) => (
                  <option key={item} value={item}>
                    {item}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Technology stack">
              <Input
                value={draft.technologyStack}
                onChange={(event) => setDraft({ ...draft, technologyStack: event.target.value })}
                placeholder="Known languages or services"
              />
            </Field>
            <div className="md:col-span-2">
              <Field label="Business objective">
                <Textarea
                  value={draft.businessObjective}
                  onChange={(event) => setDraft({ ...draft, businessObjective: event.target.value })}
                />
              </Field>
            </div>
            <Field label="Target users">
              <Textarea
                value={draft.targetUsers}
                onChange={(event) => setDraft({ ...draft, targetUsers: event.target.value })}
              />
            </Field>
            <Field label="Core functionality">
              <Textarea
                value={draft.coreFunctionality}
                onChange={(event) => setDraft({ ...draft, coreFunctionality: event.target.value })}
              />
            </Field>
            <Field label="Critical workflows">
              <Textarea
                value={draft.criticalWorkflows}
                onChange={(event) => setDraft({ ...draft, criticalWorkflows: event.target.value })}
              />
            </Field>
            <Field label="Security and compliance">
              <Textarea
                value={draft.securityConsiderations}
                onChange={(event) =>
                  setDraft({ ...draft, securityConsiderations: event.target.value })
                }
              />
            </Field>
            <div className="md:col-span-2">
              <Button onClick={() => void save()} disabled={pending} data-testid="project-brief-save">
                {pending ? "Saving…" : "Save brief"}
              </Button>
            </div>
          </div>
        ) : sections.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No brief yet. Add context when you know it. Technical fields are optional.
          </p>
        ) : (
          <dl className="grid gap-4">
            {sections.map((section) => (
              <div key={section.id} className="rounded-lg border bg-muted/30 p-3">
                <dt className="flex items-center gap-2 text-sm font-medium">
                  {section.title}
                  <Badge variant="outline">{section.origin}</Badge>
                </dt>
                <dd className="mt-1 text-sm text-muted-foreground">{section.body}</dd>
              </div>
            ))}
          </dl>
        )}
        {message ? <p className="text-sm text-destructive">{message}</p> : null}
      </CardContent>
    </Card>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="grid gap-1.5 text-sm">
      <Label>{label}</Label>
      {children}
    </label>
  );
}
