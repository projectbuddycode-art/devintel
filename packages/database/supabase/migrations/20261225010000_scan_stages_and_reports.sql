-- Persistent scan stage history and durable report metadata/content.

alter table public.analysis_runs
  add column if not exists repository_id uuid,
  add column if not exists branch text,
  add column if not exists commit_sha text;

alter table public.analysis_runs
  add constraint analysis_runs_repository_tenant_fk
  foreign key (repository_id, project_id, organization_id)
  references public.repositories (id, project_id, organization_id)
  on delete set null;

create table public.analysis_run_stages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  analysis_run_id uuid not null,
  stage_id text not null,
  status text not null check (status in ('pending', 'queued', 'running', 'completed', 'failed', 'skipped', 'not_configured')),
  attempt integer not null default 1,
  started_at timestamptz,
  completed_at timestamptz,
  processed_count integer,
  finding_count integer,
  evidence_count integer,
  error text,
  stats jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (analysis_run_id, stage_id, attempt),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (analysis_run_id, project_id, organization_id)
    references public.analysis_runs (id, project_id, organization_id) on delete cascade,
  constraint analysis_run_stages_stats_object check (jsonb_typeof(stats) = 'object')
);

create index analysis_run_stages_run_idx
  on public.analysis_run_stages (analysis_run_id, created_at);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  repository_id uuid,
  analysis_run_id uuid,
  category text not null,
  title text not null,
  dedupe_key text not null,
  status text not null check (status in ('queued', 'succeeded', 'failed')),
  commit_sha text,
  scope jsonb not null default '{}'::jsonb,
  content jsonb,
  content_ref text,
  findings jsonb not null default '[]'::jsonb,
  evidence jsonb not null default '[]'::jsonb,
  limitations jsonb not null default '[]'::jsonb,
  error text,
  generated_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, project_id, category, dedupe_key),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (repository_id, project_id, organization_id)
    references public.repositories (id, project_id, organization_id) on delete set null,
  foreign key (analysis_run_id, project_id, organization_id)
    references public.analysis_runs (id, project_id, organization_id) on delete set null,
  constraint reports_scope_object check (jsonb_typeof(scope) = 'object'),
  constraint reports_findings_array check (jsonb_typeof(findings) = 'array'),
  constraint reports_evidence_array check (jsonb_typeof(evidence) = 'array'),
  constraint reports_limitations_array check (jsonb_typeof(limitations) = 'array')
);

create index reports_project_category_idx
  on public.reports (project_id, category, created_at desc);
create index reports_analysis_run_idx
  on public.reports (analysis_run_id);

alter table public.analysis_run_stages enable row level security;
alter table public.reports enable row level security;

create policy analysis_run_stages_select on public.analysis_run_stages
  for select to authenticated
  using (organization_id in (select public.org_ids_for_current_user()));

create policy reports_select on public.reports
  for select to authenticated
  using (organization_id in (select public.org_ids_for_current_user()));

create trigger analysis_run_stages_set_updated_at
  before update on public.analysis_run_stages
  for each row execute function public.set_updated_at();

create trigger reports_set_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();
