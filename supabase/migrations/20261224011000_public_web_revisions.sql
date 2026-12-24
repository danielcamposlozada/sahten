-- Proposal: public invalidation counters, never business payloads.
-- Apply only after staging tests & approval. No existing menu rows are changed.
create table if not exists public.store_web_revisions (
 store_id uuid primary key references public.stores(id) on delete cascade,
 revision bigint not null default 0,
 catalog_revision bigint not null default 0,
 availability_revision bigint not null default 0,
 service_revision bigint not null default 0,
 promotions_revision bigint not null default 0,
 checkout_revision bigint not null default 0,
 updated_at timestamptz not null default now()
);
alter table public.store_web_revisions enable row level security;
revoke all on public.store_web_revisions from public,anon,authenticated;
grant select on public.store_web_revisions to anon,authenticated;
drop policy if exists public_web_revisions_read on public.store_web_revisions;
create policy public_web_revisions_read on public.store_web_revisions for select to anon,authenticated using (true);

create or replace function public.get_store_web_revisions(p_store_id uuid) returns jsonb
language sql stable security definer set search_path=pg_catalog,public as $$
 select jsonb_build_object('revision',coalesce(r.revision,0),
 'catalog_revision',coalesce(r.catalog_revision,0),'availability_revision',coalesce(r.availability_revision,0),
 'service_revision',coalesce(r.service_revision,0),'promotions_revision',coalesce(r.promotions_revision,0),
 'checkout_revision',coalesce(r.checkout_revision,0))
 from public.menus m left join public.store_web_revisions r on r.store_id=m.store_id
 where m.store_id=p_store_id
$$;
revoke all on function public.get_store_web_revisions(uuid) from public;
grant execute on function public.get_store_web_revisions(uuid) to anon,authenticated;

-- All paths that mutate menus.json (including MP enable/disable without updated_at)
-- share this trigger; no need to depend on individual RPCs stamping updated_at.
create or replace function public.signal_web_menu_revision() returns trigger
language plpgsql security definer set search_path=pg_catalog,public as $$
declare prev jsonb; curr jsonb; old_products jsonb; new_products jsonb;
 old_catalog jsonb; new_catalog jsonb; old_availability jsonb; new_availability jsonb;
 c bigint; a bigint; s bigint; p bigint; k bigint;
begin
 prev:=case when TG_OP='INSERT' then '{}'::jsonb else coalesce(old.json,'{}'::jsonb) end;
 curr:=coalesce(new.json,'{}'::jsonb);
 if TG_OP='UPDATE' and (prev-'generatedAt') is not distinct from (curr-'generatedAt') then return new;end if;
 old_products:=case when jsonb_typeof(prev->'products')='array' then prev->'products' else '[]'::jsonb end;
 new_products:=case when jsonb_typeof(curr->'products')='array' then curr->'products' else '[]'::jsonb end;
 select coalesce(jsonb_agg(value-'salesAvailability' order by ord),'[]'::jsonb) into old_catalog from jsonb_array_elements(old_products) with ordinality x(value,ord);
 select coalesce(jsonb_agg(value-'salesAvailability' order by ord),'[]'::jsonb) into new_catalog from jsonb_array_elements(new_products) with ordinality x(value,ord);
 select coalesce(jsonb_agg(jsonb_build_array(value->'id',value->'salesAvailability') order by value->>'id'),'[]'::jsonb) into old_availability from jsonb_array_elements(old_products) x(value);
 select coalesce(jsonb_agg(jsonb_build_array(value->'id',value->'salesAvailability') order by value->>'id'),'[]'::jsonb) into new_availability from jsonb_array_elements(new_products) x(value);
 c:=case when TG_OP='INSERT' or old_catalog is distinct from new_catalog or
   jsonb_build_array(prev->'site',prev->'theme',prev->'version',coalesce(prev->'config','{}'::jsonb)-'whatsappOrdersEnabled',coalesce(prev->'store','{}'::jsonb)-'openingHours')
   is distinct from jsonb_build_array(curr->'site',curr->'theme',curr->'version',coalesce(curr->'config','{}'::jsonb)-'whatsappOrdersEnabled',coalesce(curr->'store','{}'::jsonb)-'openingHours') then 1 else 0 end;
 a:=case when TG_OP='INSERT' or old_availability is distinct from new_availability then 1 else 0 end;
 s:=case when TG_OP='INSERT' or jsonb_build_array(prev->'delivery',prev#>'{store,openingHours}') is distinct from jsonb_build_array(curr->'delivery',curr#>'{store,openingHours}') then 1 else 0 end;
 p:=case when TG_OP='INSERT' or jsonb_build_array(prev->'promotions',prev->'cartRecommendations') is distinct from jsonb_build_array(curr->'promotions',curr->'cartRecommendations') then 1 else 0 end;
 k:=case when TG_OP='INSERT' or jsonb_build_array(prev->'payments',prev#>'{config,whatsappOrdersEnabled}') is distinct from jsonb_build_array(curr->'payments',curr#>'{config,whatsappOrdersEnabled}') then 1 else 0 end;
 insert into public.store_web_revisions(store_id,revision,catalog_revision,availability_revision,service_revision,promotions_revision,checkout_revision)
 values(new.store_id,1,c,a,s,p,k)
 on conflict(store_id) do update set revision=store_web_revisions.revision+1,
 catalog_revision=store_web_revisions.catalog_revision+excluded.catalog_revision,
 availability_revision=store_web_revisions.availability_revision+excluded.availability_revision,
 service_revision=store_web_revisions.service_revision+excluded.service_revision,
 promotions_revision=store_web_revisions.promotions_revision+excluded.promotions_revision,
 checkout_revision=store_web_revisions.checkout_revision+excluded.checkout_revision,
 updated_at=clock_timestamp();
 return new;
end $$;
revoke all on function public.signal_web_menu_revision() from public,anon,authenticated;
drop trigger if exists sahten_web_menu_revision on public.menus;
create trigger sahten_web_menu_revision after insert or update of json on public.menus
for each row execute function public.signal_web_menu_revision();

do $$begin
 if exists(select 1 from pg_publication where pubname='supabase_realtime') and not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and schemaname='public' and tablename='store_web_revisions') then
   alter publication supabase_realtime add table public.store_web_revisions;
 end if;
end $$;
