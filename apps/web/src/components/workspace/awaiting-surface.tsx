import { EmptyState } from "@/components/states/empty-state";
import { CapabilityBadge } from "@/components/workspace/capability-badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { getCapability, type CapabilityId } from "@/lib/capabilities";
import type { ReactNode } from "react";

type AwaitingSurfaceProps = {
  capability: CapabilityId;
  title: string;
  description: string;
  icon?: ReactNode;
  toolbar?: ReactNode;
  children?: ReactNode;
};

export function AwaitingSurface({
  capability,
  title,
  description,
  icon,
  toolbar,
  children,
}: AwaitingSurfaceProps) {
  const item = getCapability(capability);

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-heading text-lg font-semibold tracking-tight">{title}</h2>
            <CapabilityBadge capability={capability} />
          </div>
          <p className="max-w-2xl text-sm text-muted-foreground">{description}</p>
        </div>
      </div>
      {toolbar}
      {children ?? (
        <Card>
          <CardHeader className="sr-only">{title}</CardHeader>
          <CardContent className="p-0">
            <EmptyState
              icon={icon}
              title={`No ${title.toLowerCase()} yet`}
              description={item.summary}
              className="min-h-72"
            />
          </CardContent>
        </Card>
      )}
    </div>
  );
}
