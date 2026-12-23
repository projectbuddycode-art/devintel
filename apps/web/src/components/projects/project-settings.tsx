"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { archiveProjectAction, updateProjectAction } from "@/lib/catalog-actions";
import { PATHS } from "@/lib/routes";
import type { Project } from "@devintel/types";
import { useRouter } from "next/navigation";
import { useState } from "react";

type ProjectSettingsProps = {
  project: Project;
};

export function ProjectSettings({ project }: ProjectSettingsProps) {
  const router = useRouter();
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [pending, setPending] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function save(): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await updateProjectAction({
      id: project.id,
      name,
      description,
    });
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    router.refresh();
  }

  async function archive(): Promise<void> {
    setPending(true);
    setMessage(null);
    const result = await archiveProjectAction(project.id);
    setPending(false);
    if (!result.ok) {
      setMessage(result.message);
      return;
    }
    router.push(PATHS.projects);
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Project settings</CardTitle>
        <CardDescription>
          Catalog fields only. Archiving hides the project from active work; it does not delete stored
          evidence.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="grid gap-3 md:grid-cols-2">
          <div className="grid gap-1.5">
            <Label htmlFor="edit-project-name">Name</Label>
            <Input
              id="edit-project-name"
              data-testid="edit-project-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="edit-project-description">Description</Label>
            <Input
              id="edit-project-description"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save()} disabled={pending || name.trim().length < 2}>
            {pending ? "Saving…" : "Save"}
          </Button>
          {confirmArchive ? (
            <>
              <Button variant="destructive" onClick={() => void archive()} disabled={pending}>
                Confirm archive
              </Button>
              <Button variant="ghost" onClick={() => setConfirmArchive(false)}>
                Cancel
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => setConfirmArchive(true)} disabled={pending}>
              Archive project
            </Button>
          )}
        </div>
        {message ? <p className="text-sm text-destructive">{message}</p> : null}
      </CardContent>
    </Card>
  );
}
