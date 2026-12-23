-- PRD intelligence: version metadata, extraction runs, proposed knowledge, job kind.

do $$
declare
  cname text;
begin
  select conname into cname
  from pg_constraint
  where conrelid = 'public.jobs'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%health.ping%';
  if cname is not null then
    execute format('alter table public.jobs drop constraint %I', cname);
  end if;
end
$$;

alter table public.jobs
  add constraint jobs_kind_check
  check (kind in ('health.ping', 'prd.process'));

alter table public.document_versions
  add column if not exists original_filename text,
  add column if not exists mime_type text,
  add column if not exists byte_size integer,
  add column if not exists storage_path text,
  add column if not exists source_format text;

alter table public.document_versions
  drop constraint if exists document_versions_source_format_check;

alter table public.document_versions
  add constraint document_versions_source_format_check
  check (
    source_format is null
    or source_format in ('pdf', 'docx', 'txt', 'md', 'csv')
  );

create unique index if not exists document_versions_document_checksum_idx
  on public.document_versions (document_id, checksum);

create table public.extraction_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  document_id uuid not null,
  document_version_id uuid not null,
  status text not null default 'queued'
    check (status in (
      'queued',
      'running',
      'awaiting_review',
      'approved',
      'rejected',
      'failed',
      'skipped_duplicate'
    )),
  checksum text not null,
  error text,
  blueprint jsonb not null default '{}'::jsonb,
  stats jsonb not null default '{}'::jsonb,
  job_id uuid references public.jobs (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (document_id, project_id, organization_id)
    references public.project_documents (id, project_id, organization_id) on delete cascade,
  foreign key (document_version_id, project_id, organization_id)
    references public.document_versions (id, project_id, organization_id) on delete cascade,
  constraint extraction_runs_blueprint_object check (jsonb_typeof(blueprint) = 'object'),
  constraint extraction_runs_stats_object check (jsonb_typeof(stats) = 'object')
);

comment on table public.extraction_runs is
  'PRD processing status. Model credentials stay in server env, never in rows.';

create table public.extraction_items (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  extraction_run_id uuid not null,
  document_version_id uuid not null,
  kind text not null
    check (kind in (
      'requirement',
      'objective',
      'business_rule',
      'workflow',
      'acceptance_criterion',
      'dependency',
      'ambiguity',
      'contradiction'
    )),
  provenance text not null check (provenance in ('explicit', 'inferred')),
  status text not null default 'proposed'
    check (status in ('proposed', 'approved', 'rejected')),
  stable_key text not null,
  title text not null,
  statement text not null,
  source_ref text not null,
  quote text,
  payload jsonb not null default '{}'::jsonb,
  promoted_requirement_id uuid,
  sort_order integer not null default 0,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (extraction_run_id, stable_key),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (extraction_run_id, project_id, organization_id)
    references public.extraction_runs (id, project_id, organization_id) on delete cascade,
  foreign key (document_version_id, project_id, organization_id)
    references public.document_versions (id, project_id, organization_id) on delete cascade,
  constraint extraction_items_payload_object check (jsonb_typeof(payload) = 'object')
);

comment on column public.extraction_items.provenance is
  'explicit = documented in the source; inferred = derived and requires approval.';

create index extraction_runs_project_id_idx on public.extraction_runs (project_id);
create index extraction_runs_document_version_id_idx on public.extraction_runs (document_version_id);
create index extraction_runs_checksum_idx on public.extraction_runs (checksum);
create index extraction_items_run_id_idx on public.extraction_items (extraction_run_id);
create index extraction_items_project_id_idx on public.extraction_items (project_id);

create trigger extraction_runs_set_updated_at
  before update on public.extraction_runs
  for each row execute function public.set_updated_at();

create trigger extraction_items_set_updated_at
  before update on public.extraction_items
  for each row execute function public.set_updated_at();

alter table public.extraction_runs enable row level security;
alter table public.extraction_items enable row level security;

create policy extraction_runs_select on public.extraction_runs
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy extraction_runs_insert on public.extraction_runs
  for insert to authenticated
  with check (public.can_write_org(organization_id));

create policy extraction_runs_update on public.extraction_runs
  for update to authenticated
  using (public.can_write_org(organization_id))
  with check (public.can_write_org(organization_id));

create policy extraction_runs_delete on public.extraction_runs
  for delete to authenticated
  using (public.can_admin_org(organization_id));

create policy extraction_items_select on public.extraction_items
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy extraction_items_insert on public.extraction_items
  for insert to authenticated
  with check (public.can_write_org(organization_id));

create policy extraction_items_update on public.extraction_items
  for update to authenticated
  using (public.can_write_org(organization_id))
  with check (public.can_write_org(organization_id));

create policy extraction_items_delete on public.extraction_items
  for delete to authenticated
  using (public.can_admin_org(organization_id));

do $$
begin
  if exists (select 1 from information_schema.schemata where schema_name = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values (
      'project-documents',
      'project-documents',
      false,
      10485760,
      array[
        'application/pdf',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'text/plain',
        'text/markdown',
        'text/csv'
      ]
    )
    on conflict (id) do nothing;
  end if;
end
$$;
