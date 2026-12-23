"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signInWithPassword, signUpWithPassword } from "@/lib/auth-actions";
import { hasAuthFieldErrors, validateAuthForm, type AuthFieldErrors } from "@/lib/auth-form";
import { PATHS } from "@/lib/routes";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

type AuthFormProps = {
  mode: "login" | "signup";
  supabaseConfigured: boolean;
  localTestAuth?: { email: string; password: string };
};

export function AuthForm({ mode, supabaseConfigured, localTestAuth }: AuthFormProps) {
  const router = useRouter();
  const [email, setEmail] = useState(localTestAuth?.email ?? "");
  const [password, setPassword] = useState(localTestAuth?.password ?? "");
  const [fullName, setFullName] = useState("");
  const [fieldErrors, setFieldErrors] = useState<AuthFieldErrors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    setNotice(null);
    const errors = validateAuthForm({ email, password, fullName }, mode);
    setFieldErrors(errors);
    if (hasAuthFieldErrors(errors)) {
      return;
    }

    setPending(true);
    setFormError(null);
    const result =
      mode === "login"
        ? await signInWithPassword({ email, password })
        : await signUpWithPassword({ email, password, fullName });
    setPending(false);

    if (!result.ok) {
      setFormError(result.message);
      return;
    }

    setNotice(result.message);
    if (localTestAuth && mode === "login") {
      window.location.assign(PATHS.dashboard);
      return;
    }
    router.push(mode === "login" ? PATHS.dashboard : PATHS.onboarding);
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate data-testid="auth-form">
      {mode === "signup" ? (
        <div className="grid gap-1.5">
          <Label htmlFor="fullName">Full name</Label>
          <Input
            id="fullName"
            name="fullName"
            data-testid="auth-full-name"
            autoComplete="name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            aria-invalid={Boolean(fieldErrors.fullName)}
          />
          {fieldErrors.fullName ? (
            <p className="text-xs text-destructive">{fieldErrors.fullName}</p>
          ) : null}
        </div>
      ) : null}
      <div className="grid gap-1.5">
        <Label htmlFor="email">Work email</Label>
        <Input
            id="email"
            name="email"
            data-testid="auth-email"
          type="email"
          autoComplete="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          aria-invalid={Boolean(fieldErrors.email)}
        />
        {fieldErrors.email ? (
          <p className="text-xs text-destructive">{fieldErrors.email}</p>
        ) : null}
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
            id="password"
            name="password"
            data-testid="auth-password"
          type="password"
          autoComplete={mode === "login" ? "current-password" : "new-password"}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          aria-invalid={Boolean(fieldErrors.password)}
        />
        {fieldErrors.password ? (
          <p className="text-xs text-destructive">{fieldErrors.password}</p>
        ) : null}
      </div>
      {localTestAuth && mode === "login" ? (
        <div
          className="rounded-lg border border-primary/20 bg-accent/50 px-3 py-2 text-xs text-muted-foreground"
          data-testid="local-test-credentials"
        >
          <p className="font-medium text-foreground">Local test account (until deploy)</p>
          <p className="mt-1 font-mono">
            {localTestAuth.email} / {localTestAuth.password}
          </p>
          <p className="mt-1">Disabled in production and whenever Supabase Auth is configured.</p>
        </div>
      ) : !supabaseConfigured ? (
        <p className="rounded-lg border border-primary/20 bg-accent/50 px-3 py-2 text-xs text-muted-foreground">
          Supabase Auth is not configured in this environment. The form validates locally and will
          connect when public keys are present.
        </p>
      ) : null}
      {formError ? <p className="text-sm text-destructive">{formError}</p> : null}
      {notice ? <p className="text-sm text-primary">{notice}</p> : null}
      <Button type="submit" className="w-full" disabled={pending} size="lg" data-testid="auth-submit">
        {pending ? "Working…" : mode === "login" ? "Sign in" : "Create account"}
      </Button>
      <p className="text-center text-sm text-muted-foreground">
        {mode === "login" ? (
          <>
            New to DevIntel?{" "}
            <a href={PATHS.signup} className="font-medium text-primary hover:underline">
              Create an account
            </a>
          </>
        ) : (
          <>
            Already have an account?{" "}
            <a href={PATHS.login} className="font-medium text-primary hover:underline">
              Sign in
            </a>
          </>
        )}
      </p>
    </form>
  );
}
