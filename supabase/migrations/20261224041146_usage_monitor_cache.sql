-- Private to the service-role gateway, never exposed through client RLS.
create table public.sahten_usage_monitor_cache (
  project_id uuid primary key references public.projects(id) on delete cascade,
  last_attempt_at timestamptz not null default now(),
  collected_at timestamptz,
  snapshot jsonb
);
alter table public.sahten_usage_monitor_cache enable row level security;
revoke all on table public.sahten_usage_monitor_cache from public, anon, authenticated;
grant select, insert, update, delete on table public.sahten_usage_monitor_cache to service_role;

-- A successful claim is durable even if the function instance terminates.
create function public.sahten_claim_usage_monitor(pid uuid) returns boolean
language sql security invoker set search_path = '' as $$
  with claim as (
    insert into public.sahten_usage_monitor_cache as cache(project_id)
    values (pid)
    on conflict (project_id) do update set last_attempt_at = now()
    where cache.last_attempt_at <= now() - interval '24 hours'
    returning 1
  )
  select exists (select 1 from claim);
$$;
revoke all on function public.sahten_claim_usage_monitor(uuid) from public, anon, authenticated;
grant execute on function public.sahten_claim_usage_monitor(uuid) to service_role;
