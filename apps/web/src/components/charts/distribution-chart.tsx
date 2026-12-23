"use client";

import { ChartContainer } from "@/components/charts/chart-container";
import type { NamedCount } from "@/lib/organization-metrics";
import { hasSeries } from "@/lib/organization-metrics";
import { Bar, BarChart, CartesianGrid, Legend, Tooltip, XAxis, YAxis } from "recharts";

type DistributionChartProps = {
  title: string;
  description: string;
  data: NamedCount[];
  seriesName: string;
  emptyTitle: string;
  emptyDescription: string;
};

export function DistributionChart({
  title,
  description,
  data,
  seriesName,
  emptyTitle,
  emptyDescription,
}: DistributionChartProps) {
  return (
    <ChartContainer
      title={title}
      description={description}
      status={hasSeries(data) ? "ready" : "empty"}
      emptyTitle={emptyTitle}
      emptyDescription={emptyDescription}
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
        <Bar dataKey="count" name={seriesName} fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
      </BarChart>
    </ChartContainer>
  );
}
