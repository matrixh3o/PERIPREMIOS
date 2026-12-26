-- Solo los administradores pueden leer los recuentos antes de la publicación.
begin;
create or replace function public.peri_counts()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if not peripremios.is_admin() then
    raise exception 'Acceso de administración denegado.' using errcode = '42501';
  end if;
  -- Se agrupan los votos en el servidor sin exponer identificadores de votantes.
  return (
    select coalesce(jsonb_object_agg(poll, options), '{}'::jsonb) from (
      select poll, jsonb_object_agg(choice, n) as options from (
        select poll, choice, count(*) as n from peripremios.ballots
        group by poll, choice
      ) totals group by poll
    ) counts
  );
end $$;
revoke execute on function public.peri_counts() from public, anon;
grant execute on function public.peri_counts() to authenticated;
commit;
