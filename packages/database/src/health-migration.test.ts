import { describe, expect, it } from "vitest";
import {
  createDatabaseBeforeMigration,
  readSql,
} from "./testing/pglite-harness";

const HEALTH_MIGRATION = "20261223090000_health_remediation.sql";
const USER_ID = "11111111-1111-4111-8111-111111111111";
const ORGANIZATION_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const PROJECT_ID = "cccc1111-1111-4111-8111-111111111111";
const ANALYSIS_RUN_ID = "dddd1111-1111-4111-8111-111111111111";

describe("health remediation migration", { timeout: 60_000 }, () => {
  it("migrates legacy finding statuses and preserves resolved findings", async () => {
    const db = await createDatabaseBeforeMigration(HEALTH_MIGRATION);

    try {
      await db.exec(`
        insert into auth.users (id, email, raw_user_meta_data)
        values ('${USER_ID}', 'migration-test@devintel.test', '{"full_name":"Migration Test"}');

        insert into public.organizations (id, name, slug, created_by)
        values ('${ORGANIZATION_ID}', 'Migration Test', 'migration-test', '${USER_ID}');

        insert into public.projects (id, organization_id, name, slug, status, created_by)
        values ('${PROJECT_ID}', '${ORGANIZATION_ID}', 'Migration Test', 'migration-test', 'active', '${USER_ID}');

        insert into public.analysis_runs (
          id, organization_id, project_id, kind, status, trigger
        )
        values (
          '${ANALYSIS_RUN_ID}', '${ORGANIZATION_ID}', '${PROJECT_ID}', 'health', 'succeeded', 'manual'
        );

        insert into public.findings (
          organization_id, project_id, analysis_run_id, severity, category, title, status
        )
        values
          ('${ORGANIZATION_ID}', '${PROJECT_ID}', '${ANALYSIS_RUN_ID}', 'low', 'test', 'Open', 'open'),
          ('${ORGANIZATION_ID}', '${PROJECT_ID}', '${ANALYSIS_RUN_ID}', 'low', 'test', 'Acknowledged', 'acknowledged'),
          ('${ORGANIZATION_ID}', '${PROJECT_ID}', '${ANALYSIS_RUN_ID}', 'low', 'test', 'Dismissed', 'dismissed'),
          ('${ORGANIZATION_ID}', '${PROJECT_ID}', '${ANALYSIS_RUN_ID}', 'low', 'test', 'Resolved', 'resolved');
      `);

      await db.exec(await readSql(`supabase/migrations/${HEALTH_MIGRATION}`));

      const { rows } = await db.query<{ title: string; status: string }>(
        "select title, status from public.findings order by title",
      );

      expect(rows).toEqual([
        { title: "Acknowledged", status: "investigating" },
        { title: "Dismissed", status: "accepted_risk" },
        { title: "Open", status: "new" },
        { title: "Resolved", status: "resolved" },
      ]);
    } finally {
      await db.close();
    }
  });
});
