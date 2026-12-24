-- DRAFT / deploy only after staging verification and approval. No direct SELECT
-- on project_ops is added. Revision is an opaque equality token, not a clock.
create sequence if not exists public.project_ops_revision_seq as bigint;
revoke all on sequence public.project_ops_revision_seq from public, anon, authenticated;
alter table public.project_ops add column if not exists revision bigint not null default nextval('public.project_ops_revision_seq');
create or replace function public.stamp_project_ops_revision() returns trigger
language plpgsql security definer set search_path=public,pg_temp as $$
begin
  if tg_op='INSERT' then return new; end if;
  if new.sales is distinct from old.sales or new.stock is distinct from old.stock then
    new.revision:=nextval('public.project_ops_revision_seq');
  else
    new.revision:=old.revision;
  end if;
  return new;
end $$;
revoke all on function public.stamp_project_ops_revision() from public,anon,authenticated;
drop trigger if exists stamp_project_ops_revision on public.project_ops;
create trigger stamp_project_ops_revision before update of sales,stock,revision on public.project_ops
for each row execute function public.stamp_project_ops_revision();

create or replace function public.get_ops_if_changed(pid uuid, known_revision text default null) returns jsonb
language plpgsql stable security definer set search_path=public,pg_temp as $$
declare current_revision text; result jsonb;
begin
  if public.project_role(pid) is null then raise exception 'forbidden'; end if;
  -- One statement/snapshot; avoid materializing sales/stock on unchanged reads.
  select revision::text,case when revision::text is distinct from known_revision then
    jsonb_build_object('sales',sales,'stock',stock,'updated_at',updated_at) else null end
  into current_revision,result from public.project_ops where project_id=pid;
  if not found then current_revision:='0'; end if;
  return jsonb_build_object('revision',current_revision,'changed',current_revision is distinct from known_revision,'ops',result);
end $$;
revoke all on function public.get_ops_if_changed(uuid,text) from public,anon;
grant execute on function public.get_ops_if_changed(uuid,text) to authenticated;
