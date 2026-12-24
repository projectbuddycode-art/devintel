import { PGlite } from "@electric-sql/pglite";
import { readdir, readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const packageRoot = join(here, "..", "..");

export async function readSql(relativePath: string): Promise<string> {
  return readFile(join(packageRoot, relativePath), "utf8");
}

export async function createMigratedDatabase(): Promise<PGlite> {
  return createDatabase();
}

export async function createDatabaseBeforeMigration(targetMigration: string): Promise<PGlite> {
  return createDatabase(targetMigration);
}

async function createDatabase(stopBeforeMigration?: string): Promise<PGlite> {
  const db = new PGlite();
  await db.exec(await readSql("src/testing/auth-stub.sql"));

  const migrationsDir = join(packageRoot, "supabase/migrations");
  const files = (await readdir(migrationsDir)).filter((file) => file.endsWith(".sql")).sort();
  let targetMigrationFound = stopBeforeMigration === undefined;
  for (const file of files) {
    if (file === stopBeforeMigration) {
      targetMigrationFound = true;
      break;
    }
    await execMigration(db, await readSql(`supabase/migrations/${file}`));
  }
  if (!targetMigrationFound) {
    await db.close();
    throw new Error(`Migration not found: ${stopBeforeMigration}`);
  }

  await db.exec(`
    grant usage on schema public to rls_actor;
    grant select, insert, update, delete on all tables in schema public to rls_actor;
    grant usage, select on all sequences in schema public to rls_actor;
    grant execute on all functions in schema public to rls_actor;
  `);

  return db;
}

async function execMigration(db: PGlite, sql: string): Promise<void> {
  try {
    await db.exec(sql);
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    if (!message.includes("pgcrypto")) {
      throw error;
    }

    await db.exec(sql.replace(/create extension if not exists pgcrypto;\s*/i, ""));
  }
}

export async function asUser(db: PGlite, profileId: string): Promise<void> {
  await db.exec(`
    select set_config('request.jwt.claim.sub', '${profileId}', false);
    select set_config('request.jwt.claim.role', 'authenticated', false);
  `);
}

export async function clearUser(db: PGlite): Promise<void> {
  await db.exec(`
    select set_config('request.jwt.claim.sub', '', false);
    select set_config('request.jwt.claim.role', '', false);
  `);
}
