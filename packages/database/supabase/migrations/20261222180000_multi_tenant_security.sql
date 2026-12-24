-- DevIntel multi-tenant security and product catalog.
-- Additive: keeps organizations, projects, and jobs from 20261222120000.
-- Credentials, GitHub tokens, and AI secrets are forbidden in these tables.

-- ---------------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------------

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create or replace function public.set_updated_by()
returns trigger
language plpgsql
as $$
begin
  if auth.uid() is not null then
    new.updated_by = auth.uid();
  end if;
  return new;
end;
$$;

-- ---------------------------------------------------------------------------
-- Identity
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text,
  avatar_url text,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create table public.memberships (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  profile_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'member', 'viewer')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (organization_id, profile_id)
);

create index memberships_profile_id_idx on public.memberships (profile_id);
create index memberships_organization_id_idx on public.memberships (organization_id);

create trigger memberships_set_updated_at
  before update on public.memberships
  for each row execute function public.set_updated_at();

create or replace function public.current_profile_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid()
$$;

create or replace function public.org_ids_for_current_user()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select m.organization_id
  from public.memberships m
  where m.profile_id = auth.uid()
$$;

create or replace function public.is_org_member(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    where m.organization_id = p_organization_id
      and m.profile_id = auth.uid()
  )
$$;

create or replace function public.org_role(p_organization_id uuid)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select m.role
  from public.memberships m
  where m.organization_id = p_organization_id
    and m.profile_id = auth.uid()
  limit 1
$$;

create or replace function public.has_org_role(p_organization_id uuid, p_roles text[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.memberships m
    where m.organization_id = p_organization_id
      and m.profile_id = auth.uid()
      and m.role = any (p_roles)
  )
$$;

create or replace function public.can_write_org(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_org_role(p_organization_id, array['owner', 'admin', 'member'])
$$;

create or replace function public.can_admin_org(p_organization_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_org_role(p_organization_id, array['owner', 'admin'])
$$;

alter table public.organizations
  add column created_by uuid references public.profiles (id) on delete set null;

alter table public.projects
  add column created_by uuid references public.profiles (id) on delete set null;

alter table public.projects
  add constraint projects_id_organization_id_key unique (id, organization_id);

create index projects_organization_id_idx on public.projects (organization_id);
create index projects_created_by_idx on public.projects (created_by);
create index organizations_created_by_idx on public.organizations (created_by);

create or replace function public.add_organization_owner_membership()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.created_by is not null then
    insert into public.memberships (organization_id, profile_id, role)
    values (new.id, new.created_by, 'owner')
    on conflict (organization_id, profile_id) do nothing;
  end if;
  return new;
end;
$$;

create trigger organizations_add_owner_membership
  after insert on public.organizations
  for each row execute function public.add_organization_owner_membership();

create or replace function public.prevent_last_owner_removal()
returns trigger
language plpgsql
as $$
declare
  remaining_owners integer;
begin
  if (tg_op = 'DELETE' and old.role = 'owner')
     or (tg_op = 'UPDATE' and old.role = 'owner' and new.role is distinct from 'owner') then
    select count(*) into remaining_owners
    from public.memberships
    where organization_id = old.organization_id
      and role = 'owner'
      and profile_id is distinct from old.profile_id;

    if remaining_owners = 0 then
      raise exception 'Cannot remove the last owner of an organization';
    end if;
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

create trigger memberships_prevent_last_owner
  before update or delete on public.memberships
  for each row execute function public.prevent_last_owner_removal();

-- ---------------------------------------------------------------------------
-- Existing jobs: bind to project ownership
-- ---------------------------------------------------------------------------

alter table public.jobs
  add constraint jobs_project_organization_fkey
  foreign key (project_id, organization_id)
  references public.projects (id, organization_id)
  on delete set null (project_id);

create index jobs_organization_id_idx on public.jobs (organization_id);
create index jobs_project_id_idx on public.jobs (project_id);

-- ---------------------------------------------------------------------------
-- Product catalog
-- ---------------------------------------------------------------------------

create table public.repositories (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  provider text not null check (provider in ('github')),
  external_id text not null,
  full_name text not null,
  default_branch text,
  installation_id text,
  status text not null default 'connected'
    check (status in ('connected', 'disconnected', 'revoked')),
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (project_id, provider, external_id),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade
);

comment on table public.repositories is
  'Repository metadata only. Access tokens and webhook secrets stay in server env, never in rows.';

create table public.project_documents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  title text not null,
  kind text not null check (kind in ('prd', 'spec', 'brief', 'other')),
  current_version_id uuid,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade
);

create table public.document_versions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  document_id uuid not null,
  version_number integer not null check (version_number > 0),
  content text not null,
  checksum text not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (document_id, version_number),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (document_id, project_id, organization_id)
    references public.project_documents (id, project_id, organization_id) on delete cascade
);

comment on table public.document_versions is
  'Immutable document history. Rows are insert-only for authenticated users.';

alter table public.project_documents
  add constraint project_documents_current_version_fkey
  foreign key (current_version_id, project_id, organization_id)
  references public.document_versions (id, project_id, organization_id)
  on delete set null (current_version_id);

create table public.requirements (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  document_id uuid,
  title text not null,
  statement text not null,
  status text not null default 'draft'
    check (status in ('draft', 'active', 'deprecated')),
  priority text not null default 'p2'
    check (priority in ('p0', 'p1', 'p2', 'p3')),
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (document_id, project_id, organization_id)
    references public.project_documents (id, project_id, organization_id) on delete set null (document_id)
);

create table public.acceptance_criteria (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  requirement_id uuid not null,
  statement text not null,
  sort_order integer not null default 0,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (requirement_id, project_id, organization_id)
    references public.requirements (id, project_id, organization_id) on delete cascade
);

create table public.business_rules (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  requirement_id uuid,
  title text not null,
  statement text not null,
  status text not null default 'active'
    check (status in ('draft', 'active', 'deprecated')),
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (requirement_id, project_id, organization_id)
    references public.requirements (id, project_id, organization_id) on delete set null
);

create table public.workflows (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  name text not null,
  description text,
  status text not null default 'draft'
    check (status in ('draft', 'active', 'retired')),
  definition jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (project_id, name),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  constraint workflows_definition_object check (jsonb_typeof(definition) = 'object')
);

comment on column public.workflows.definition is
  'Workflow graph JSON. Must not contain API keys, tokens, or model secrets.';

create table public.architecture_components (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  key text not null,
  name text not null,
  kind text not null
    check (kind in ('service', 'database', 'queue', 'ui', 'external', 'other')),
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (project_id, key),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  constraint architecture_components_metadata_object check (jsonb_typeof(metadata) = 'object')
);

create table public.architecture_edges (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  from_component_id uuid not null,
  to_component_id uuid not null,
  kind text not null
    check (kind in ('calls', 'reads', 'writes', 'publishes', 'subscribes', 'depends')),
  label text,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (from_component_id, to_component_id, kind),
  check (from_component_id <> to_component_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (from_component_id, project_id, organization_id)
    references public.architecture_components (id, project_id, organization_id) on delete cascade,
  foreign key (to_component_id, project_id, organization_id)
    references public.architecture_components (id, project_id, organization_id) on delete cascade
);

create table public.analysis_runs (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  kind text not null check (kind in ('repository', 'document', 'architecture', 'health')),
  status text not null default 'queued'
    check (status in ('queued', 'running', 'succeeded', 'failed', 'cancelled')),
  trigger text not null check (trigger in ('manual', 'webhook', 'schedule')),
  stats jsonb not null default '{}'::jsonb,
  error text,
  started_at timestamptz,
  completed_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  constraint analysis_runs_stats_object check (jsonb_typeof(stats) = 'object')
);

comment on table public.analysis_runs is
  'Run records only. Model credentials stay in server env.';

create table public.findings (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  analysis_run_id uuid not null,
  severity text not null check (severity in ('info', 'low', 'medium', 'high', 'critical')),
  category text not null,
  title text not null,
  detail text,
  status text not null default 'open'
    check (status in ('open', 'acknowledged', 'resolved', 'dismissed')),
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (analysis_run_id, project_id, organization_id)
    references public.analysis_runs (id, project_id, organization_id) on delete cascade
);

create table public.requirement_evidence (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  requirement_id uuid not null,
  finding_id uuid,
  document_version_id uuid,
  source_kind text not null check (source_kind in ('document', 'finding', 'repository', 'decision')),
  note text,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (requirement_id, project_id, organization_id)
    references public.requirements (id, project_id, organization_id) on delete cascade,
  foreign key (finding_id, project_id, organization_id)
    references public.findings (id, project_id, organization_id) on delete set null (finding_id),
  foreign key (document_version_id, project_id, organization_id)
    references public.document_versions (id, project_id, organization_id) on delete set null (document_version_id)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  title text not null,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade
);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  conversation_id uuid not null,
  author_profile_id uuid references public.profiles (id) on delete set null,
  role text not null check (role in ('user', 'system', 'assistant')),
  content text not null,
  created_at timestamptz not null default timezone('utc', now()),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (conversation_id, project_id, organization_id)
    references public.conversations (id, project_id, organization_id) on delete cascade
);

comment on table public.messages is
  'Conversation history. Do not persist provider API keys or raw secret material.';

create table public.decisions (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  title text not null,
  rationale text,
  status text not null default 'proposed'
    check (status in ('proposed', 'accepted', 'rejected', 'superseded')),
  decided_by uuid references public.profiles (id) on delete set null,
  decided_at timestamptz,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade
);

create table public.change_proposals (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  title text not null,
  summary text,
  status text not null default 'draft'
    check (status in ('draft', 'open', 'accepted', 'rejected', 'applied')),
  proposed_by uuid references public.profiles (id) on delete set null,
  created_by uuid references public.profiles (id) on delete set null,
  updated_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade
);

create table public.project_snapshots (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  label text not null,
  schema_version integer not null default 1 check (schema_version > 0),
  payload jsonb not null,
  created_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  constraint project_snapshots_payload_object check (jsonb_typeof(payload) = 'object')
);

comment on table public.project_snapshots is
  'Point-in-time project structure. Payload must not include credentials or AI secrets.';

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

create index repositories_organization_id_idx on public.repositories (organization_id);
create index repositories_project_id_idx on public.repositories (project_id);

create index project_documents_organization_id_idx on public.project_documents (organization_id);
create index project_documents_project_id_idx on public.project_documents (project_id);

create index document_versions_document_id_idx on public.document_versions (document_id);
create index document_versions_project_id_idx on public.document_versions (project_id);

create index requirements_project_id_idx on public.requirements (project_id);
create index requirements_document_id_idx on public.requirements (document_id);
create index requirements_status_idx on public.requirements (project_id, status);

create index acceptance_criteria_requirement_id_idx on public.acceptance_criteria (requirement_id);
create index acceptance_criteria_project_id_idx on public.acceptance_criteria (project_id);

create index business_rules_project_id_idx on public.business_rules (project_id);
create index business_rules_requirement_id_idx on public.business_rules (requirement_id);

create index workflows_project_id_idx on public.workflows (project_id);

create index architecture_components_project_id_idx on public.architecture_components (project_id);
create index architecture_edges_project_id_idx on public.architecture_edges (project_id);
create index architecture_edges_from_idx on public.architecture_edges (from_component_id);
create index architecture_edges_to_idx on public.architecture_edges (to_component_id);

create index analysis_runs_project_status_idx on public.analysis_runs (project_id, status);
create index findings_project_status_idx on public.findings (project_id, status);
create index findings_analysis_run_id_idx on public.findings (analysis_run_id);

create index requirement_evidence_requirement_id_idx on public.requirement_evidence (requirement_id);
create index requirement_evidence_project_id_idx on public.requirement_evidence (project_id);

create index conversations_project_id_idx on public.conversations (project_id);
create index messages_conversation_id_idx on public.messages (conversation_id);
create index messages_project_id_idx on public.messages (project_id);

create index decisions_project_id_idx on public.decisions (project_id);
create index decisions_status_idx on public.decisions (project_id, status);

create index change_proposals_project_id_idx on public.change_proposals (project_id);
create index change_proposals_status_idx on public.change_proposals (project_id, status);

create index project_snapshots_project_id_idx on public.project_snapshots (project_id);
create index project_snapshots_created_at_idx on public.project_snapshots (project_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Updated-at / updated-by triggers
-- ---------------------------------------------------------------------------

create trigger repositories_set_updated_at
  before update on public.repositories
  for each row execute function public.set_updated_at();
create trigger repositories_set_updated_by
  before update on public.repositories
  for each row execute function public.set_updated_by();

create trigger project_documents_set_updated_at
  before update on public.project_documents
  for each row execute function public.set_updated_at();
create trigger project_documents_set_updated_by
  before update on public.project_documents
  for each row execute function public.set_updated_by();

create trigger requirements_set_updated_at
  before update on public.requirements
  for each row execute function public.set_updated_at();
create trigger requirements_set_updated_by
  before update on public.requirements
  for each row execute function public.set_updated_by();

create trigger acceptance_criteria_set_updated_at
  before update on public.acceptance_criteria
  for each row execute function public.set_updated_at();
create trigger acceptance_criteria_set_updated_by
  before update on public.acceptance_criteria
  for each row execute function public.set_updated_by();

create trigger business_rules_set_updated_at
  before update on public.business_rules
  for each row execute function public.set_updated_at();
create trigger business_rules_set_updated_by
  before update on public.business_rules
  for each row execute function public.set_updated_by();

create trigger workflows_set_updated_at
  before update on public.workflows
  for each row execute function public.set_updated_at();
create trigger workflows_set_updated_by
  before update on public.workflows
  for each row execute function public.set_updated_by();

create trigger architecture_components_set_updated_at
  before update on public.architecture_components
  for each row execute function public.set_updated_at();
create trigger architecture_components_set_updated_by
  before update on public.architecture_components
  for each row execute function public.set_updated_by();

create trigger architecture_edges_set_updated_at
  before update on public.architecture_edges
  for each row execute function public.set_updated_at();
create trigger architecture_edges_set_updated_by
  before update on public.architecture_edges
  for each row execute function public.set_updated_by();

create trigger analysis_runs_set_updated_at
  before update on public.analysis_runs
  for each row execute function public.set_updated_at();

create trigger findings_set_updated_at
  before update on public.findings
  for each row execute function public.set_updated_at();
create trigger findings_set_updated_by
  before update on public.findings
  for each row execute function public.set_updated_by();

create trigger conversations_set_updated_at
  before update on public.conversations
  for each row execute function public.set_updated_at();
create trigger conversations_set_updated_by
  before update on public.conversations
  for each row execute function public.set_updated_by();

create trigger decisions_set_updated_at
  before update on public.decisions
  for each row execute function public.set_updated_at();
create trigger decisions_set_updated_by
  before update on public.decisions
  for each row execute function public.set_updated_by();

create trigger change_proposals_set_updated_at
  before update on public.change_proposals
  for each row execute function public.set_updated_at();
create trigger change_proposals_set_updated_by
  before update on public.change_proposals
  for each row execute function public.set_updated_by();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.memberships enable row level security;
alter table public.repositories enable row level security;
alter table public.project_documents enable row level security;
alter table public.document_versions enable row level security;
alter table public.requirements enable row level security;
alter table public.acceptance_criteria enable row level security;
alter table public.business_rules enable row level security;
alter table public.workflows enable row level security;
alter table public.architecture_components enable row level security;
alter table public.architecture_edges enable row level security;
alter table public.analysis_runs enable row level security;
alter table public.findings enable row level security;
alter table public.requirement_evidence enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.decisions enable row level security;
alter table public.change_proposals enable row level security;
alter table public.project_snapshots enable row level security;

create policy profiles_select on public.profiles
  for select to authenticated
  using (
    id = auth.uid()
    or exists (
      select 1
      from public.memberships subject
      where subject.profile_id = public.profiles.id
        and subject.organization_id in (select public.org_ids_for_current_user())
    )
  );

create policy profiles_insert on public.profiles
  for insert to authenticated
  with check (id = auth.uid());

create policy profiles_update on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy memberships_select on public.memberships
  for select to authenticated
  using (organization_id in (select public.org_ids_for_current_user()));

create policy memberships_insert on public.memberships
  for insert to authenticated
  with check (public.can_admin_org(organization_id));

create policy memberships_update on public.memberships
  for update to authenticated
  using (public.can_admin_org(organization_id))
  with check (public.can_admin_org(organization_id));

create policy memberships_delete on public.memberships
  for delete to authenticated
  using (public.can_admin_org(organization_id));

create policy organizations_select on public.organizations
  for select to authenticated
  using (public.is_org_member(id));

create policy organizations_insert on public.organizations
  for insert to authenticated
  with check (created_by = auth.uid());

create policy organizations_update on public.organizations
  for update to authenticated
  using (public.can_admin_org(id))
  with check (public.can_admin_org(id));

create policy organizations_delete on public.organizations
  for delete to authenticated
  using (public.has_org_role(id, array['owner']));

create policy projects_select on public.projects
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy projects_insert on public.projects
  for insert to authenticated
  with check (public.can_admin_org(organization_id));

create policy projects_update on public.projects
  for update to authenticated
  using (public.can_admin_org(organization_id))
  with check (public.can_admin_org(organization_id));

create policy projects_delete on public.projects
  for delete to authenticated
  using (public.can_admin_org(organization_id));

create policy jobs_select on public.jobs
  for select to authenticated
  using (public.is_org_member(organization_id));

-- Authenticated users cannot mutate jobs. The worker uses the service role.

do $$
declare
  write_tables text[] := array[
    'repositories',
    'project_documents',
    'requirements',
    'acceptance_criteria',
    'business_rules',
    'workflows',
    'architecture_components',
    'architecture_edges',
    'analysis_runs',
    'findings',
    'requirement_evidence',
    'conversations',
    'messages',
    'decisions',
    'change_proposals'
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
    if t in ('messages', 'requirement_evidence') then
      execute format(
        'create policy %I_delete on public.%I for delete to authenticated using (public.can_admin_org(organization_id))',
        t, t
      );
      continue;
    end if;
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

create policy document_versions_select on public.document_versions
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy document_versions_insert on public.document_versions
  for insert to authenticated
  with check (public.can_write_org(organization_id));

create policy project_snapshots_select on public.project_snapshots
  for select to authenticated
  using (public.is_org_member(organization_id));

create policy project_snapshots_insert on public.project_snapshots
  for insert to authenticated
  with check (public.can_write_org(organization_id));

-- ---------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------

revoke all on all tables in schema public from anon, public;
revoke all on all sequences in schema public from anon, public;
revoke all on all functions in schema public from anon, public;

grant usage on schema public to authenticated, service_role;

grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
grant execute on all functions in schema public to authenticated, service_role;
