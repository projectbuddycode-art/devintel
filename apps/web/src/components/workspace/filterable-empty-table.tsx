"use client";

import { Card, CardContent } from "@/components/ui/card";
import { DataTable } from "@/components/workspace/data-table";
import { FilterSelect, type FilterOption } from "@/components/workspace/filter-select";
import { useState, type ReactNode } from "react";

type FilterableEmptyTableProps = {
  filterId: string;
  filterLabel: string;
  options: FilterOption[];
  emptyTitle: string;
  emptyDescription: string;
  emptyIcon?: ReactNode;
  columns: { id: string; header: string }[];
};

export function FilterableEmptyTable({
  filterId,
  filterLabel,
  options,
  emptyTitle,
  emptyDescription,
  emptyIcon,
  columns,
}: FilterableEmptyTableProps) {
  const [value, setValue] = useState(options[0]?.value ?? "all");
  const suffix = value === "all" ? emptyDescription : `${emptyDescription} Filter: ${value}.`;

  return (
    <div className="space-y-4">
      <FilterSelect
        id={filterId}
        label={filterLabel}
        value={value}
        options={options}
        onChange={setValue}
      />
      <Card>
        <CardContent className="p-0">
          <DataTable
            columns={columns.map((column) => ({
              ...column,
              cell: () => null,
            }))}
            rows={[]}
            rowKey={() => "none"}
            emptyTitle={emptyTitle}
            emptyDescription={suffix}
            emptyIcon={emptyIcon}
          />
        </CardContent>
      </Card>
    </div>
  );
}
