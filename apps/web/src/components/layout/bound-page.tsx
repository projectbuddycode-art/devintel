import { Skeleton } from "@/components/ui/skeleton";

export function BoundPageFallback(): React.JSX.Element {
  return (
    <div className="space-y-4">
      <Skeleton className="h-4 w-40" />
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
