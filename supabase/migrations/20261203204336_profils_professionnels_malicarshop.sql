begin;

create schema malicarshop_private;
revoke all on schema malicarshop_private from public, anon, authenticated;
grant usage on schema malicarshop_private to anon, authenticated, service_role;

create table malicarshop_private.professional_applications (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  business_name text not null check (char_length(btrim(business_name)) between 2 and 100),
  specialty text not null check (specialty in (
    'concessionnaire', 'garage', 'pieces', 'assurance', 'location', 'transport', 'lavage'
  )),
  city text not null check (char_length(btrim(city)) between 2 and 80),
  latitude double precision not null check (latitude between -90 and 90),
  longitude double precision not null check (longitude between -180 and 180),
  consented_at timestamptz not null,
  submitted_at timestamptz not null default now(),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected'))
);

alter table malicarshop_private.professional_applications enable row level security;

revoke all on table malicarshop_private.professional_applications from public, anon, authenticated;
grant select (business_name, specialty, city, latitude, longitude, status)
  on table malicarshop_private.professional_applications to anon, authenticated;
grant select (owner_id) on table malicarshop_private.professional_applications to authenticated;
grant select, update (status) on table malicarshop_private.professional_applications to service_role;

create policy professional_applications_read_approved on malicarshop_private.professional_applications
  for select to anon, authenticated using (status = 'approved');

create policy professional_applications_read_own on malicarshop_private.professional_applications
  for select to authenticated using ((select auth.uid()) = owner_id);

-- The account identity comes from the session. The caller cannot set the approval status.
create function malicarshop_private.save_professional_application(
  p_business_name text,
  p_specialty text,
  p_city text,
  p_latitude double precision,
  p_longitude double precision,
  p_consent boolean
) returns text
language plpgsql security definer set search_path = ''
as $$
declare
  account_id uuid := auth.uid();
  application_status text;
begin
  if account_id is null or coalesce(auth.jwt()->>'is_anonymous', 'false') = 'true' then
    raise exception 'An authenticated account is required' using errcode = '42501';
  end if;
  if p_consent is distinct from true then
    raise exception 'Consent to publish the business location is required' using errcode = '22023';
  end if;

  insert into malicarshop_private.professional_applications as application (
    owner_id, business_name, specialty, city, latitude, longitude, consented_at
  ) values (
    account_id, btrim(p_business_name), p_specialty, btrim(p_city), p_latitude, p_longitude, now()
  )
  on conflict (owner_id) do update set
    business_name = excluded.business_name,
    specialty = excluded.specialty,
    city = excluded.city,
    latitude = excluded.latitude,
    longitude = excluded.longitude,
    consented_at = excluded.consented_at,
    submitted_at = case when (
      application.business_name, application.specialty, application.city, application.latitude, application.longitude
    ) is distinct from (
      excluded.business_name, excluded.specialty, excluded.city, excluded.latitude, excluded.longitude
    ) then now() else application.submitted_at end,
    status = case when (
      application.business_name, application.specialty, application.city, application.latitude, application.longitude
    ) is distinct from (
      excluded.business_name, excluded.specialty, excluded.city, excluded.latitude, excluded.longitude
    ) then 'pending' else application.status end
  returning status into application_status;

  return application_status;
end;
$$;

revoke all on function malicarshop_private.save_professional_application(
  text, text, text, double precision, double precision, boolean
) from public, anon, authenticated;

grant execute on function malicarshop_private.save_professional_application(
  text, text, text, double precision, double precision, boolean
) to authenticated;

create function public.save_professional_application(
  p_business_name text,
  p_specialty text,
  p_city text,
  p_latitude double precision,
  p_longitude double precision,
  p_consent boolean
) returns text
language sql security invoker set search_path = ''
as $$
  select malicarshop_private.save_professional_application($1, $2, $3, $4, $5, $6);
$$;

revoke all on function public.save_professional_application(
  text, text, text, double precision, double precision, boolean
) from public, anon, authenticated;

grant execute on function public.save_professional_application(
  text, text, text, double precision, double precision, boolean
) to authenticated;

create function public.get_my_professional_application() returns table (
  business_name text,
  specialty text,
  city text,
  latitude double precision,
  longitude double precision,
  status text
)
language sql stable security invoker set search_path = ''
as $$
  select business_name, specialty, city, latitude, longitude, status
  from malicarshop_private.professional_applications
  where owner_id = (select auth.uid())
    and coalesce(auth.jwt()->>'is_anonymous', 'false') <> 'true';
$$;

revoke all on function public.get_my_professional_application() from public, anon, authenticated;
grant execute on function public.get_my_professional_application() to authenticated;

-- Only validated business details are exposed to the public map.
create function public.get_public_professionals() returns table (
  business_name text,
  specialty text,
  city text,
  latitude double precision,
  longitude double precision
)
language sql stable security invoker set search_path = ''
as $$
  select business_name, specialty, city, latitude, longitude
  from malicarshop_private.professional_applications
  where status = 'approved'
  order by lower(business_name), specialty, city;
$$;

revoke all on function public.get_public_professionals() from public, anon, authenticated;
grant execute on function public.get_public_professionals() to anon, authenticated;

commit;
