const PROTECTED_PREFIXES = [
  "/dashboard",
  "/projects",
  "/findings",
  "/approvals",
  "/activity",
  "/reports",
  "/notifications",
  "/settings",
  "/onboarding",
] as const;

export function consolePathRequiresAuth(pathname: string): boolean {
  return PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}
