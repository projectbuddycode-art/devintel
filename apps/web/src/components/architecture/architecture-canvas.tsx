"use client";

import { EmptyState } from "@/components/states/empty-state";
import { Input } from "@/components/ui/input";
import type { ArchitectureGraph, ArchitectureNodeData } from "@/lib/architecture-graph";
import { Background, Controls, MiniMap, ReactFlow, type Edge, type Node } from "@xyflow/react";
import { NetworkIcon } from "lucide-react";
import { useMemo, useState, useSyncExternalStore } from "react";
import "@xyflow/react/dist/style.css";

type ArchitectureCanvasProps = {
  projectName: string;
  graph: ArchitectureGraph;
};

function subscribe(): () => void {
  return () => undefined;
}

function nodeData(node: Node): ArchitectureNodeData | null {
  const data = node.data as ArchitectureNodeData | undefined;
  if (!data || typeof data.label !== "string") {
    return null;
  }
  return data;
}

export function ArchitectureCanvas({ projectName, graph }: ArchitectureCanvasProps) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | "file" | "endpoint">("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedEdge, setSelectedEdge] = useState<Edge | null>(null);

  const visible = useMemo(() => {
    const needle = query.trim().toLowerCase();
    const nodes = graph.nodes.filter((node) => {
      const data = nodeData(node);
      if (!data) {
        return false;
      }
      if (kind !== "all" && data.kind !== kind) {
        return false;
      }
      if (!needle) {
        return true;
      }
      return `${data.label} ${data.path} ${data.evidence}`.toLowerCase().includes(needle);
    });
    const ids = new Set(nodes.map((node) => node.id));
    const edges = graph.edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target));
    return { nodes, edges };
  }, [graph, kind, query]);

  const selected = visible.nodes.find((node) => node.id === selectedId) ?? null;
  const selectedData = selected ? nodeData(selected) : null;
  const empty = graph.nodes.length === 0;

  if (!mounted) {
    return (
      <div className="relative h-[28rem] overflow-hidden rounded-xl border bg-card md:h-[36rem]">
        <EmptyState
          icon={<NetworkIcon className="size-4" />}
          title="Loading canvas"
          description="Preparing the architecture visualization from indexed files."
        />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-3 sm:flex-row">
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search files or endpoints"
          data-testid="architecture-search"
        />
        <select
          aria-label="Filter architecture evidence"
          className="h-8 rounded-lg border border-border bg-background px-2.5 text-sm"
          value={kind}
          onChange={(event) => setKind(event.target.value as "all" | "file" | "endpoint")}
          data-testid="architecture-filter"
        >
          <option value="all">All evidence</option>
          <option value="file">Indexed files</option>
          <option value="endpoint">HTTP endpoints</option>
        </select>
      </div>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="relative h-[28rem] overflow-hidden rounded-xl border bg-card md:h-[36rem]">
          <ReactFlow
            data-testid="architecture-canvas"
            nodes={visible.nodes}
            edges={visible.edges}
            fitView
            minZoom={0.4}
            maxZoom={1.5}
            onNodeClick={(_event, node) => {
              setSelectedId(node.id);
              setSelectedEdge(null);
            }}
            onEdgeClick={(_event, edge) => {
              setSelectedEdge(edge);
              setSelectedId(null);
            }}
          >
            <Background gap={20} size={1} color="var(--border)" />
            <Controls showInteractive={false} />
            <MiniMap pannable zoomable className="hidden md:block" />
          </ReactFlow>
          {empty ? (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background/40">
              <div className="pointer-events-auto max-w-md rounded-xl border bg-card/95 shadow-sm">
                <EmptyState
                  icon={<NetworkIcon className="size-4" />}
                  title="No architecture graph"
                  description={`${projectName} has no indexed files or endpoints yet. Index a repository to populate this canvas. Topology is not invented.`}
                />
              </div>
            </div>
          ) : null}
        </div>
        <aside className="rounded-xl border bg-card p-4 text-sm" data-testid="architecture-detail">
          {selectedEdge ? (
            <div className="space-y-2">
              <p className="font-medium">Relationship</p>
              <p className="font-mono text-xs text-muted-foreground">
                {selectedEdge.source} → {selectedEdge.target}
              </p>
              <p className="text-muted-foreground">Relationship is derived from indexed source evidence in this project.</p>
            </div>
          ) : selectedData ? (
            <div className="space-y-2">
              <p className="font-medium">{selectedData.label}</p>
              <p className="font-mono text-xs text-muted-foreground">{selectedData.path}</p>
              <p className="text-muted-foreground">{selectedData.evidence}</p>
            </div>
          ) : (
            <p className="text-muted-foreground">
              Select a node to inspect its indexed file or endpoint evidence.
            </p>
          )}
        </aside>
      </div>
    </div>
  );
}
