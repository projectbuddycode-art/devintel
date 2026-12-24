import { describe, expect, it } from "vitest";
import { asUser, clearUser, createMigratedDatabase } from "./testing/pglite-harness";

describe("scan stages and report migration", { timeout: 60_000 }, () => {
  it("creates tenant-scoped stage and report tables with retry deduplication", async () => {
    const db = await createMigratedDatabase();
    try {
      const stageColumns = await db.query<{ column_name: string }>(`
        select column_name
        from information_schema.columns
        where table_schema = 'public' and table_name = 'analysis_run_stages'
        order by column_name
      `);
      expect(stageColumns.rows.map((row) => row.column_name)).toEqual(expect.arrayContaining([
        "analysis_run_id",
        "attempt",
        "completed_at",
        "error",
        "evidence_count",
        "finding_count",
        "organization_id",
        "processed_count",
        "project_id",
        "stage_id",
        "started_at",
        "status",
      ]));

      const reportColumns = await db.query<{ column_name: string }>(`
        select column_name
        from information_schema.columns
        where table_schema = 'public' and table_name = 'reports'
        order by column_name
      `);
      expect(reportColumns.rows.map((row) => row.column_name)).toEqual(expect.arrayContaining([
        "analysis_run_id",
        "category",
        "commit_sha",
        "content",
        "findings",
        "limitations",
        "repository_id",
        "scope",
        "status",
      ]));

      const constraints = await db.query<{ indexdef: string }>(`
        select pg_get_indexdef(indexrelid) as indexdef
        from pg_index
        where indrelid = 'public.analysis_run_stages'::regclass
      `);
      expect(constraints.rows.map((row) => row.indexdef).join(" ")).toContain("analysis_run_id, stage_id, attempt");
    } finally {
      await db.close();
    }
  });

  it("rejects duplicate retries and report regeneration, and denies cross-tenant reads", async () => {
    const db = await createMigratedDatabase();
    const userA = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const userB = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const orgA = "11111111-1111-4111-8111-111111111111";
    const orgB = "22222222-2222-4222-8222-222222222222";
    const projectA = "33333333-3333-4333-8333-333333333333";
    const projectB = "44444444-4444-4333-8333-444444444444";
    const repoA = "55555555-5555-4555-8555-555555555555";
    const runA = "66666666-6666-4666-8666-666666666666";
    try {
      await db.exec(`
        insert into auth.users (id, email, raw_user_meta_data) values
          ('${userA}', 'tenant-a@devintel.test', '{"full_name":"Tenant A"}'),
          ('${userB}', 'tenant-b@devintel.test', '{"full_name":"Tenant B"}');
        insert into public.organizations (id, name, slug, created_by) values
          ('${orgA}', 'Tenant A', 'tenant-a', '${userA}'),
          ('${orgB}', 'Tenant B', 'tenant-b', '${userB}');
        insert into public.projects (id, organization_id, name, slug, status, created_by) values
          ('${projectA}', '${orgA}', 'Project A', 'project-a', 'active', '${userA}'),
          ('${projectB}', '${orgB}', 'Project B', 'project-b', 'active', '${userB}');
        insert into public.repositories (id, organization_id, project_id, provider, external_id, full_name, default_branch, status)
          values ('${repoA}', '${orgA}', '${projectA}', 'github', '100', 'tenant-a/repo', 'main', 'connected');
        insert into public.analysis_runs (
          id, organization_id, project_id, kind, status, trigger, repository_id, branch, commit_sha
        ) values (
          '${runA}', '${orgA}', '${projectA}', 'repository', 'failed', 'manual', '${repoA}', 'main', 'abc123'
        );
      `);

      await db.exec(`
        insert into public.analysis_run_stages (
          organization_id, project_id, analysis_run_id, stage_id, status, attempt,
          started_at, completed_at, error, stats
        ) values (
          '${orgA}', '${projectA}', '${runA}', 'repository_indexing', 'failed', 1,
          timezone('utc', now()), timezone('utc', now()), 'GitHub API 401', '{"attempt":1}'
        );
      `);

      await expect(db.exec(`
        insert into public.analysis_run_stages (
          organization_id, project_id, analysis_run_id, stage_id, status, attempt, stats
        ) values (
          '${orgA}', '${projectA}', '${runA}', 'repository_indexing', 'failed', 1, '{}'
        );
      `)).rejects.toThrow();

      await db.exec(`
        insert into public.reports (
          organization_id, project_id, repository_id, analysis_run_id, category, title,
          dedupe_key, status, commit_sha, scope, content, findings, evidence, limitations
        ) values (
          '${orgA}', '${projectA}', '${repoA}', '${runA}', 'security', 'Security report',
          '${runA}:security', 'succeeded', 'abc123', '{"project":"A"}', '{"summary":"Stored"}',
          '[{"name":"high","count":1}]', '[{"source":"abc123"}]', '[{"name":"No live scanner"}]'
        );
      `);

      await expect(db.exec(`
        insert into public.reports (
          organization_id, project_id, repository_id, analysis_run_id, category, title,
          dedupe_key, status, commit_sha, scope, content
        ) values (
          '${orgA}', '${projectA}', '${repoA}', '${runA}', 'security', 'Duplicate report',
          '${runA}:security', 'succeeded', 'abc123', '{}', '{}'
        );
      `)).rejects.toThrow();

      await db.exec("set role rls_actor");
      await asUser(db, userA);
      const aStage = await db.query<{ status: string; error: string }>(`
        select status, error from public.analysis_run_stages
        where organization_id = '${orgA}' and analysis_run_id = '${runA}'
      `);
      expect(aStage.rows).toEqual([{ status: "failed", error: "GitHub API 401" }]);

      const aReport = await db.query<{ commit_sha: string; title: string }>(`
        select commit_sha, title from public.reports
        where organization_id = '${orgA}' and project_id = '${projectA}'
      `);
      expect(aReport.rows).toEqual([{ commit_sha: "abc123", title: "Security report" }]);

      await clearUser(db);
      await asUser(db, userB);
      const bReports = await db.query<{ id: string }>(`
        select id from public.reports
        where organization_id = '${orgA}'
      `);
      expect(bReports.rows).toEqual([]);
    } finally {
      await db.close();
    }
  });
});
