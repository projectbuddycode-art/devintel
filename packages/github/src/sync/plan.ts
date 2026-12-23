import { classifyPath } from "../classify/files";
import type { GithubCompareFile, GithubTreeItem } from "../app/client";

export type SyncPlan = {
  mode: "full" | "incremental" | "skip";
  pathsToFetch: string[];
  pathsToDelete: string[];
};

export function planCommitSync(input: {
  currentSha: string;
  previousSha: string | null;
  tree: GithubTreeItem[];
  changed?: GithubCompareFile[];
}): SyncPlan {
  if (input.previousSha && input.previousSha === input.currentSha) {
    return { mode: "skip", pathsToFetch: [], pathsToDelete: [] };
  }

  if (input.previousSha && input.changed) {
    const pathsToFetch: string[] = [];
    const pathsToDelete: string[] = [];
    for (const file of input.changed) {
      if (file.status === "removed") {
        pathsToDelete.push(file.filename);
        continue;
      }
      const classified = classifyPath(file.filename);
      if (!classified.skip) {
        pathsToFetch.push(file.filename);
      }
    }
    return { mode: "incremental", pathsToFetch, pathsToDelete };
  }

  return {
    mode: "full",
    pathsToFetch: input.tree
      .filter((item) => item.type === "blob")
      .filter((item) => !classifyPath(item.path, item.size ?? 0).skip)
      .map((item) => item.path),
    pathsToDelete: [],
  };
}
