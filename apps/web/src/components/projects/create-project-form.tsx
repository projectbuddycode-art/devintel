"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { createProjectAction } from "@/lib/catalog-actions";
import {
  EMPTY_PROJECT_BRIEF,
  PROJECT_INDUSTRIES,
  PROJECT_MATURITIES,
  SOFTWARE_CATEGORIES,
  briefHasContent,
  type ProjectBriefInput,
} from "@/lib/project-brief";
import { PATHS } from "@/lib/routes";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

export function CreateProjectForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [brief, setBrief] = useState<ProjectBriefInput>(EMPTY_PROJECT_BRIEF);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setPending(true);
    setError(null);
    const result = await createProjectAction({
      name,
      ...(description.trim() ? { description } : {}),
      ...(briefHasContent(brief) ? { brief } : {}),
    });
    setPending(false);
    if (!result.ok) {
      setError(result.message);
      return;
    }
    router.push(`${PATHS.projects}/${result.id}`);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Create project</CardTitle>
        <CardDescription>
          Adds a project to this workspace. Intelligence stays empty until a PRD and repository are
          connected.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          onSubmit={handleSubmit}
          className="space-y-4"
          data-testid="create-project-form"
        >
          <div className="grid gap-3 md:grid-cols-[1fr_1fr]">
            <div className="grid gap-1.5">
            <Label htmlFor="project-name">Name</Label>
            <Input
              id="project-name"
              data-testid="create-project-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Checkout Edge"
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="project-description">Description</Label>
            <Input
              id="project-description"
              data-testid="create-project-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Optional"
            />
            </div>
          </div>
          <div className="grid gap-3 md:grid-cols-3">
            <BriefSelect
              id="project-industry"
              label="Industry"
              value={brief.industry}
              options={PROJECT_INDUSTRIES}
              onChange={(value) => setBrief({ ...brief, industry: value as ProjectBriefInput["industry"] })}
            />
            <BriefSelect
              id="project-category"
              label="Software category"
              value={brief.softwareCategory}
              options={SOFTWARE_CATEGORIES}
              onChange={(value) => setBrief({ ...brief, softwareCategory: value as ProjectBriefInput["softwareCategory"] })}
            />
            <BriefSelect
              id="project-maturity"
              label="Project maturity"
              value={brief.maturity}
              options={PROJECT_MATURITIES}
              onChange={(value) => setBrief({ ...brief, maturity: value as ProjectBriefInput["maturity"] })}
            />
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            <div className="grid gap-1.5">
              <Label htmlFor="project-objective">Business objective</Label>
              <Textarea
                id="project-objective"
                value={brief.businessObjective}
                onChange={(event) => setBrief({ ...brief, businessObjective: event.target.value })}
                placeholder="What outcome should this project enable?"
              />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="project-users">Target users</Label>
              <Textarea
                id="project-users"
                value={brief.targetUsers}
                onChange={(event) => setBrief({ ...brief, targetUsers: event.target.value })}
                placeholder="Who uses or depends on this software?"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <Button
              type="submit"
              disabled={pending || name.trim().length < 2}
              data-testid="create-project-submit"
            >
              {pending ? "Creating…" : "Create project"}
            </Button>
          </div>
        </form>
        {error ? <p className="mt-3 text-sm text-destructive">{error}</p> : null}
      </CardContent>
    </Card>
  );
}

function BriefSelect({
  id,
  label,
  value,
  options,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: readonly string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className="h-9 rounded-lg border border-border bg-background px-2.5 text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">Not specified</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {option.replaceAll("_", " ")}
          </option>
        ))}
      </select>
    </div>
  );
}
