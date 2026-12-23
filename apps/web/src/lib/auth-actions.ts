"use server";

import { createSupabaseServerClient } from "@/lib/supabase/server";
import { hasAuthFieldErrors, validateAuthForm } from "@/lib/auth-form";
import {
  isLocalAuthCookie,
  isLocalTestAuthEnabled,
  LOCAL_AUTH_COOKIE,
  LOCAL_AUTH_VALUE,
  matchesLocalTestLogin,
} from "@/lib/local-auth";
import { cookies } from "next/headers";

export type AuthActionResult =
  | { ok: true; message: string }
  | { ok: false; message: string };

export async function signInWithPassword(input: {
  email: string;
  password: string;
}): Promise<AuthActionResult> {
  const errors = validateAuthForm(input, "login");
  if (hasAuthFieldErrors(errors)) {
    return { ok: false, message: errors.email ?? errors.password ?? "Check the form and try again." };
  }

  if (matchesLocalTestLogin(input.email, input.password)) {
    const store = await cookies();
    store.set(LOCAL_AUTH_COOKIE, LOCAL_AUTH_VALUE, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
    });
    return { ok: true, message: "Signed in with the local test account." };
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return {
      ok: false,
      message: isLocalTestAuthEnabled()
        ? "Use the local test account shown on this page until Supabase Auth is configured."
        : "Authentication is not configured. Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY to enable sign-in.",
    };
  }

  const { error } = await client.auth.signInWithPassword({
    email: input.email.trim(),
    password: input.password,
  });
  if (error) {
    return { ok: false, message: error.message };
  }

  return { ok: true, message: "Signed in. Open the workspace from the header." };
}

export async function signUpWithPassword(input: {
  email: string;
  password: string;
  fullName: string;
}): Promise<AuthActionResult> {
  const errors = validateAuthForm(input, "signup");
  if (hasAuthFieldErrors(errors)) {
    return {
      ok: false,
      message: errors.fullName ?? errors.email ?? errors.password ?? "Check the form and try again.",
    };
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return {
      ok: false,
      message:
        "Authentication is not configured. Add Supabase public keys to create accounts. The onboarding flow is still available as an interface.",
    };
  }

  const { error } = await client.auth.signUp({
    email: input.email.trim(),
    password: input.password,
    options: {
      data: {
        full_name: input.fullName.trim(),
      },
    },
  });
  if (error) {
    return { ok: false, message: error.message };
  }

  return {
    ok: true,
    message: "Account created. Continue to onboarding to name the workspace.",
  };
}

export async function signOut(): Promise<AuthActionResult> {
  const store = await cookies();
  if (isLocalAuthCookie(store.get(LOCAL_AUTH_COOKIE)?.value)) {
    store.delete(LOCAL_AUTH_COOKIE);
    return { ok: true, message: "Signed out." };
  }

  const client = await createSupabaseServerClient();
  if (!client) {
    return {
      ok: false,
      message: "Authentication is not configured.",
    };
  }
  const { error } = await client.auth.signOut();
  if (error) {
    return { ok: false, message: error.message };
  }
  return { ok: true, message: "Signed out." };
}
