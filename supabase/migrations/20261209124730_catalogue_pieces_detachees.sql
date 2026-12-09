-- Complète le schéma Malicarshop en production (listings et profils professionnels privés).
-- Seule l'équipe de modération renseigne les métadonnées et valide les compatibilités.
begin;

create table malicarshop_private.part_listing_details (
  listing_id uuid primary key references public.listings(id) on delete cascade,
  market text not null check (market in ('local', 'international')),
  vehicle_type text not null check (vehicle_type in ('voiture', 'moto', 'utilitaire')),
  part_category text not null check (part_category in (
    'moteur', 'transmission', 'freinage', 'suspension', 'electricite', 'carrosserie',
    'eclairage', 'pneus', 'climatisation', 'echappement', 'accessoires', 'entretien'
  )),
  oem_reference text check (char_length(oem_reference) <= 100),
  item_condition text not null check (item_condition in ('neuf', 'occasion', 'reconditionne')),
  availability text check (availability in ('en_stock', 'sur_commande', 'indisponible')),
  check (vehicle_type <> 'moto' or part_category <> 'climatisation')
);

create table malicarshop_private.part_listing_fitments (
  listing_id uuid not null references malicarshop_private.part_listing_details(listing_id) on delete cascade,
  brand text not null check (char_length(btrim(brand)) between 1 and 80),
  model text not null check (char_length(btrim(model)) between 1 and 80),
  model_year integer not null check (model_year between 1886 and 2200),
  engine text not null check (char_length(btrim(engine)) between 1 and 100),
  verified_at timestamptz not null,
  verification_source text not null check (char_length(btrim(verification_source)) between 1 and 500),
  primary key (listing_id, brand, model, model_year, engine)
);

create index part_listing_market_type_category_idx
  on malicarshop_private.part_listing_details (market, vehicle_type, part_category);

alter table malicarshop_private.part_listing_details enable row level security;
alter table malicarshop_private.part_listing_fitments enable row level security;

revoke all on malicarshop_private.part_listing_details, malicarshop_private.part_listing_fitments
  from public, anon, authenticated;
grant usage on schema malicarshop_private to anon, authenticated;
-- L'identifiant sert à la jointure dans le schéma privé. Il n'est pas renvoyé par le catalogue.
grant select (owner_id) on malicarshop_private.professional_applications to anon;
grant select on malicarshop_private.part_listing_details to anon, authenticated;
grant select (listing_id, brand, model, model_year, engine)
  on malicarshop_private.part_listing_fitments to anon, authenticated;

create policy part_details_read_catalog
  on malicarshop_private.part_listing_details for select to anon, authenticated
  using (
    exists (
      select 1
      from public.listings as listing
      join malicarshop_private.professional_applications as seller on seller.owner_id = listing.seller_id
      where listing.id = part_listing_details.listing_id
        and listing.category = 'piece_detachee'
        and listing.status = 'published'
        and seller.status = 'approved'
        and upper(btrim(listing.currency)) in ('FCFA', 'XOF')
    )
  );

create policy part_fitments_read_catalog
  on malicarshop_private.part_listing_fitments for select to anon, authenticated
  using (
    exists (
      select 1 from malicarshop_private.part_listing_details as part
      where part.listing_id = part_listing_fitments.listing_id
    )
  );

-- Une fiche publiée ne peut pas changer de désignation pendant que ses compatibilités sont validées.
-- Les politiques existantes restent applicables à toutes les autres catégories.
create policy "Modération des annonces de pièces"
  on public.listings as restrictive for update to authenticated
  using (category is distinct from 'piece_detachee' or status = 'pending')
  with check (category is distinct from 'piece_detachee' or status = 'pending');

create view malicarshop_private.part_catalog
with (security_invoker = true) as
select listing.id as listing_id,
       listing.title,
       listing.price,
       listing.image_urls[1] as image_url,
       listing.phone,
       coalesce(nullif(btrim(listing.city), ''), seller.city) as city,
       seller.business_name as seller_name,
       listing.created_at,
       part.market,
       part.vehicle_type,
       part.part_category,
       nullif(btrim(part.oem_reference), '') as oem_reference,
       part.item_condition,
       part.availability
from malicarshop_private.part_listing_details as part
join public.listings as listing on listing.id = part.listing_id
join malicarshop_private.professional_applications as seller on seller.owner_id = listing.seller_id
where listing.category = 'piece_detachee'
  and listing.status = 'published'
  and seller.status = 'approved'
  and upper(btrim(listing.currency)) in ('FCFA', 'XOF');

revoke all on malicarshop_private.part_catalog from public, anon, authenticated;
grant select on malicarshop_private.part_catalog to anon, authenticated;

create function public.get_part_vehicle_filters(
  p_market text,
  p_vehicle_type text default null,
  p_brand text default null,
  p_model text default null,
  p_year integer default null
)
returns jsonb
language sql stable security invoker
set search_path = ''
as $$
  with variants as (
    select distinct fit.brand, fit.model, fit.model_year, fit.engine
    from malicarshop_private.part_catalog as part
    join malicarshop_private.part_listing_fitments as fit using (listing_id)
    where part.market = p_market
      and (p_vehicle_type is null or part.vehicle_type = p_vehicle_type)
  )
  select jsonb_build_object(
    'brands', coalesce(to_jsonb(array_agg(distinct brand order by brand)), '[]'::jsonb),
    'models', coalesce(to_jsonb(array_agg(distinct model order by model)
      filter (where brand = p_brand)), '[]'::jsonb),
    'years', coalesce(to_jsonb(array_agg(distinct model_year order by model_year desc)
      filter (where brand = p_brand and model = p_model)), '[]'::jsonb),
    'engines', coalesce(to_jsonb(array_agg(distinct engine order by engine)
      filter (where brand = p_brand and model = p_model
        and (p_year is null or model_year = p_year))), '[]'::jsonb)
  )
  from variants;
$$;

create function public.search_part_listings(
  p_market text,
  p_vehicle_type text default null,
  p_brand text default null,
  p_model text default null,
  p_year integer default null,
  p_engine text default null,
  p_category text default null,
  p_condition text default null,
  p_query text default null,
  p_price_min numeric default null,
  p_price_max numeric default null,
  p_offset integer default 0
)
returns table (
  listing_id uuid, title text, price numeric, image_url text, oem_reference text,
  condition text, availability text, seller_name text, city text, phone text, compatibility jsonb
)
language sql stable security invoker
set search_path = ''
as $$
  with query as (
    select nullif(lower(btrim(left(p_query, 100))), '') as text
  ), page as (
    select part.*
    from malicarshop_private.part_catalog as part
    cross join query
    where part.market = p_market
      and (p_vehicle_type is null or part.vehicle_type = p_vehicle_type)
      and (p_category is null or part.part_category = p_category)
      and (p_condition is null or part.item_condition = p_condition)
      and (p_price_min is null or part.price >= p_price_min)
      and (p_price_max is null or part.price <= p_price_max)
      and (
        query.text is null
        or (
          regexp_replace(query.text, '[^[:alnum:]]', '', 'g') <> ''
          and regexp_replace(query.text, '[^[:alnum:]]', '', 'g')
            = regexp_replace(lower(part.oem_reference), '[^[:alnum:]]', '', 'g')
        )
        or not exists (
          select 1 from regexp_split_to_table(query.text, '[[:space:]]+') as token(word)
          where strpos(lower(part.title), token.word) = 0
            and strpos(coalesce(lower(part.oem_reference), ''), token.word) = 0
        )
      )
      and (
        coalesce(p_brand, p_model, p_year::text, p_engine) is null
        or exists (
          select 1 from malicarshop_private.part_listing_fitments as fit
          where fit.listing_id = part.listing_id
            and (p_brand is null or fit.brand = p_brand)
            and (p_model is null or fit.model = p_model)
            and (p_year is null or fit.model_year = p_year)
            and (p_engine is null or fit.engine = p_engine)
        )
      )
    order by part.created_at desc nulls last, part.listing_id desc
    limit 25 offset greatest(p_offset, 0)
  )
  select page.listing_id, page.title, page.price, page.image_url, page.oem_reference,
         page.item_condition, page.availability, page.seller_name, page.city, page.phone,
         coalesce((
           select jsonb_agg(
             jsonb_build_object('brand', fit.brand, 'model', fit.model, 'year', fit.model_year, 'engine', fit.engine)
             order by fit.brand, fit.model, fit.model_year, fit.engine
           )
           from malicarshop_private.part_listing_fitments as fit
           where fit.listing_id = page.listing_id
         ), '[]'::jsonb)
  from page
  order by page.created_at desc nulls last, page.listing_id desc;
$$;

revoke all on function public.get_part_vehicle_filters(text, text, text, text, integer)
  from public, anon, authenticated;
grant execute on function public.get_part_vehicle_filters(text, text, text, text, integer)
  to anon, authenticated;

revoke all on function public.search_part_listings(text, text, text, text, integer, text, text, text, text, numeric, numeric, integer)
  from public, anon, authenticated;
grant execute on function public.search_part_listings(text, text, text, text, integer, text, text, text, text, numeric, numeric, integer)
  to anon, authenticated;

notify pgrst, 'reload schema';
commit;
