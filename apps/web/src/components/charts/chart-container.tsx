"use client";

import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { Skeleton } from "@/components/ui/skeleton";
import type { SurfaceStatus } from "@/lib/surface-status";
import { BarChart3Icon } from "lucide-react";
import type { ReactElement, ReactNode } from "react";
import { ResponsiveContainer } from "recharts";

type ChartContainerProps = {
  title: string;
  description?: string;
  action?: ReactNode;
  status: SurfaceStatus;
  errorMessage?: string;
  emptyTitle?: string;
  emptyDescription?: string;
  height?: number;
  children?: ReactElement;
};

export function ChartContainer({
  title,
  description,
  action,
  status,
  errorMessage,
  emptyTitle = "No chart data",
  emptyDescription = "This surface will populate when a later phase supplies measurements.",
  height = 280,
  children,
}: ChartContainerProps) {
  return (
    <Card className="min-w-0">
      <CardHeader className="border-b">
        <CardTitle>{title}</CardTitle>
        {description ? <CardDescription>{description}</CardDescription> : null}
        {action ? <CardAction>{action}</CardAction> : null}
      </CardHeader>
      <CardContent className="pt-4">
        {status === "loading" ? (
          <div className="flex flex-col gap-3" style={{ height }}>
            <Skeleton className="h-full w-full" />
          </div>
        ) : null}
        {status === "error" ? (
          <ErrorState description={errorMessage ?? "The chart could not be rendered."} />
        ) : null}
        {status === "empty" ? (
          <EmptyState
            icon={<BarChart3Icon className="size-4" />}
            title={emptyTitle}
            description={emptyDescription}
          />
        ) : null}
        {status === "ready" && children ? (
          <div style={{ height }}>
            <ResponsiveContainer width="100%" height="100%">
              {children}
            </ResponsiveContainer>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
