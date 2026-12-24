-- Requirement-to-code alignment findings and documented scores.

do $$
declare
  cname text;
begin
  select conname into cname
  from pg_constraint
  where conrelid = 'public.jobs'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%repo.sync%';
  if cname is not null then
    execute format('alter table public.jobs drop constraint %I', cname);
  end if;
end
$$;

alter table public.jobs
  add constraint jobs_kind_check
  check (kind in ('health.ping', 'prd.process', 'repo.sync', 'alignment.run'));

do $$
declare
  cname text;
begin
  select conname into cname
  from pg_constraint
  where conrelid = 'public.analysis_runs'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%repository%';
  if cname is not null then
    execute format('alter table public.analysis_runs drop constraint %I', cname);
  end if;
end
$$;

alter table public.analysis_runs
  add constraint analysis_runs_kind_check
  check (kind in ('repository', 'document', 'architecture', 'health', 'alignment'));

create table public.alignment_findings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  analysis_run_id uuid not null,
  requirement_id uuid,
  requirement_ref text not null,
  alignment_status text not null
    check (alignment_status in ('implemented', 'partial', 'missing', 'unverified', 'conflicting')),
  source text not null check (source in ('deterministic', 'ai')),
  severity text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  title text not null,
  explanation text not null,
  file_path text,
  symbol text,
  content_hash text,
  commit_sha text,
  business_impact text not null,
  technical_impact text not null,
  confidence numeric not null check (confidence >= 0 and confidence <= 1),
  recommended_correction text not null,
  verification_steps text not null,
  evidence jsonb not null default '[]'::jsonb,
  ai_conclusion text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (analysis_run_id, project_id, organization_id)
    references public.analysis_runs (id, project_id, organization_id) on delete cascade,
  foreign key (requirement_id, project_id, organization_id)
    references public.requirements (id, project_id, organization_id) on delete set null (requirement_id),
  constraint alignment_findings_evidence_array check (jsonb_typeof(evidence) = 'array')
);

comment on table public.alignment_findings is
  'Requirement-to-code comparison. Deterministic status is stored separately from optional AI notes. Scores are not invented.';

create table public.alignment_scores (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  analysis_run_id uuid not null,
  kind text not null check (kind in ('engineering_health', 'product_alignment')),
  score numeric check (score is null or (score >= 0 and score <= 100)),
  formula text not null,
  coverage jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  unique (analysis_run_id, kind),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (analysis_run_id, project_id, organization_id)
    references public.analysis_runs (id, project_id, organization_id) on delete cascade,
  constraint alignment_scores_coverage_object check (jsonb_typeof(coverage) = 'object')
);

comment on table public.alignment_scores is
  'Engineering Health and Product Alignment. Null score means insufficient coverage, not a zero result.';

create index alignment_findings_project_id_idx on public.alignment_findings (project_id);
create index alignment_findings_run_id_idx on public.alignment_findings (analysis_run_id);
create index alignment_scores_project_id_idx on public.alignment_scores (project_id);

create trigger alignment_findings_set_updated_at
  before update on public.alignment_findings
  for each row execute function public.set_updated_at();

alter table public.alignment_findings enable row level security;
alter table public.alignment_scores enable row level security;

do $$
declare
  write_tables text[] := array['alignment_findings', 'alignment_scores'];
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
