import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { SurfaceStatus } from "@/lib/surface-status";

type MetricCardProps = {
  label: string;
  value: string;
  hint: string;
  status: SurfaceStatus;
  testId?: string;
};

export function MetricCard({ label, value, hint, status, testId }: MetricCardProps) {
  return (
    <Card size="sm" {...(testId ? { "data-testid": testId } : {})}>
      <CardHeader>
        <CardDescription>{label}</CardDescription>
        <CardTitle className="font-mono text-2xl tracking-tight">
          {status === "loading" ? <Skeleton className="h-8 w-20" /> : value}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </CardContent>
    </Card>
  );
}
