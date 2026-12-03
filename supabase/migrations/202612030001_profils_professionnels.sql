begin;

create table public.professional_applications (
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

alter table public.professional_applications enable row level security;

revoke all on table public.professional_applications from public, anon, authenticated;
grant select on table public.professional_applications to authenticated;
grant select, update (status) on table public.professional_applications to service_role;

create policy professional_applications_read_own on public.professional_applications
  for select to authenticated using ((select auth.uid()) = owner_id);

-- The account identity comes from the session. The caller cannot set the approval status.
create function public.save_professional_application(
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
  if account_id is null then
    raise exception 'An authenticated account is required' using errcode = '42501';
  end if;
  if p_consent is distinct from true then
    raise exception 'Consent to publish the business location is required' using errcode = '22023';
  end if;

  insert into public.professional_applications as application (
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

revoke all on function public.save_professional_application(
  text, text, text, double precision, double precision, boolean
) from public, anon, authenticated;

grant execute on function public.save_professional_application(
  text, text, text, double precision, double precision, boolean
) to authenticated;

-- Only validated business details are exposed to the public map.
create function public.get_public_professionals() returns table (
  business_name text,
  specialty text,
  city text,
  latitude double precision,
  longitude double precision
)
language sql stable security definer set search_path = ''
as $$
  select business_name, specialty, city, latitude, longitude
  from public.professional_applications
  where status = 'approved'
  order by lower(business_name), specialty, city;
$$;

revoke all on function public.get_public_professionals() from public, anon, authenticated;
grant execute on function public.get_public_professionals() to anon, authenticated;

commit;
