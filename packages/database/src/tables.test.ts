import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { CATALOG_TABLES } from "./tables";

const packageRoot = join(dirname(fileURLToPath(import.meta.url)), "..");

describe("versioned migrations", () => {
  it("define every catalog table exactly once", async () => {
    const migrationsDir = join(packageRoot, "supabase/migrations");
    const files = (await readdir(migrationsDir))
      .filter((file) => file.endsWith(".sql"))
      .sort();
    const sql = (
      await Promise.all(files.map((file) => readFile(join(migrationsDir, file), "utf8")))
    ).join("\n");

    for (const table of CATALOG_TABLES) {
      const matches = sql.match(new RegExp(`create table public\\.${table}\\b`, "g")) ?? [];
      expect(matches, table).toHaveLength(1);
    }
  });

  it("does not store credential columns", async () => {
    const migrationsDir = join(packageRoot, "supabase/migrations");
    const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql"));
    const sql = (
      await Promise.all(files.map((file) => readFile(join(migrationsDir, file), "utf8")))
    ).join("\n");

    expect(sql).not.toMatch(/\b(access_token|api_key|private_key|client_secret)\b/);
  });
});
