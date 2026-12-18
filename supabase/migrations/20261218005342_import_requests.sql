begin;

create table public.part_import_requests (
  id uuid primary key,
  requester_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  part text not null check (char_length(btrim(part)) between 2 and 160),
  vehicle text check (char_length(vehicle) <= 160),
  city text not null check (char_length(btrim(city)) between 2 and 80),
  quantity integer not null check (quantity between 1 and 1000),
  supplier text,
  supplier_reference text,
  notes text check (char_length(notes) <= 600),
  status text not null default 'pending',
  quote_total_fcfa integer check (quote_total_fcfa between 1 and 1000000000),
  quote_days integer check (quote_days between 1 and 365),
  reply text check (char_length(btrim(reply)) between 1 and 600),
  created_at timestamptz not null default now(),
  check (
    supplier is null and supplier_reference is null
    or supplier is not null and supplier_reference is not null and (
      supplier = 'Amazon' and supplier_reference ~ '^[A-Z0-9]{10}$'
      or supplier = 'Alibaba' and supplier_reference ~ '^[0-9]{10,20}$'
    )
  ),
  check (
    status = 'pending' and quote_total_fcfa is null and quote_days is null and reply is null
    or status = 'quoted' and quote_total_fcfa is not null and quote_days is not null
    or status = 'unavailable' and quote_total_fcfa is null and quote_days is null and reply is not null
  )
);

create index part_import_requests_owner_created_idx
  on public.part_import_requests (requester_id, created_at desc, id);
create index part_import_requests_status_created_idx
  on public.part_import_requests (status, created_at desc, id);
create index part_import_requests_created_idx
  on public.part_import_requests (created_at desc, id);

alter table public.part_import_requests enable row level security;
revoke all on table public.part_import_requests from public, anon, authenticated;
grant select on public.part_import_requests to authenticated;
grant insert (id, part, vehicle, city, quantity, supplier, supplier_reference, notes)
  on public.part_import_requests to authenticated;
grant update (status, quote_total_fcfa, quote_days, reply)
  on public.part_import_requests to authenticated;

create policy part_import_read on public.part_import_requests
for select to authenticated
using (
  (select auth.uid()) = requester_id
  or (select public.claim_malicarshop_admin())
);

create policy part_import_submit on public.part_import_requests
for insert to authenticated
with check (
  (select auth.uid()) = requester_id
  and not coalesce((select auth.jwt()->>'is_anonymous')::boolean, false)
);

create policy part_import_reply on public.part_import_requests
for update to authenticated
using (status = 'pending' and (select public.claim_malicarshop_admin()))
with check (status in ('quoted', 'unavailable') and (select public.claim_malicarshop_admin()));

commit;
