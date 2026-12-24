-- Metadata-only invalidation; never add public.projects to Realtime.
create table public.project_sync_signal (
  -- No cascading DELETE events: Postgres Changes cannot apply RLS to DELETE.
  -- A removed project leaves only an inaccessible UUID/version marker.
  project_id uuid primary key,
  project_version bigint not null
);
alter table public.project_sync_signal enable row level security;
revoke all on public.project_sync_signal from public, anon, authenticated;
grant select on public.project_sync_signal to authenticated;
create policy project_sync_signal_members on public.project_sync_signal for select to authenticated
using (public.has_project_role(project_id,array['owner','admin','encargado','cajero','lectura']));
create function public.update_project_sync_signal() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if TG_OP='UPDATE' and NEW.version is not distinct from OLD.version then return NEW; end if;
  insert into public.project_sync_signal(project_id,project_version) values (NEW.id,NEW.version)
  on conflict(project_id) do update set project_version=excluded.project_version
    where public.project_sync_signal.project_version is distinct from excluded.project_version;
  return NEW;
end $$;
revoke all on function public.update_project_sync_signal() from public,anon,authenticated;
create trigger projects_sync_signal_change after insert or update of version on public.projects
for each row execute function public.update_project_sync_signal();
insert into public.project_sync_signal select id,version from public.projects on conflict do nothing;
do $$ begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') then
   alter publication supabase_realtime add table public.project_sync_signal;
 end if;
end $$;
