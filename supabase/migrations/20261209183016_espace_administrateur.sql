begin;

create table malicarshop_private.admin_account (
  singleton boolean primary key default true check (singleton),
  owner_email text not null check (owner_email = lower(btrim(owner_email))),
  user_id uuid unique
);

alter table malicarshop_private.admin_account enable row level security;
revoke all on table malicarshop_private.admin_account from public, anon, authenticated;

-- The owner email is set privately on each deployment. On first access, a
-- verified email link and a live Auth session bind the one slot to an Auth ID.
create function malicarshop_private.claim_admin_account()
returns boolean
language plpgsql security definer set search_path = ''
as $$
declare
  account uuid := auth.uid();
  bound_account uuid;
begin
  if account is null or not exists (
    select 1 from auth.sessions as session
    join auth.users as member on member.id = session.user_id
    where session.id = (auth.jwt()->>'session_id')::uuid
      and session.user_id = account
      and (session.not_after is null or session.not_after > now())
      and member.deleted_at is null
      and not member.is_anonymous
      and (member.banned_until is null or member.banned_until <= now())
  ) then
    return false;
  end if;

  select user_id into bound_account from malicarshop_private.admin_account;
  if bound_account is not null then
    return bound_account = account;
  end if;

  update malicarshop_private.admin_account as admin
  set user_id = account
  from auth.users as member
  where admin.user_id is null and member.id = account
    and lower(member.email) = admin.owner_email
    and member.confirmation_sent_at is not null
    and member.email_confirmed_at >= member.confirmation_sent_at
    and (
      member.email_change_sent_at is null or member.confirmation_sent_at > member.email_change_sent_at
    );

  select user_id into bound_account from malicarshop_private.admin_account;
  return coalesce(bound_account = account, false);
end;
$$;

create function public.claim_malicarshop_admin()
returns boolean
language sql security invoker set search_path = ''
as $$
  select malicarshop_private.claim_admin_account();
$$;

create function malicarshop_private.read_admin_queue(p_section text, p_status text, p_offset integer)
returns table (
  id uuid, revision text, title text, status text, city text, specialty text,
  phone text, description text, submitted_at timestamptz, details jsonb
)
language plpgsql security definer set search_path = ''
as $$
begin
  if not malicarshop_private.claim_admin_account() then
    raise exception 'ADMIN_ACCESS_REQUIRED' using errcode = '42501';
  end if;

  if p_section = 'profiles' and (p_status is null or p_status in ('pending', 'approved', 'rejected')) then
    return query
    select a.owner_id, a.xmin::text, a.business_name, a.status, a.city, a.specialty,
           a.business_phone, a.public_description, a.submitted_at,
           jsonb_build_object('address', a.address_hint, 'hours', a.opening_hours,
                              'latitude', a.latitude, 'longitude', a.longitude)
    from malicarshop_private.professional_applications as a
    where p_status is null or a.status = p_status
    order by a.submitted_at desc, a.owner_id
    limit 21 offset greatest(p_offset, 0);
  elsif p_section = 'listings' and (p_status is null or p_status in ('pending', 'published', 'rejected', 'sold')) then
    return query
    select l.id, l.xmin::text, l.title, l.status, l.city, a.specialty, l.phone,
           l.description, l.created_at,
           jsonb_build_object('category', l.category, 'seller', a.business_name,
                              'seller_status', a.status, 'price', l.price, 'currency', l.currency,
                              'vehicle', nullif(concat_ws(' ', l.brand, l.model, l.year), ''),
                              'image_url', l.image_urls[1], 'oem', part.oem_reference)
    from public.listings as l
    join malicarshop_private.professional_applications as a on a.owner_id = l.seller_id
    left join malicarshop_private.part_listing_details as part on part.listing_id = l.id
    where p_status is null or l.status = p_status
    order by l.created_at desc nulls last, l.id
    limit 21 offset greatest(p_offset, 0);
  else
    raise exception 'INVALID_ADMIN_FILTER' using errcode = '22023';
  end if;
end;
$$;

create function public.get_malicarshop_admin_queue(p_section text, p_status text, p_offset integer)
returns table (
  id uuid, revision text, title text, status text, city text, specialty text,
  phone text, description text, submitted_at timestamptz, details jsonb
)
language sql security invoker set search_path = ''
as $$
  select * from malicarshop_private.read_admin_queue($1, $2, $3);
$$;

create function malicarshop_private.review_admin_item(
  p_section text, p_id uuid, p_revision text, p_decision text
)
returns text
language plpgsql security definer set search_path = ''
as $$
declare
  result text;
begin
  if not malicarshop_private.claim_admin_account() then
    raise exception 'ADMIN_ACCESS_REQUIRED' using errcode = '42501';
  end if;

  if p_section = 'profiles' and p_decision in ('approved', 'rejected') then
    update malicarshop_private.professional_applications as a
    set status = p_decision
    where a.owner_id = p_id and a.xmin::text = p_revision and a.status <> p_decision
    returning a.status into result;
  elsif p_section = 'listings' and p_decision in ('published', 'rejected') then
    update public.listings as l
    set status = p_decision
    where l.id = p_id and l.xmin::text = p_revision and l.status not in ('sold', p_decision)
      and exists (
        select 1 from malicarshop_private.professional_applications as a
        where a.owner_id = l.seller_id and (p_decision = 'rejected' or a.status = 'approved')
      )
    returning l.status into result;
  else
    raise exception 'INVALID_ADMIN_DECISION' using errcode = '22023';
  end if;

  if result is null then
    raise exception 'ADMIN_REVIEW_STALE' using errcode = 'P0001';
  end if;
  return result;
end;
$$;

create function public.review_malicarshop_admin_item(
  p_section text, p_id uuid, p_revision text, p_decision text
)
returns text
language sql security invoker set search_path = ''
as $$
  select malicarshop_private.review_admin_item($1, $2, $3, $4);
$$;

revoke all on function
  malicarshop_private.claim_admin_account(), public.claim_malicarshop_admin(),
  malicarshop_private.read_admin_queue(text, text, integer), public.get_malicarshop_admin_queue(text, text, integer),
  malicarshop_private.review_admin_item(text, uuid, text, text), public.review_malicarshop_admin_item(text, uuid, text, text)
from public, anon, authenticated;

grant execute on function
  malicarshop_private.claim_admin_account(), public.claim_malicarshop_admin(),
  malicarshop_private.read_admin_queue(text, text, integer), public.get_malicarshop_admin_queue(text, text, integer),
  malicarshop_private.review_admin_item(text, uuid, text, text), public.review_malicarshop_admin_item(text, uuid, text, text)
to authenticated;

notify pgrst, 'reload schema';

commit;
