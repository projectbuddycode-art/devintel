import { REMEDIATION_STAGES, stageIndex } from "@/lib/health-pipeline";
import type { HealthStatus } from "@devintel/health";
import { cn } from "@/lib/utils";

type RemediationPipelineProps = {
  status: HealthStatus;
};

export function RemediationPipeline({ status }: RemediationPipelineProps) {
  const current = stageIndex(status);
  return (
    <ol className="grid gap-2 md:grid-cols-9" data-testid="health-pipeline">
      {REMEDIATION_STAGES.map((stage, index) => {
        const state = index < current ? "done" : index === current ? "current" : "upcoming";
        return (
          <li
            key={stage.id}
            className={cn(
              "rounded-lg border px-2 py-2 text-center text-[11px] font-medium",
              state === "current" && "border-primary bg-accent text-accent-foreground",
              state === "done" && "border-border bg-muted text-foreground",
              state === "upcoming" && "border-dashed text-muted-foreground",
            )}
          >
            {stage.label}
          </li>
        );
      })}
    </ol>
  );
}
