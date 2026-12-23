import { AuthForm } from "@/components/auth/auth-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { getIntegrationState } from "@/lib/integrations";
import { isLocalTestAuthEnabled, LOCAL_TEST_EMAIL, LOCAL_TEST_PASSWORD } from "@/lib/local-auth";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Sign in",
};

export default function LoginPage() {
  const integrations = getIntegrationState();
  const localTestAuth = isLocalTestAuthEnabled()
    ? { email: LOCAL_TEST_EMAIL, password: LOCAL_TEST_PASSWORD }
    : null;

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader className="border-b">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>Sign in</CardTitle>
            <CardDescription>
              {localTestAuth
                ? "Local shell test account. Supabase Auth takes over when public keys are set."
                : "Use the workspace identity backed by Supabase Auth."}
            </CardDescription>
          </div>
          <CapabilityBadge capability="auth" />
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        <AuthForm
          mode="login"
          supabaseConfigured={integrations.supabase === "configured"}
          {...(localTestAuth ? { localTestAuth } : {})}
        />
      </CardContent>
    </Card>
  );
}
