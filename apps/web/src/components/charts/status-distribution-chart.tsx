"use client";

import { ChartContainer } from "@/components/charts/chart-container";
import type { StatusCount } from "@/lib/catalog-metrics";
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";

type StatusDistributionChartProps = {
  data: StatusCount[];
};

export function StatusDistributionChart({ data }: StatusDistributionChartProps) {
  const hasValues = data.some((point) => point.count > 0);

  return (
    <ChartContainer
      title="Project status"
      description="Counts from the current workspace catalog. This is not a delivery score."
      status={hasValues ? "ready" : "empty"}
      emptyTitle="No projects to chart"
      emptyDescription="Status distribution appears when the workspace catalog has projects."
    >
      <BarChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
        <XAxis dataKey="name" tickLine={false} axisLine={false} fontSize={12} />
        <YAxis allowDecimals={false} tickLine={false} axisLine={false} fontSize={12} width={28} />
        <Tooltip
          cursor={{ fill: "color-mix(in oklch, var(--primary) 8%, transparent)" }}
          contentStyle={{
            background: "var(--card)",
            border: "1px solid var(--border)",
            borderRadius: "0.75rem",
            fontSize: "0.75rem",
          }}
        />
        <Legend wrapperStyle={{ fontSize: "0.75rem" }} />
        <Bar dataKey="count" name="Projects" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}
