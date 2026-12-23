-- Software health findings, remediations, verification, approvals, notifications.

do $$
declare
  cname text;
begin
  select conname into cname
  from pg_constraint
  where conrelid = 'public.jobs'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%copilot.turn%';
  if cname is not null then
    execute format('alter table public.jobs drop constraint %I', cname);
  end if;
end
$$;

alter table public.jobs
  add constraint jobs_kind_check
  check (kind in (
    'health.ping',
    'prd.process',
    'repo.sync',
    'alignment.run',
    'copilot.turn',
    'health.scan',
    'health.remediate',
    'health.verify',
    'health.apply'
  ));

alter table public.findings
  add column if not exists repository_id uuid,
  add column if not exists commit_sha text,
  add column if not exists fingerprint text,
  add column if not exists rule_id text,
  add column if not exists business_explanation text,
  add column if not exists technical_explanation text,
  add column if not exists confidence numeric,
  add column if not exists evidence_type text,
  add column if not exists file_path text,
  add column if not exists start_line integer,
  add column if not exists end_line integer,
  add column if not exists symbol text,
  add column if not exists root_cause text,
  add column if not exists business_impact text,
  add column if not exists operational_impact text,
  add column if not exists recommended_correction text,
  add column if not exists detection_source text,
  add column if not exists first_detected_at timestamptz,
  add column if not exists last_verified_at timestamptz,
  add column if not exists exploitability text,
  add column if not exists exposure text,
  add column if not exists sensitive boolean not null default false,
  add column if not exists impact_kind text,
  add column if not exists evidence_excerpt text,
  add column if not exists priority integer;

update public.findings set status = 'new' where status = 'open';
update public.findings set status = 'investigating' where status = 'acknowledged';
update public.findings set status = 'accepted_risk' where status = 'dismissed';

do $$
declare
  cname text;
begin
  select conname into cname
  from pg_constraint
  where conrelid = 'public.findings'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%open%';
  if cname is not null then
    execute format('alter table public.findings drop constraint %I', cname);
  end if;
end
$$;

alter table public.findings
  add constraint findings_status_check
  check (status in (
    'new',
    'confirmed',
    'investigating',
    'fix_proposed',
    'fix_generated',
    'verification_running',
    'verification_failed',
    'awaiting_approval',
    'approved',
    'implemented',
    'resolved',
    'reopened',
    'accepted_risk'
  ));

create unique index if not exists findings_fingerprint_idx
  on public.findings (project_id, coalesce(repository_id::text, ''), fingerprint)
  where fingerprint is not null;

create table public.health_patches (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  finding_id uuid not null,
  patch_hash text not null,
  base_commit_sha text not null,
  generator text not null check (generator in ('deterministic', 'ai')),
  summary text not null,
  files jsonb not null,
  side_effects jsonb not null default '[]'::jsonb,
  sensitive boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  unique (finding_id, patch_hash),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (finding_id, project_id, organization_id)
    references public.findings (id, project_id, organization_id) on delete cascade,
  constraint health_patches_files_array check (jsonb_typeof(files) = 'array')
);

create table public.health_verification_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  finding_id uuid not null,
  patch_id uuid not null,
  patch_hash text not null,
  status text not null check (status in ('passed', 'failed', 'unavailable')),
  environment text not null,
  checks jsonb not null,
  limitations jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (patch_id, project_id, organization_id)
    references public.health_patches (id, project_id, organization_id) on delete cascade,
  constraint health_verification_checks_array check (jsonb_typeof(checks) = 'array')
);

create table public.health_approval_reports (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  finding_id uuid not null,
  patch_id uuid not null,
  verification_id uuid not null,
  patch_hash text not null,
  body jsonb not null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade
);

create table public.health_approvals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  finding_id uuid not null,
  report_id uuid not null,
  patch_hash text not null,
  decision text not null check (decision in ('approved', 'rejected', 'changes_requested')),
  comment text,
  actor_id uuid,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade
);

create table public.health_github_deliveries (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  finding_id uuid not null,
  patch_hash text not null,
  branch text,
  pull_request_number integer,
  pull_request_url text,
  status text not null check (status in ('pending', 'pushed', 'conflict', 'failed', 'unconfigured')),
  error text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade
);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid,
  kind text not null,
  title text not null,
  body text not null,
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, dedupe_key),
  foreign key (organization_id) references public.organizations (id) on delete cascade
);

create table public.audit_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid,
  actor_id uuid,
  action text not null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now()),
  foreign key (organization_id) references public.organizations (id) on delete cascade,
  constraint audit_events_payload_object check (jsonb_typeof(payload) = 'object')
);

create index health_patches_finding_id_idx on public.health_patches (finding_id);
create index health_verification_runs_patch_id_idx on public.health_verification_runs (patch_id);
create index notifications_organization_id_idx on public.notifications (organization_id);
create index audit_events_organization_id_idx on public.audit_events (organization_id);

alter table public.health_patches enable row level security;
alter table public.health_verification_runs enable row level security;
alter table public.health_approval_reports enable row level security;
alter table public.health_approvals enable row level security;
alter table public.health_github_deliveries enable row level security;
alter table public.notifications enable row level security;
alter table public.audit_events enable row level security;

do $$
declare
  write_tables text[] := array[
    'health_patches',
    'health_verification_runs',
    'health_approval_reports',
    'health_approvals',
    'health_github_deliveries'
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

create policy notifications_select on public.notifications
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy notifications_insert on public.notifications
  for insert to authenticated
  with check (public.can_write_org(organization_id));

create policy notifications_update on public.notifications
  for update to authenticated
  using (public.is_org_member(organization_id))
  with check (public.is_org_member(organization_id));

create policy audit_events_select on public.audit_events
  for select to authenticated
  using (public.can_admin_org(organization_id));

create policy audit_events_insert on public.audit_events
  for insert to authenticated
  with check (public.can_write_org(organization_id));

comment on column public.findings.priority is
  'Ranking aid: severityWeight * confidence * exposureMultiplier. Not a project health score.';
