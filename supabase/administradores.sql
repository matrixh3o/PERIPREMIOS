-- PERIPREMIOS: ejecutar después de peripremios.sql. Conserva las encuestas y los votos.
begin;
create table peripremios.admins (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table peripremios.admins enable row level security;
revoke all on peripremios.admins from public, anon, authenticated;

create function peripremios.is_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from auth.users u join peripremios.settings s on lower(u.email)=lower(s.admin_email)
    where u.id=auth.uid() and u.email_confirmed_at is not null
  )
$$;

-- Se comprueban los permisos en cada petición, incluso con sesiones antiguas.
create or replace function peripremios.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select peripremios.is_owner() or exists (
    select from auth.users u join peripremios.admins a on a.user_id=u.id
    where u.id=auth.uid() and u.email_confirmed_at is not null
  )
$$;

create function public.peri_admins(action text default 'list', address text default null, member uuid default null)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  owner_email text;
  target uuid;
begin
  if not peripremios.is_owner() then
    if action='list' and peripremios.is_admin() then return null; end if;
    raise exception 'owner_only' using errcode='42501';
  end if;
  select admin_email into strict owner_email from peripremios.settings;
  if action='add' then
    select id into target from auth.users where lower(email)=lower(trim(address))
      and email_confirmed_at is not null and (member is null or id=member);
    if target is null then raise exception 'no_verified_account'; end if;
    if target=auth.uid() then raise exception 'owner_protected'; end if;
    insert into peripremios.admins(user_id) values(target) on conflict do nothing;
  elsif action='remove' then
    if member=auth.uid() then raise exception 'owner_protected'; end if;
    delete from peripremios.admins where user_id=member;
  elsif action is distinct from 'list' then
    raise exception 'invalid_action';
  end if;
  return jsonb_build_object('owner',owner_email,'members',coalesce((
    select jsonb_agg(jsonb_build_object('id',u.id,'email',u.email) order by u.email)
    from peripremios.admins a join auth.users u on u.id=a.user_id where u.id<>auth.uid()
  ), '[]'::jsonb));
end $$;

revoke execute on function public.peri_admins(text,text,uuid) from public, anon;
grant execute on function public.peri_admins(text,text,uuid) to authenticated;
commit;
