import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { architectureGraphFromAnalysis } from "./architecture-graph";
import { resetCatalogStoreForTests, seedTestCatalog, TEST_PROJECT_A_ID } from "./catalog-store";
import { ingestFixtureRepository, resetGithubStoreForTests } from "./github-store";

beforeEach(() => {
  seedTestCatalog();
});

afterEach(() => {
  resetGithubStoreForTests();
  resetCatalogStoreForTests();
});

describe("architecture graph", () => {
  it("builds nodes from indexed files and endpoints", async () => {
    const ingested = await ingestFixtureRepository(TEST_PROJECT_A_ID);
    expect(ingested.ok).toBe(true);
    if (!ingested.ok) {
      return;
    }
    const graph = architectureGraphFromAnalysis(ingested.analysis);
    expect(graph.nodes.length).toBeGreaterThan(0);
    expect(graph.nodes.some((node) => String(node.data.label).includes("/payments/tokenize"))).toBe(
      true,
    );
    expect(graph.edges.length).toBeGreaterThan(0);
  });

  it("does not invent a graph without analysis", () => {
    expect(architectureGraphFromAnalysis(null)).toEqual({ nodes: [], edges: [] });
  });
});
