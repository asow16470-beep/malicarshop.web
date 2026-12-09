begin;

alter table malicarshop_private.professional_applications
  drop constraint professional_applications_specialty_check,
  add constraint professional_applications_specialty_check check (specialty in (
    'concessionnaire', 'garage', 'pieces', 'assurance', 'location', 'transport', 'lavage', 'depannage'
  ));

-- Les annonces déjà présentes restent en base. Les lectures publiques exigent un professionnel validé.
create policy "Offres publiques des professionnels validés"
  on public.listings as restrictive for select to anon, authenticated
  using (
    status is distinct from 'published'
    or seller_id = (select auth.uid())
    or exists (
      select 1 from malicarshop_private.professional_applications as professional
      where professional.owner_id = listings.seller_id and professional.status = 'approved'
    )
  );

-- Les fonctions de l'espace autorisent le retrait et la resoumission avec contrôle du propriétaire.
create policy "Statut des offres protégé"
  on public.listings as restrictive for update to authenticated
  using (status = 'pending')
  with check (status = 'pending');

create policy "Suppression réservée aux offres en attente"
  on public.listings as restrictive for delete to authenticated
  using (status = 'pending');

create policy part_details_read_owner
  on malicarshop_private.part_listing_details for select to authenticated
  using (
    exists (
      select 1 from public.listings as listing
      where listing.id = part_listing_details.listing_id and listing.seller_id = (select auth.uid())
    )
  );

-- Ces photos sont destinées aux annonces publiques. Les chemins utilisent des identifiants aléatoires.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos-offres', 'photos-offres', true, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy professional_offer_photos_insert_own
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'photos-offres'
    and (storage.foldername(name))[1] = (select auth.uid()::text)
    and coalesce((select auth.jwt()->>'is_anonymous'), 'false') <> 'true'
    and exists (
      select 1 from malicarshop_private.professional_applications as professional
      where professional.owner_id = (select auth.uid())
    )
  );

create function malicarshop_private.save_professional_offer(
  p_id uuid, p_category text, p_title text, p_description text, p_price numeric,
  p_phone text, p_make text, p_model text, p_year integer, p_photo_url text, p_part jsonb
)
returns uuid
language plpgsql security definer
set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
  professional malicarshop_private.professional_applications%rowtype;
  previous_listing public.listings%rowtype;
  previous_part malicarshop_private.part_listing_details%rowtype;
  offer_id uuid;
  photo_path text;
  photo_base constant text := 'https://amwcxhlvkaxkwupozzbe.supabase.co/storage/v1/object/public/photos-offres/';
begin
  if account_id is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode = '42501';
  end if;

  select * into professional from malicarshop_private.professional_applications
    where owner_id = account_id for share;
  if not found then
    raise exception 'PROFESSIONAL_PROFILE_REQUIRED' using errcode = '42501';
  end if;

  if p_category is null or not (
    p_category = 'service'
    or (p_category = 'garage' and professional.specialty = 'garage')
    or (p_category = 'piece_detachee' and professional.specialty in ('pieces','garage','concessionnaire'))
    or (p_category in ('voiture','moto','camion') and professional.specialty = 'concessionnaire')
  ) then
    raise exception 'OFFER_CATEGORY_NOT_ALLOWED' using errcode = '22023';
  end if;

  if p_title is null or char_length(btrim(p_title)) not between 3 and 100
     or char_length(coalesce(p_description, '')) > 1200
     or p_phone is null or p_phone !~ '^\+[1-9][0-9]{7,14}$'
     or p_price is null or p_price::text in ('NaN','Infinity','-Infinity')
     or p_price < 0 or p_price > 9999999999999.99
     or (p_category not in ('service','garage') and p_price = 0)
     or (p_category = 'service' and professional.specialty = 'assurance' and p_price <> 0)
     or char_length(coalesce(p_make, '')) > 80 or char_length(coalesce(p_model, '')) > 80
     or (p_year is not null and p_year not between 1886 and 2200) then
    raise exception 'OFFER_INVALID_FIELDS' using errcode = '22023';
  end if;

  if p_photo_url is not null then
    if not starts_with(p_photo_url, photo_base || account_id::text || '/') then
      raise exception 'OFFER_PHOTO_INVALID' using errcode = '22023';
    end if;
    photo_path := substr(p_photo_url, length(photo_base) + 1);
    if not exists (select 1 from storage.objects where bucket_id = 'photos-offres' and name = photo_path) then
      raise exception 'OFFER_PHOTO_INVALID' using errcode = '22023';
    end if;
  end if;

  if p_id is not null then
    select * into previous_listing from public.listings
      where id = p_id and seller_id = account_id for update;
    if not found then
      raise exception 'OFFER_NOT_FOUND' using errcode = '42501';
    end if;
    if previous_listing.category is distinct from p_category then
      raise exception 'OFFER_CATEGORY_LOCKED' using errcode = '22023';
    end if;
  end if;

  if p_category = 'piece_detachee' then
    if p_part is null or jsonb_typeof(p_part) <> 'object' then
      raise exception 'OFFER_PART_REQUIRED' using errcode = '22023';
    end if;
    select * into previous_part from malicarshop_private.part_listing_details where listing_id = p_id;

    if (previous_listing.title, coalesce(previous_listing.description, ''), previous_part.vehicle_type,
        previous_part.part_category, coalesce(previous_part.oem_reference, ''))
       is distinct from
       (btrim(p_title), btrim(coalesce(p_description, '')), p_part->>'vehicle_type',
        p_part->>'part_category', btrim(coalesce(p_part->>'oem_reference', '')))
       and exists (select 1 from malicarshop_private.part_listing_fitments where listing_id = p_id) then
      raise exception 'OFFER_VERIFIED_PART_LOCKED' using errcode = '22023';
    end if;
  end if;

  if p_id is null then
    insert into public.listings (
      seller_id, title, category, description, city, phone, price, currency, brand, model, year, image_urls, status
    ) values (
      account_id, btrim(p_title), p_category, btrim(coalesce(p_description, '')), professional.city,
      p_phone, p_price, 'FCFA', nullif(btrim(p_make), ''), nullif(btrim(p_model), ''), p_year,
      case when p_photo_url is null then '{}'::text[] else array[p_photo_url] end, 'pending'
    ) returning id into offer_id;
  else
    update public.listings set
      title = btrim(p_title), description = btrim(coalesce(p_description, '')), city = professional.city,
      phone = p_phone, price = p_price, currency = 'FCFA', brand = nullif(btrim(p_make), ''),
      model = nullif(btrim(p_model), ''), year = p_year,
      image_urls = case when p_photo_url is null then image_urls else array[p_photo_url] end,
      status = 'pending'
    where id = p_id returning id into offer_id;
  end if;

  if p_category = 'piece_detachee' then
    insert into malicarshop_private.part_listing_details (
      listing_id, market, vehicle_type, part_category, oem_reference, item_condition, availability
    ) values (
      offer_id, p_part->>'market', p_part->>'vehicle_type', p_part->>'part_category',
      nullif(btrim(p_part->>'oem_reference'), ''), p_part->>'item_condition', p_part->>'availability'
    )
    on conflict (listing_id) do update set
      market = excluded.market, vehicle_type = excluded.vehicle_type, part_category = excluded.part_category,
      oem_reference = excluded.oem_reference, item_condition = excluded.item_condition, availability = excluded.availability;
  end if;
  return offer_id;
end;
$$;

create function public.save_professional_offer(
  p_id uuid, p_category text, p_title text, p_description text, p_price numeric,
  p_phone text, p_make text, p_model text, p_year integer, p_photo_url text, p_part jsonb
)
returns uuid language sql security invoker set search_path = ''
as $$
  select malicarshop_private.save_professional_offer($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11);
$$;

create function malicarshop_private.withdraw_professional_offer(p_id uuid)
returns boolean language plpgsql security definer set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
begin
  if account_id is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception 'PROFESSIONAL_AUTH_REQUIRED' using errcode = '42501';
  end if;
  update public.listings set status = 'sold' where id = p_id and seller_id = account_id;
  return found;
end;
$$;

create function public.withdraw_professional_offer(p_id uuid)
returns boolean language sql security invoker set search_path = ''
as $$
  select malicarshop_private.withdraw_professional_offer($1);
$$;

create function public.get_my_professional_offers(p_offset integer default 0)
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
  order by listing.created_at desc nulls last, listing.id desc
  limit 21 offset greatest(p_offset, 0);
$$;

create function public.get_public_professional_offers(
  p_specialty text default null, p_query text default null, p_offset integer default 0
)
returns table (
  id uuid, category text, title text, description text, city text, phone text, price numeric,
  brand text, model text, year integer, image_url text, specialty text, seller_name text
)
language sql stable security invoker set search_path = ''
as $$
  select listing.id, listing.category, listing.title, listing.description, listing.city, listing.phone, listing.price,
         listing.brand, listing.model, listing.year, listing.image_urls[1], professional.specialty, professional.business_name
  from public.listings as listing
  join malicarshop_private.professional_applications as professional on professional.owner_id = listing.seller_id
  where listing.status = 'published' and professional.status = 'approved'
    and listing.category in ('service', 'garage', 'voiture', 'moto', 'camion')
    and upper(btrim(listing.currency)) in ('FCFA','XOF')
    and (p_specialty is null or professional.specialty = p_specialty)
    and (
      nullif(btrim(p_query), '') is null
      or strpos(lower(concat_ws(' ', listing.title, listing.city, listing.brand, listing.model, professional.business_name)),
                lower(btrim(left(p_query, 100)))) > 0
    )
  order by listing.created_at desc nulls last, listing.id desc
  limit 21 offset greatest(p_offset, 0);
$$;

create index if not exists listings_seller_created_idx on public.listings (seller_id, created_at desc, id desc);

revoke all on function malicarshop_private.save_professional_offer(uuid,text,text,text,numeric,text,text,text,integer,text,jsonb),
  public.save_professional_offer(uuid,text,text,text,numeric,text,text,text,integer,text,jsonb),
  malicarshop_private.withdraw_professional_offer(uuid), public.withdraw_professional_offer(uuid),
  public.get_my_professional_offers(integer) from public, anon, authenticated;
grant execute on function malicarshop_private.save_professional_offer(uuid,text,text,text,numeric,text,text,text,integer,text,jsonb),
  public.save_professional_offer(uuid,text,text,text,numeric,text,text,text,integer,text,jsonb),
  malicarshop_private.withdraw_professional_offer(uuid), public.withdraw_professional_offer(uuid),
  public.get_my_professional_offers(integer) to authenticated;

revoke all on function public.get_public_professional_offers(text,text,integer) from public, anon, authenticated;
grant execute on function public.get_public_professional_offers(text,text,integer) to anon, authenticated;

notify pgrst, 'reload schema';
commit;
