-- Public control is tiny, no business/customer information. New stores default OFF.
create table if not exists public.store_whatsapp_order_state (
 store_id uuid primary key references public.stores(id) on delete cascade,
 enabled boolean not null default false,
 revision bigint not null default 0,
 updated_at timestamptz not null default now()
);
alter table public.store_whatsapp_order_state enable row level security;
revoke all on public.store_whatsapp_order_state from public,anon,authenticated;
grant select on public.store_whatsapp_order_state to anon,authenticated;
drop policy if exists public_whatsapp_state_read on public.store_whatsapp_order_state;
create policy public_whatsapp_state_read on public.store_whatsapp_order_state for select to anon,authenticated using (true);

create or replace function public.get_store_whatsapp_order_state(p_store_id uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 select jsonb_build_object('enabled',coalesce(s.enabled,false),'revision',coalesce(s.revision,0))
 from public.menus m left join public.store_whatsapp_order_state s on s.store_id=m.store_id
 where m.store_id=p_store_id
$$;
revoke all on function public.get_store_whatsapp_order_state(uuid) from public;
grant execute on function public.get_store_whatsapp_order_state(uuid) to anon,authenticated;

-- Full catalog publication cannot change this operational control, even from an old app.
create or replace function public.protect_whatsapp_order_state() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare flag boolean;
begin
 select enabled into flag from public.store_whatsapp_order_state where store_id=new.store_id;
 new.json:=jsonb_set(new.json,'{config}',coalesce(new.json->'config','{}'::jsonb)||jsonb_build_object('whatsappOrdersEnabled',coalesce(flag,false)));
 return new;
end $$;
revoke all on function public.protect_whatsapp_order_state() from public,anon,authenticated;
drop trigger if exists sahten_whatsapp_order_state on public.menus;
create trigger sahten_whatsapp_order_state before insert or update on public.menus
for each row execute function public.protect_whatsapp_order_state();

create or replace function public.set_store_whatsapp_order_state(p_store_id uuid,p_enabled boolean,p_expected_revision bigint) returns jsonb
language plpgsql security definer set search_path=pg_catalog,public as $$
declare m jsonb; old_enabled boolean; old_revision bigint; new_revision bigint;
begin
 if auth.uid() is null or not exists(select 1 from public.stores s where s.id=p_store_id and (s.owner=auth.uid() or public.has_project_role(s.project_id,array['owner','admin']))) then raise exception 'forbidden' using errcode='42501';end if;
 if p_enabled is null or p_expected_revision is null then raise exception 'invalid_whatsapp_state';end if;
 select json into m from public.menus where store_id=p_store_id for update;
 if not found then raise exception 'menu_not_published';end if;
 select enabled,revision into old_enabled,old_revision from public.store_whatsapp_order_state where store_id=p_store_id;
 old_enabled:=coalesce(old_enabled,false);old_revision:=coalesce(old_revision,0);
 if old_revision<>p_expected_revision then raise exception 'whatsapp_state_conflict' using errcode='40001';end if;
 if old_enabled=p_enabled then return jsonb_build_object('enabled',old_enabled,'revision',old_revision);end if;
 insert into public.store_whatsapp_order_state(store_id,enabled,revision) values(p_store_id,p_enabled,old_revision+1)
 on conflict(store_id) do update set enabled=excluded.enabled,revision=excluded.revision,updated_at=clock_timestamp()
 returning revision into new_revision;
 update public.menus set json=jsonb_set(m,'{config}',coalesce(m->'config','{}'::jsonb)||jsonb_build_object('whatsappOrdersEnabled',p_enabled)),updated_at=now() where store_id=p_store_id;
 return jsonb_build_object('enabled',p_enabled,'revision',new_revision);
end $$;
revoke all on function public.set_store_whatsapp_order_state(uuid,boolean,bigint) from public,anon;
grant execute on function public.set_store_whatsapp_order_state(uuid,boolean,bigint) to authenticated;

-- Publication exists on Supabase; skipped on local test databases that don't have Realtime.
do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='store_whatsapp_order_state') then
   alter publication supabase_realtime add table public.store_whatsapp_order_state;
 end if;
end $$;
