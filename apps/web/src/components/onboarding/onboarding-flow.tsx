"use client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { completeOnboardingAction } from "@/lib/catalog-actions";
import { PATHS } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { slugifyWorkspaceName } from "@/lib/workspace-slug";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

const STEPS = ["Organization", "Workspace URL", "Review"] as const;

export function OnboardingFlow() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugTouched, setSlugTouched] = useState(false);
  const [pending, setPending] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const derivedSlug = useMemo(() => slugifyWorkspaceName(name), [name]);
  const workspaceSlug = slugTouched ? slug : derivedSlug;
  const nameError = name.trim().length < 2 ? "Enter an organization name." : null;
  const slugError =
    workspaceSlug.length < 2 ? "Enter a URL-safe slug." : /[^a-z0-9-]/.test(workspaceSlug) ? "Use lowercase letters, numbers, and hyphens." : null;

  function nextFromName(): void {
    if (nameError) {
      return;
    }
    if (!slugTouched) {
      setSlug(derivedSlug);
    }
    setStep(1);
  }

  function nextFromSlug(): void {
    if (slugError) {
      return;
    }
    setSlug(workspaceSlug);
    setStep(2);
  }

  async function finish(): Promise<void> {
    setPending(true);
    setSubmitError(null);
    const result = await completeOnboardingAction({ name: name.trim(), slug: workspaceSlug });
    setPending(false);
    if (!result.ok) {
      setSubmitError(result.message);
      return;
    }
    router.push(PATHS.dashboard);
  }

  return (
    <Card className="mx-auto w-full max-w-xl">
      <CardHeader className="border-b">
        <div className="flex items-center justify-between gap-3">
          <div>
            <CardTitle>Set up your workspace</CardTitle>
            <CardDescription>
              {STEPS[step]} · Step {step + 1} of {STEPS.length}
            </CardDescription>
          </div>
          <CapabilityBadge capability="onboarding" />
        </div>
        <ol className="mt-4 grid grid-cols-3 gap-2">
          {STEPS.map((label, index) => (
            <li
              key={label}
              className={cn(
                "h-1.5 rounded-full",
                index <= step ? "bg-primary" : "bg-muted",
              )}
            >
              <span className="sr-only">{label}</span>
            </li>
          ))}
        </ol>
      </CardHeader>
      <CardContent className="space-y-5 pt-6">
        {step === 0 ? (
          <div className="grid gap-1.5">
            <Label htmlFor="org-name">Organization name</Label>
            <Input
              id="org-name"
              data-testid="onboarding-org-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Northstar Labs"
            />
            {name.trim().length > 0 && nameError ? (
              <p className="text-xs text-destructive">{nameError}</p>
            ) : (
              <p className="text-xs text-muted-foreground">Shown in the console sidebar and reports.</p>
            )}
            <div className="flex justify-end pt-2">
              <Button
                onClick={nextFromName}
                disabled={Boolean(nameError)}
                data-testid="onboarding-continue-name"
              >
                Continue
              </Button>
            </div>
          </div>
        ) : null}

        {step === 1 ? (
          <div className="grid gap-1.5">
            <Label htmlFor="org-slug">Workspace URL</Label>
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">devintel.app/</span>
              <Input
                id="org-slug"
                data-testid="onboarding-org-slug"
                value={workspaceSlug}
                onChange={(event) => {
                  setSlugTouched(true);
                  setSlug(event.target.value.toLowerCase());
                }}
              />
            </div>
            {slugError ? (
              <p className="text-xs text-destructive">{slugError}</p>
            ) : (
              <p className="text-xs text-muted-foreground">You can change this later in settings.</p>
            )}
            <div className="flex justify-between pt-2">
              <Button variant="ghost" onClick={() => setStep(0)}>
                Back
              </Button>
              <Button
                onClick={nextFromSlug}
                disabled={Boolean(slugError)}
                data-testid="onboarding-continue-slug"
              >
                Continue
              </Button>
            </div>
          </div>
        ) : null}

        {step === 2 ? (
          <div className="space-y-4">
            <dl className="grid gap-3 rounded-xl bg-muted/40 p-4 text-sm">
              <div>
                <dt className="text-xs tracking-wide text-muted-foreground uppercase">Organization</dt>
                <dd className="mt-1 font-medium">{name.trim()}</dd>
              </div>
              <div>
                <dt className="text-xs tracking-wide text-muted-foreground uppercase">Slug</dt>
                <dd className="mt-1 font-mono text-xs">{workspaceSlug}</dd>
              </div>
            </dl>
            <p className="text-sm text-muted-foreground">
              This writes the organization name and slug into the workspace catalog. With Supabase
              Auth configured, the row is stored in Postgres under your membership.
            </p>
            {submitError ? <p className="text-sm text-destructive">{submitError}</p> : null}
            <div className="flex justify-between">
              <Button variant="ghost" onClick={() => setStep(1)}>
                Back
              </Button>
              <Button
                type="button"
                onClick={() => void finish()}
                disabled={pending}
                data-testid="onboarding-finish"
              >
                {pending ? "Saving…" : "Open workspace"}
              </Button>
            </div>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
