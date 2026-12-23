-- GitHub App installations, webhook idempotency, repository index, evidence.

do $$
declare
  cname text;
begin
  select conname into cname
  from pg_constraint
  where conrelid = 'public.jobs'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%prd.process%';
  if cname is not null then
    execute format('alter table public.jobs drop constraint %I', cname);
  end if;
end
$$;

alter table public.jobs
  add constraint jobs_kind_check
  check (kind in ('health.ping', 'prd.process', 'repo.sync'));

alter table public.repositories
  add column if not exists html_url text,
  add column if not exists last_synced_sha text,
  add column if not exists last_synced_at timestamptz;

create table public.github_installations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  github_installation_id text not null,
  account_login text not null,
  account_type text not null check (account_type in ('User', 'Organization')),
  repository_selection text check (repository_selection in ('all', 'selected')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (github_installation_id),
  unique (id, organization_id),
  foreign key (organization_id) references public.organizations (id) on delete cascade
);

comment on table public.github_installations is
  'GitHub App installation metadata. Private keys and webhook secrets stay in server env.';

create table public.github_webhook_deliveries (
  delivery_id text primary key,
  event text not null,
  action text,
  installation_id text,
  payload_hash text not null,
  status text not null default 'received'
    check (status in ('received', 'processed', 'ignored', 'failed')),
  error text,
  received_at timestamptz not null default timezone('utc', now()),
  processed_at timestamptz
);

comment on table public.github_webhook_deliveries is
  'Idempotency ledger for GitHub webhook deliveries. Service-role writes only.';

create table public.repository_files (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  repository_id uuid not null,
  path text not null,
  language text,
  classification text not null
    check (classification in ('source', 'config', 'schema', 'docs', 'test', 'generated', 'ignored')),
  content_hash text not null,
  commit_sha text not null,
  byte_size integer not null default 0,
  indexed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (repository_id, path, commit_sha),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (repository_id, project_id, organization_id)
    references public.repositories (id, project_id, organization_id) on delete cascade
);

create table public.repository_symbols (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  repository_id uuid not null,
  file_id uuid not null,
  kind text not null
    check (kind in ('function', 'class', 'type', 'interface', 'const', 'method')),
  name text not null,
  start_line integer,
  signature text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (file_id, project_id, organization_id)
    references public.repository_files (id, project_id, organization_id) on delete cascade
);

create table public.repository_imports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  repository_id uuid not null,
  file_id uuid not null,
  specifier text not null,
  kind text not null check (kind in ('package', 'relative')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (file_id, project_id, organization_id)
    references public.repository_files (id, project_id, organization_id) on delete cascade
);

create table public.repository_endpoints (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  repository_id uuid not null,
  file_id uuid not null,
  method text not null,
  path text not null,
  framework text not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (file_id, project_id, organization_id)
    references public.repository_files (id, project_id, organization_id) on delete cascade
);

create table public.repository_schema_objects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  repository_id uuid not null,
  file_id uuid not null,
  kind text not null check (kind in ('table', 'enum', 'view', 'model')),
  name text not null,
  excerpt text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (file_id, project_id, organization_id)
    references public.repository_files (id, project_id, organization_id) on delete cascade
);

create table public.repository_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  repository_id uuid not null,
  file_path text not null,
  symbol text,
  content_hash text not null,
  commit_sha text not null,
  kind text not null
    check (kind in ('file', 'symbol', 'import', 'endpoint', 'schema')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (repository_id, project_id, organization_id)
    references public.repositories (id, project_id, organization_id) on delete cascade
);

comment on table public.repository_evidence is
  'Indexed repository facts for later requirement mapping. File path, symbol, hash, and commit SHA.';

create index github_installations_organization_id_idx on public.github_installations (organization_id);
create index repository_files_repository_id_idx on public.repository_files (repository_id);
create index repository_symbols_file_id_idx on public.repository_symbols (file_id);
create index repository_imports_file_id_idx on public.repository_imports (file_id);
create index repository_endpoints_repository_id_idx on public.repository_endpoints (repository_id);
create index repository_schema_objects_repository_id_idx on public.repository_schema_objects (repository_id);
create index repository_evidence_repository_id_idx on public.repository_evidence (repository_id);
create index repository_evidence_commit_sha_idx on public.repository_evidence (commit_sha);
create unique index repository_evidence_identity_idx
  on public.repository_evidence (
    repository_id,
    file_path,
    kind,
    content_hash,
    commit_sha,
    coalesce(symbol, '')
  );

create trigger github_installations_set_updated_at
  before update on public.github_installations
  for each row execute function public.set_updated_at();

create trigger repository_files_set_updated_at
  before update on public.repository_files
  for each row execute function public.set_updated_at();

alter table public.github_installations enable row level security;
alter table public.github_webhook_deliveries enable row level security;
alter table public.repository_files enable row level security;
alter table public.repository_symbols enable row level security;
alter table public.repository_imports enable row level security;
alter table public.repository_endpoints enable row level security;
alter table public.repository_schema_objects enable row level security;
alter table public.repository_evidence enable row level security;

create policy github_installations_select on public.github_installations
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy github_installations_insert on public.github_installations
  for insert to authenticated
  with check (public.can_admin_org(organization_id));

create policy github_installations_update on public.github_installations
  for update to authenticated
  using (public.can_admin_org(organization_id))
  with check (public.can_admin_org(organization_id));

create policy github_installations_delete on public.github_installations
  for delete to authenticated
  using (public.can_admin_org(organization_id));

-- Webhook deliveries are worker/service-role only.

do $$
declare
  write_tables text[] := array[
    'repository_files',
    'repository_symbols',
    'repository_imports',
    'repository_endpoints',
    'repository_schema_objects',
    'repository_evidence'
  ];
  t text;
begin
  foreach t in array write_tables loop
    execute format(
      'create policy %I_select on public.%I for select to authenticated using (public.is_org_member(organization_id))',
      t, t
    );
    execute format(
      'create policy %I_insert on public.%I for insert to authenticated with check (public.can_write_org(organization_id))',
      t, t
    );
    execute format(
      'create policy %I_update on public.%I for update to authenticated using (public.can_write_org(organization_id)) with check (public.can_write_org(organization_id))',
      t, t
    );
    execute format(
      'create policy %I_delete on public.%I for delete to authenticated using (public.can_admin_org(organization_id))',
      t, t
    );
  end loop;
end
$$;
