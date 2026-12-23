import { describe, expect, it } from "vitest";
import { classifyPath } from "./files";

describe("classifyPath", () => {
  it("skips dependencies, binaries, lockfiles, and generated output", () => {
    expect(classifyPath("node_modules/express/index.js").skip).toBe(true);
    expect(classifyPath("dist/bundle.js").skip).toBe(true);
    expect(classifyPath("pnpm-lock.yaml").skip).toBe(true);
    expect(classifyPath("assets/logo.png").skip).toBe(true);
    expect(classifyPath("src/api.generated.ts").skip).toBe(true);
  });

  it("indexes source, schema, and tests", () => {
    expect(classifyPath("src/server.ts")).toMatchObject({ classification: "source", skip: false });
    expect(classifyPath("db/schema.sql")).toMatchObject({ classification: "schema", skip: false });
    expect(classifyPath("src/server.test.ts")).toMatchObject({ classification: "test", skip: false });
  });
});
