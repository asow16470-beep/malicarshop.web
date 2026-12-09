begin;

-- Ces champs sont renseignés séparément des données privées du compte.
alter table malicarshop_private.professional_applications
  add column business_phone text check (business_phone ~ '^\+[1-9][0-9]{7,14}$'),
  add column address_hint text check (char_length(address_hint) <= 160),
  add column opening_hours text check (char_length(opening_hours) <= 120),
  add column public_description text check (char_length(public_description) <= 420);

grant select (business_phone, address_hint, opening_hours, public_description)
  on malicarshop_private.professional_applications to authenticated;

-- La copie publique ne contient que les coordonnées ayant été validées.
create table malicarshop_private.approved_map_contacts (
  owner_id uuid primary key references malicarshop_private.professional_applications(owner_id) on delete cascade,
  business_phone text not null,
  address_hint text,
  opening_hours text,
  public_description text
);

alter table malicarshop_private.approved_map_contacts enable row level security;
revoke all on malicarshop_private.approved_map_contacts from public, anon, authenticated;
grant select (owner_id, business_phone, address_hint, opening_hours, public_description)
  on malicarshop_private.approved_map_contacts to anon, authenticated;

create policy "Coordonnées des établissements validés"
  on malicarshop_private.approved_map_contacts for select to anon, authenticated
  using (
    exists (
      select 1 from malicarshop_private.professional_applications as application
      where application.owner_id = approved_map_contacts.owner_id and application.status = 'approved'
    )
  );

create function malicarshop_private.sync_approved_map_contacts()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.status = 'approved' and new.consented_at is not null and new.business_phone is not null then
    insert into malicarshop_private.approved_map_contacts (
      owner_id, business_phone, address_hint, opening_hours, public_description
    ) values (new.owner_id, new.business_phone, new.address_hint, new.opening_hours, new.public_description)
    on conflict (owner_id) do update set
      business_phone = excluded.business_phone,
      address_hint = excluded.address_hint,
      opening_hours = excluded.opening_hours,
      public_description = excluded.public_description;
  else
    delete from malicarshop_private.approved_map_contacts where owner_id = new.owner_id;
  end if;
  return new;
end;
$$;

revoke all on function malicarshop_private.sync_approved_map_contacts() from public, anon, authenticated;

create trigger professional_map_contacts_on_review
  after insert or update of status, consented_at, business_phone, address_hint, opening_hours, public_description
  on malicarshop_private.professional_applications
  for each row execute function malicarshop_private.sync_approved_map_contacts();

create function public.get_my_professional_profile()
returns table (
  business_name text, specialty text, city text, latitude double precision, longitude double precision,
  status text, business_phone text, address_hint text, opening_hours text, public_description text
)
language sql stable security invoker set search_path = ''
as $$
  select application.business_name, application.specialty, application.city, application.latitude, application.longitude,
         application.status, application.business_phone, application.address_hint,
         application.opening_hours, application.public_description
  from malicarshop_private.professional_applications as application
  where application.owner_id = (select auth.uid())
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true';
$$;

create function public.get_professional_map_profiles()
returns table (
  business_name text, specialty text, city text, latitude double precision, longitude double precision,
  business_phone text, address_hint text, opening_hours text, public_description text
)
language sql stable security invoker set search_path = ''
as $$
  select application.business_name, application.specialty, application.city, application.latitude, application.longitude,
         contact.business_phone, contact.address_hint, contact.opening_hours, contact.public_description
  from malicarshop_private.professional_applications as application
  left join malicarshop_private.approved_map_contacts as contact on contact.owner_id = application.owner_id
  where application.status = 'approved'
  order by lower(application.business_name), application.specialty, application.city;
$$;

create function malicarshop_private.save_professional_profile(
  p_business_name text, p_specialty text, p_city text, p_latitude double precision, p_longitude double precision,
  p_consent boolean, p_business_phone text, p_address_hint text, p_opening_hours text, p_public_description text
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
  saved_status text;
  published_phone text := nullif(btrim(p_business_phone), '');
  published_address text := nullif(btrim(p_address_hint), '');
  published_hours text := nullif(btrim(p_opening_hours), '');
  published_description text := nullif(btrim(p_public_description), '');
begin
  if account_id is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode = '42501';
  end if;

  if published_phone is null or published_phone !~ '^\+[1-9][0-9]{7,14}$' then
    raise exception 'PROFESSIONAL_PHONE_REQUIRED' using errcode = '22023';
  end if;

  saved_status := malicarshop_private.save_professional_application(
    p_business_name, p_specialty, p_city, p_latitude, p_longitude, p_consent
  );

  update malicarshop_private.professional_applications as application
  set business_phone = published_phone,
      address_hint = published_address,
      opening_hours = published_hours,
      public_description = published_description,
      status = 'pending',
      submitted_at = now()
  where application.owner_id = account_id
    and (application.business_phone, application.address_hint, application.opening_hours, application.public_description)
        is distinct from (published_phone, published_address, published_hours, published_description);

  if found then
    return 'pending';
  end if;
  return saved_status;
end;
$$;

create function public.save_professional_profile(
  p_business_name text, p_specialty text, p_city text, p_latitude double precision, p_longitude double precision,
  p_consent boolean, p_business_phone text, p_address_hint text, p_opening_hours text, p_public_description text
)
returns text
language sql security invoker set search_path = ''
as $$
  select malicarshop_private.save_professional_profile($1,$2,$3,$4,$5,$6,$7,$8,$9,$10);
$$;

-- L’état est filtré avant la pagination. Les anciens appels à un argument restent compatibles.
create function public.get_my_professional_offers(p_offset integer, p_status text)
returns table (
  id uuid, category text, title text, description text, city text, phone text, price numeric,
  brand text, model text, year integer, image_url text, status text, part jsonb
)
language sql stable security invoker set search_path = ''
as $$
  select listing.id, listing.category, listing.title, listing.description, listing.city, listing.phone, listing.price,
         listing.brand, listing.model, listing.year, listing.image_urls[1], listing.status,
         case when part.listing_id is not null then jsonb_build_object(
           'market', part.market, 'vehicle_type', part.vehicle_type, 'part_category', part.part_category,
           'oem_reference', part.oem_reference, 'item_condition', part.item_condition, 'availability', part.availability
         ) end
  from public.listings as listing
  left join malicarshop_private.part_listing_details as part on part.listing_id = listing.id
  where listing.seller_id = (select auth.uid())
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true'
    and (p_status is null or listing.status = p_status)
  order by listing.created_at desc nulls last, listing.id desc
  limit 21 offset greatest(p_offset, 0);
$$;

create or replace function public.get_my_professional_offers(p_offset integer default 0)
returns table (
  id uuid, category text, title text, description text, city text, phone text, price numeric,
  brand text, model text, year integer, image_url text, status text, part jsonb
)
language sql stable security invoker set search_path = ''
as $$
  select * from public.get_my_professional_offers(p_offset, null);
$$;

revoke all on function
  malicarshop_private.save_professional_profile(text,text,text,double precision,double precision,boolean,text,text,text,text),
  public.save_professional_profile(text,text,text,double precision,double precision,boolean,text,text,text,text),
  public.get_my_professional_profile(), public.get_my_professional_offers(integer,text)
  from public, anon, authenticated;

grant execute on function
  malicarshop_private.save_professional_profile(text,text,text,double precision,double precision,boolean,text,text,text,text),
  public.save_professional_profile(text,text,text,double precision,double precision,boolean,text,text,text,text),
  public.get_my_professional_profile(), public.get_my_professional_offers(integer,text)
  to authenticated;

revoke all on function public.get_professional_map_profiles() from public, anon, authenticated;
grant execute on function public.get_professional_map_profiles() to anon, authenticated;

notify pgrst, 'reload schema';
commit;
