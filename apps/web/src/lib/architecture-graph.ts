import type { StoredAnalysis } from "@/lib/github-store";
import type { Edge, Node } from "@xyflow/react";

const MAX_FILE_NODES = 36;

export type ArchitectureNodeData = {
  label: string;
  kind: "file" | "endpoint";
  path: string;
  evidence: string;
};

export type ArchitectureGraph = {
  nodes: Node<ArchitectureNodeData>[];
  edges: Edge[];
};

function fileLabel(path: string): string {
  const parts = path.split("/").filter(Boolean);
  return parts.slice(-2).join("/") || path;
}

function resolveRelative(fromPath: string, specifier: string): string {
  const fromParts = fromPath.split("/");
  fromParts.pop();
  const specParts = specifier.split("/");
  for (const part of specParts) {
    if (part === "." || part === "") {
      continue;
    }
    if (part === "..") {
      fromParts.pop();
      continue;
    }
    fromParts.push(part);
  }
  return fromParts.join("/");
}

function matchingNodeId(candidate: string, nodeIds: readonly string[]): string | null {
  const withoutExt = candidate.replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/u, "");
  return (
    nodeIds.find((id) => {
      const idWithoutExt = id.replace(/\.(ts|tsx|js|jsx|mjs|cjs)$/u, "");
      return id === candidate || idWithoutExt === withoutExt || idWithoutExt === candidate;
    }) ?? null
  );
}

export function architectureGraphFromAnalysis(analysis: StoredAnalysis | null): ArchitectureGraph {
  if (!analysis) {
    return { nodes: [], edges: [] };
  }

  const indexed = analysis.files.filter((row) => row.file.indexed).slice(0, MAX_FILE_NODES);
  const nodes: Node<ArchitectureNodeData>[] = indexed.map((row, index) => ({
    id: row.file.path,
    position: {
      x: (index % 6) * 200,
      y: Math.floor(index / 6) * 120,
    },
    data: {
      label: fileLabel(row.file.path),
      kind: "file",
      path: row.file.path,
      evidence: `${row.file.language ?? "source"} · ${row.symbols.length} symbols`,
    },
  }));

  const endpointNodes: Node<ArchitectureNodeData>[] = [];
  let endpointIndex = 0;
  for (const row of indexed) {
    for (const endpoint of row.endpoints) {
      const id = `endpoint:${row.file.path}:${endpoint.method}:${endpoint.path}`;
      endpointNodes.push({
        id,
        position: {
          x: (endpointIndex % 6) * 200,
          y: 140 + Math.floor(indexed.length / 6) * 120 + Math.floor(endpointIndex / 6) * 90,
        },
        data: {
          label: `${endpoint.method} ${endpoint.path}`,
          kind: "endpoint",
          path: row.file.path,
          evidence: `${endpoint.framework} route extracted from ${row.file.path}`,
        },
        style: { borderColor: "var(--primary)" },
      });
      endpointIndex += 1;
    }
  }

  const nodeIds = nodes.map((node) => node.id);
  const edges: Edge[] = [];
  for (const row of indexed) {
    for (const item of row.imports) {
      if (item.kind !== "relative") {
        continue;
      }
      const resolved = resolveRelative(row.file.path, item.specifier);
      const target = matchingNodeId(resolved, nodeIds);
      if (!target || target === row.file.path) {
        continue;
      }
      edges.push({
        id: `${row.file.path}->${target}:${item.specifier}`,
        source: row.file.path,
        target,
      });
    }
    for (const endpoint of row.endpoints) {
      const target = `endpoint:${row.file.path}:${endpoint.method}:${endpoint.path}`;
      edges.push({
        id: `${row.file.path}->${target}`,
        source: row.file.path,
        target,
      });
    }
  }

  return {
    nodes: [...nodes, ...endpointNodes],
    edges,
  };
}
