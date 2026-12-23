import { AuthForm } from "@/components/auth/auth-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { getIntegrationState } from "@/lib/integrations";
import { PATHS } from "@/lib/routes";
import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Create account",
};

export default function SignupPage() {
  const integrations = getIntegrationState();

  return (
    <Card className="w-full max-w-md shadow-sm">
      <CardHeader className="border-b">
        <div className="flex items-start justify-between gap-3">
          <div>
            <CardTitle>Create your account</CardTitle>
            <CardDescription>
              After sign-up, continue to{" "}
              <Link href={PATHS.onboarding} className="font-medium text-primary hover:underline">
                onboarding
              </Link>
              .
            </CardDescription>
          </div>
          <CapabilityBadge capability="auth" />
        </div>
      </CardHeader>
      <CardContent className="pt-6">
        <AuthForm mode="signup" supabaseConfigured={integrations.supabase === "configured"} />
      </CardContent>
    </Card>
  );
}
