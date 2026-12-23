import { Badge } from "@/components/ui/badge";
import { projectStatusLabel } from "@/lib/format";
import type { ProjectStatus } from "@devintel/types";

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  const variant = status === "active" ? "secondary" : "outline";
  return <Badge variant={variant}>{projectStatusLabel(status)}</Badge>;
}
