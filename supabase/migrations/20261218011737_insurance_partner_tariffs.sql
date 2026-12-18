begin;

create table public.insurance_tariffs (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null default auth.uid() references malicarshop_private.professional_applications(owner_id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 2 and 100),
  vehicle_type text not null check (vehicle_type in ('voiture', 'utilitaire', 'moto')),
  vehicle_use text not null check (vehicle_use in ('prive', 'professionnel', 'personnes', 'marchandises')),
  formula text not null check (formula in ('responsabilite', 'tiers_etendu', 'tous_risques')),
  rating_min integer not null check (rating_min >= 1),
  rating_max integer not null check (rating_max >= rating_min and rating_max <= case when vehicle_type = 'moto' then 2000 else 100 end),
  duration_months integer not null check (duration_months in (1, 3, 6, 12)),
  total_fcfa integer not null check (total_fcfa between 1 and 1000000000),
  terms text check (char_length(terms) <= 400),
  valid_until date,
  active boolean not null default false,
  created_at timestamptz not null default now()
);

create unique index insurance_tariffs_offer_idx
  on public.insurance_tariffs (partner_id, lower(btrim(title)), vehicle_type, vehicle_use,
    formula, rating_min, rating_max, duration_months);
create index insurance_tariffs_partner_created_idx on public.insurance_tariffs (partner_id, created_at desc, id);
create index insurance_tariffs_comparison_idx
  on public.insurance_tariffs (vehicle_type, vehicle_use, formula, duration_months) where active;

alter table public.insurance_tariffs enable row level security;
revoke all on public.insurance_tariffs from public, anon, authenticated;
grant select on public.insurance_tariffs to authenticated;
grant insert (title, vehicle_type, vehicle_use, formula, rating_min, rating_max, duration_months, total_fcfa, terms, valid_until, active),
  update (title, vehicle_type, vehicle_use, formula, rating_min, rating_max, duration_months, total_fcfa, terms, valid_until, active)
  on public.insurance_tariffs to authenticated;

create function malicarshop_private.can_manage_insurance_tariffs()
returns boolean
language sql stable security invoker set search_path = ''
as $$
  select coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true'
    and exists (
      select 1 from malicarshop_private.professional_applications as partner
      where partner.owner_id = (select auth.uid()) and partner.specialty = 'assurance'
        and partner.status = 'approved'
    );
$$;

revoke all on function malicarshop_private.can_manage_insurance_tariffs() from public, anon, authenticated;
grant execute on function malicarshop_private.can_manage_insurance_tariffs() to authenticated;

create policy insurance_tariffs_read_own on public.insurance_tariffs
for select to authenticated using (partner_id = (select auth.uid()));

create policy insurance_tariffs_create_own on public.insurance_tariffs
for insert to authenticated with check (
  partner_id = (select auth.uid()) and (select malicarshop_private.can_manage_insurance_tariffs())
);

create policy insurance_tariffs_update_own on public.insurance_tariffs
for update to authenticated
using (partner_id = (select auth.uid()) and (select malicarshop_private.can_manage_insurance_tariffs()))
with check (partner_id = (select auth.uid()) and (select malicarshop_private.can_manage_insurance_tariffs()));

-- Le comparateur public restitue uniquement les tarifs applicables et les coordonnées déjà validées.
create function malicarshop_private.compare_insurance_tariffs(
  p_vehicle_type text, p_vehicle_use text, p_formula text, p_rating integer, p_duration integer
)
returns table (
  partner_number bigint, insurer text, city text, phone text, title text, total_fcfa integer, terms text, valid_until date
)
language sql stable security definer set search_path = ''
as $$
  select dense_rank() over (order by partner.owner_id), partner.business_name, partner.city, contact.business_phone,
         tariff.title, tariff.total_fcfa, tariff.terms, tariff.valid_until
  from public.insurance_tariffs as tariff
  join malicarshop_private.professional_applications as partner on partner.owner_id = tariff.partner_id
  left join malicarshop_private.approved_map_contacts as contact on contact.owner_id = partner.owner_id
  where partner.status = 'approved' and partner.specialty = 'assurance' and partner.consented_at is not null
    and tariff.active and (tariff.valid_until is null or tariff.valid_until >= current_date)
    and tariff.vehicle_type = p_vehicle_type and tariff.vehicle_use = p_vehicle_use and tariff.formula = p_formula
    and p_rating between tariff.rating_min and tariff.rating_max and tariff.duration_months = p_duration
  order by tariff.total_fcfa, partner.business_name, tariff.id;
$$;

create function public.compare_insurance_tariffs(
  p_vehicle_type text, p_vehicle_use text, p_formula text, p_rating integer, p_duration integer
)
returns table (
  partner_number bigint, insurer text, city text, phone text, title text, total_fcfa integer, terms text, valid_until date
)
language sql stable security invoker set search_path = ''
as $$
  select * from malicarshop_private.compare_insurance_tariffs($1, $2, $3, $4, $5);
$$;

revoke all on function malicarshop_private.compare_insurance_tariffs(text, text, text, integer, integer) from public, anon, authenticated;
revoke all on function public.compare_insurance_tariffs(text, text, text, integer, integer) from public, anon, authenticated;
grant execute on function malicarshop_private.compare_insurance_tariffs(text, text, text, integer, integer) to anon, authenticated;
grant execute on function public.compare_insurance_tariffs(text, text, text, integer, integer) to anon, authenticated;

commit;
