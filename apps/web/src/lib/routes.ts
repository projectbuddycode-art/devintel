export const PATHS = {
  home: "/",
  login: "/login",
  signup: "/signup",
  onboarding: "/onboarding",
  demo: "/demo",
  dashboard: "/dashboard",
  projects: "/projects",
  findings: "/findings",
  approvals: "/approvals",
  activity: "/activity",
  notifications: "/notifications",
  reports: "/reports",
  settings: "/settings",
} as const;

export const PROJECT_SURFACE_IDS = [
  "overview",
  "understanding",
  "prd",
  "requirements",
  "repository",
  "health",
  "architecture",
  "intelligence",
  "pull-requests",
  "copilot",
  "tracking",
  "settings",
] as const;

export type ProjectSurfaceId = (typeof PROJECT_SURFACE_IDS)[number];

export type ProjectSurface = {
  id: ProjectSurfaceId;
  label: string;
  segment: string;
};

export const PROJECT_SURFACES: ProjectSurface[] = [
  { id: "overview", label: "Overview", segment: "" },
  { id: "understanding", label: "Understanding", segment: "understanding" },
  { id: "prd", label: "PRD", segment: "prd" },
  { id: "requirements", label: "Requirements", segment: "requirements" },
  { id: "repository", label: "Repository", segment: "repository" },
  { id: "health", label: "Health", segment: "health" },
  { id: "architecture", label: "Architecture", segment: "architecture" },
  { id: "intelligence", label: "Intelligence", segment: "intelligence" },
  { id: "pull-requests", label: "Pull requests", segment: "pull-requests" },
  { id: "copilot", label: "Copilot", segment: "copilot" },
  { id: "tracking", label: "Activity", segment: "tracking" },
  { id: "settings", label: "Settings", segment: "settings" },
];

export function projectPath(projectId: string, surface: ProjectSurfaceId = "overview"): string {
  const match = PROJECT_SURFACES.find((item) => item.id === surface);
  const segment = match?.segment ?? "";
  return segment ? `/projects/${projectId}/${segment}` : `/projects/${projectId}`;
}

export function isProjectSurfaceActive(pathname: string, projectId: string, surface: ProjectSurfaceId): boolean {
  const href = projectPath(projectId, surface);
  if (surface === "overview") {
    return pathname === href;
  }
  return pathname === href || pathname.startsWith(`${href}/`);
}
