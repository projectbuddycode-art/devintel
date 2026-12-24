-- Project-aware copilot: conversation metadata, usage accounting, proposal impact, jobs.

do $$
declare
  cname text;
begin
  select conname into cname
  from pg_constraint
  where conrelid = 'public.jobs'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) ilike '%alignment.run%';
  if cname is not null then
    execute format('alter table public.jobs drop constraint %I', cname);
  end if;
end
$$;

alter table public.jobs
  add constraint jobs_kind_check
  check (kind in ('health.ping', 'prd.process', 'repo.sync', 'alignment.run', 'copilot.turn'));

alter table public.conversations
  add column if not exists provider text not null default 'unconfigured'
    check (provider in ('openai', 'anthropic', 'gemini', 'gateway', 'deterministic', 'unconfigured')),
  add column if not exists model text,
  add column if not exists source text not null default 'project'
    check (source in ('project', 'fixture'));

alter table public.messages
  add column if not exists payload jsonb not null default '{}'::jsonb,
  add column if not exists provider text
    check (provider is null or provider in ('openai', 'anthropic', 'gemini', 'gateway', 'deterministic')),
  add column if not exists model text;

alter table public.messages
  drop constraint if exists messages_payload_object;
alter table public.messages
  add constraint messages_payload_object check (jsonb_typeof(payload) = 'object');

alter table public.change_proposals
  add column if not exists conversation_id uuid,
  add column if not exists message_id uuid,
  add column if not exists impact jsonb not null default '{}'::jsonb,
  add column if not exists blueprint_changes jsonb not null default '[]'::jsonb,
  add column if not exists applied_snapshot_id uuid;

alter table public.change_proposals
  drop constraint if exists change_proposals_impact_object;
alter table public.change_proposals
  add constraint change_proposals_impact_object check (jsonb_typeof(impact) = 'object');

alter table public.change_proposals
  drop constraint if exists change_proposals_blueprint_changes_array;
alter table public.change_proposals
  add constraint change_proposals_blueprint_changes_array check (jsonb_typeof(blueprint_changes) = 'array');

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'change_proposals_conversation_fk'
  ) then
    alter table public.change_proposals
      add constraint change_proposals_conversation_fk
      foreign key (conversation_id, project_id, organization_id)
        references public.conversations (id, project_id, organization_id) on delete set null (conversation_id);
  end if;
end
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'change_proposals_snapshot_fk'
  ) then
    alter table public.change_proposals
      add constraint change_proposals_snapshot_fk
      foreign key (applied_snapshot_id, project_id, organization_id)
        references public.project_snapshots (id, project_id, organization_id) on delete set null (applied_snapshot_id);
  end if;
end
$$;

create table public.ai_usage_events (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null,
  project_id uuid not null,
  conversation_id uuid,
  provider text not null
    check (provider in ('openai', 'anthropic', 'gemini', 'gateway', 'deterministic')),
  model text,
  input_tokens integer,
  output_tokens integer,
  latency_ms integer not null default 0,
  attempts integer not null default 1,
  status text not null check (status in ('succeeded', 'failed', 'timeout')),
  error text,
  created_at timestamptz not null default timezone('utc', now()),
  unique (id, project_id, organization_id),
  foreign key (project_id, organization_id)
    references public.projects (id, organization_id) on delete cascade,
  foreign key (conversation_id, project_id, organization_id)
    references public.conversations (id, project_id, organization_id) on delete set null (conversation_id)
);

comment on table public.ai_usage_events is
  'Provider usage accounting. API keys are never stored. Providers are not switched on failure.';

create index ai_usage_events_project_id_idx on public.ai_usage_events (project_id);
create index ai_usage_events_conversation_id_idx on public.ai_usage_events (conversation_id);

alter table public.ai_usage_events enable row level security;

do $$
declare
  write_tables text[] := array['ai_usage_events'];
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
