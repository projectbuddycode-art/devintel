-- GitHub connection metadata: repository identity, installation lifecycle, skip reasons.

alter table public.repositories
  add column if not exists owner text,
  add column if not exists name text,
  add column if not exists description text,
  add column if not exists language text,
  add column if not exists is_private boolean,
  add column if not exists last_sync_error text,
  add column if not exists last_sync_status text
    check (last_sync_status is null or last_sync_status in ('idle', 'queued', 'running', 'succeeded', 'failed'));

update public.repositories
set
  owner = split_part(full_name, '/', 1),
  name = nullif(split_part(full_name, '/', 2), '')
where owner is null or name is null;

alter table public.github_installations
  add column if not exists github_created_at timestamptz,
  add column if not exists disconnected_at timestamptz;

alter table public.repository_files
  add column if not exists skip_reason text;

comment on column public.repositories.last_sync_error is
  'Last indexing or webhook synchronization failure. Null after a successful sync.';

comment on column public.github_installations.disconnected_at is
  'Set when the organization disconnects the installation or GitHub deletes it. Does not reassign ownership.';
