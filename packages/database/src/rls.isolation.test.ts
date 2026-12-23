import { describe, expect, it } from "vitest";
import { CATALOG_TABLES } from "./tables";
import { asUser, clearUser, createMigratedDatabase } from "./testing/pglite-harness";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const USER_C = "33333333-3333-4333-8333-333333333333";
const ORG_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const ORG_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const PROJECT_A = "cccc1111-1111-4111-8111-111111111111";
const PROJECT_B = "cccc2222-2222-4222-8222-222222222222";

describe("multi-tenant schema and RLS", { timeout: 30_000 }, () => {
  it("creates the catalog tables from versioned migrations", async () => {
    const db = await createMigratedDatabase();
    const { rows } = await db.query<{ table_name: string }>(
      `
      select table_name
      from information_schema.tables
      where table_schema = 'public'
        and table_type = 'BASE TABLE'
      order by table_name
      `,
    );

    const names = rows.map((row) => row.table_name);
    for (const table of CATALOG_TABLES) {
      expect(names).toContain(table);
    }
    await db.close();
  });

  it("isolates organizations and denies unauthorized writes", async () => {
    const db = await createMigratedDatabase();

    await db.exec(`
      insert into auth.users (id, email, raw_user_meta_data)
      values
        ('${USER_A}', 'a@devintel.test', '{"full_name":"Ada"}'),
        ('${USER_B}', 'b@devintel.test', '{"full_name":"Bea"}'),
        ('${USER_C}', 'c@devintel.test', '{"full_name":"Cara"}');

      insert into public.organizations (id, name, slug, created_by)
      values
        ('${ORG_A}', 'Northstar', 'northstar', '${USER_A}'),
        ('${ORG_B}', 'Helios', 'helios', '${USER_B}');

      insert into public.projects (id, organization_id, name, slug, status, created_by)
      values
        ('${PROJECT_A}', '${ORG_A}', 'Platform', 'platform', 'active', '${USER_A}'),
        ('${PROJECT_B}', '${ORG_B}', 'Billing', 'billing', 'active', '${USER_B}');

      insert into public.memberships (organization_id, profile_id, role)
      values ('${ORG_A}', '${USER_C}', 'viewer')
      on conflict do nothing;
    `);

    await db.exec("set role rls_actor");

    await asUser(db, USER_A);
    const visibleToA = await db.query<{ id: string }>(
      "select id from public.organizations order by slug",
    );
    expect(visibleToA.rows.map((row) => row.id)).toEqual([ORG_A]);

    const projectsA = await db.query<{ id: string }>("select id from public.projects");
    expect(projectsA.rows.map((row) => row.id)).toEqual([PROJECT_A]);

    await db.exec(`
      insert into public.project_documents (organization_id, project_id, title, kind, created_by)
      values ('${ORG_A}', '${PROJECT_A}', 'Platform spec', 'spec', '${USER_A}')
    `);

    await expect(
      db.exec(`
        insert into public.project_documents (organization_id, project_id, title, kind, created_by)
        values ('${ORG_B}', '${PROJECT_B}', 'Secret', 'spec', '${USER_A}')
      `),
    ).rejects.toThrow();

    await asUser(db, USER_B);
    const visibleToB = await db.query<{ id: string }>("select id from public.organizations");
    expect(visibleToB.rows.map((row) => row.id)).toEqual([ORG_B]);

    await asUser(db, USER_C);
    await expect(
      db.exec(`
        insert into public.project_documents (organization_id, project_id, title, kind, created_by)
        values ('${ORG_A}', '${PROJECT_A}', 'Viewer write', 'spec', '${USER_C}')
      `),
    ).rejects.toThrow();

    const readable = await db.query<{ id: string }>("select id from public.projects");
    expect(readable.rows.map((row) => row.id)).toEqual([PROJECT_A]);

    await asUser(db, USER_A);
    const documentId = "dddd1111-1111-4111-8111-111111111111";
    const versionId = "eeee1111-1111-4111-8111-111111111111";
    await db.exec(`
      insert into public.project_documents (id, organization_id, project_id, title, kind, created_by)
      values ('${documentId}', '${ORG_A}', '${PROJECT_A}', 'Checkout PRD', 'prd', '${USER_A}');

      insert into public.document_versions (
        id, organization_id, project_id, document_id, version_number, content, checksum, source_format
      )
      values (
        '${versionId}', '${ORG_A}', '${PROJECT_A}', '${documentId}', 1, 'REQ-1 shall tokenize.', 'abc', 'md'
      );

      insert into public.extraction_runs (
        organization_id, project_id, document_id, document_version_id, status, checksum
      )
      values ('${ORG_A}', '${PROJECT_A}', '${documentId}', '${versionId}', 'awaiting_review', 'abc');
    `);

    await asUser(db, USER_B);
    const hiddenRuns = await db.query<{ id: string }>("select id from public.extraction_runs");
    expect(hiddenRuns.rows).toEqual([]);

    await asUser(db, USER_A);
    const repositoryId = "ffff1111-1111-4111-8111-111111111111";
    await db.exec(`
      insert into public.repositories (
        id, organization_id, project_id, provider, external_id, full_name, status
      )
      values (
        '${repositoryId}', '${ORG_A}', '${PROJECT_A}', 'github', '42', 'northstar-labs/platform-api', 'connected'
      );

      insert into public.repository_files (
        organization_id, project_id, repository_id, path, classification, content_hash, commit_sha, indexed
      )
      values (
        '${ORG_A}', '${PROJECT_A}', '${repositoryId}', 'src/server.ts', 'source', 'abc', 'deadbeef', true
      );
    `);

    await expect(
      db.exec(`
        insert into public.github_webhook_deliveries (delivery_id, event, payload_hash)
        values ('del-1', 'push', 'hash')
      `),
    ).rejects.toThrow();

    await asUser(db, USER_A);
    await db.exec(`
      insert into public.conversations (organization_id, project_id, title)
      values ('${ORG_A}', '${PROJECT_A}', 'Platform thread')
    `);

    await asUser(db, USER_B);
    const hiddenFiles = await db.query<{ path: string }>("select path from public.repository_files");
    expect(hiddenFiles.rows).toEqual([]);
    const hiddenConversations = await db.query<{ id: string }>("select id from public.conversations");
    expect(hiddenConversations.rows).toEqual([]);

    await clearUser(db);
    await db.exec("reset role");
    await db.close();
  });
});
