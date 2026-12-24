-- DRAFT. Supports stable keyset pagination by the existing per-store order
-- creation timestamp and UUID. No policy/permission/data changes.
create index if not exists orders_store_created_id
on public.orders (store_id, created_at desc, id desc);
