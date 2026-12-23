import { describe, expect, it } from "vitest";
import { extractEndpoints } from "./endpoints";
import { extractImports } from "./imports";
import { extractSchemaObjects } from "./schema";
import { extractSymbols } from "./symbols";

describe("deterministic parsers", () => {
  it("extracts Express, FastAPI, and Next.js App Router endpoints", () => {
    expect(extractEndpoints("src/server.ts", `app.post("/payments/tokenize", handler)`)).toEqual([
      { method: "POST", path: "/payments/tokenize", framework: "Express" },
    ]);
    expect(extractEndpoints("workers/tasks.py", `@app.get("/tasks")\ndef list_tasks():\n    return []`)).toEqual([
      { method: "GET", path: "/tasks", framework: "FastAPI" },
    ]);
    expect(
      extractEndpoints("src/app/api/orders/[id]/route.ts", "export async function GET() { return new Response(); }"),
    ).toEqual([{ method: "GET", path: "/api/orders/:id", framework: "Next.js" }]);
  });

  it("extracts symbols, imports, and SQL schema objects", () => {
    expect(extractSymbols("src/payments.ts", "export async function tokenizeCard() {}").map((row) => row.name)).toEqual(
      ["tokenizeCard"],
    );
    expect(extractImports("src/server.ts", `import express from "express";\nimport { tokenizeCard } from "./payments";`)).toEqual(
      expect.arrayContaining([
        { specifier: "express", kind: "package" },
        { specifier: "./payments", kind: "relative" },
      ]),
    );
    expect(extractSchemaObjects("db/schema.sql", "create table if not exists public.orders (id uuid);")).toEqual([
      { kind: "table", name: "orders", excerpt: "create table if not exists public.orders" },
    ]);
  });
});
