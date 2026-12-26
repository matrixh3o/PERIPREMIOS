-- Ejecutar una vez en un proyecto de Supabase dedicado a PERIPREMIOS.
-- El esquema y los votos son privados. Solo se exponen tres funciones.
begin;
create schema peripremios;
revoke all on schema peripremios from public, anon, authenticated;
create table peripremios.settings (
  singleton boolean primary key default true check (singleton),
  admin_email text not null,
  revision bigint not null default 1,
  catalog jsonb not null default '{"version":1,"polls":[]}'::jsonb
);
insert into peripremios.settings(admin_email) values ('pericristodbz@gmail.com');
create table peripremios.ballots (
  poll text not null,
  voter uuid not null,
  choice text not null,
  primary key (poll, voter)
);
alter table peripremios.settings enable row level security;
alter table peripremios.ballots enable row level security;
revoke all on all tables in schema peripremios from public, anon, authenticated;

create function peripremios.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select from auth.users u join peripremios.settings s on lower(u.email) = lower(s.admin_email)
    where u.id = auth.uid() and u.email_confirmed_at is not null
  )
$$;

-- Sin resultados parciales, identificadores de otros votantes ni borradores.
-- Al no cambiar la versión, el cliente no vuelve a descargar las imágenes.
create function public.peri_read(browser_id uuid, known_revision text default null, manage boolean default false)
returns jsonb language plpgsql stable security definer set search_path = '' as $$
declare
  cfg peripremios.settings;
  item jsonb;
  items jsonb := '[]';
  choices jsonb;
  selected jsonb;
begin
  if manage and not peripremios.is_admin() then
    raise exception 'Acceso de administración denegado.' using errcode = '42501';
  end if;
  select * into strict cfg from peripremios.settings;
  if known_revision = cfg.revision::text then return null; end if;
  for item in select value from jsonb_array_elements(cfg.catalog->'polls') loop
    if not coalesce(manage,false) and item->>'status' = 'draft' then continue; end if;
    if item->>'status' = 'published' then
      select jsonb_agg(o.value || jsonb_build_object('votes',
        coalesce(b.n,0)) order by o.ord)
      into choices
      from jsonb_array_elements(item->'options') with ordinality o(value,ord)
      left join (select choice, count(*) as n from peripremios.ballots
        where poll = item->>'id' group by choice) b on b.choice = o.value->>'id';
      item := jsonb_set(item,'{options}',choices);
    end if;
    if manage then
      item := item || jsonb_build_object('hasVotes',exists(select from peripremios.ballots where poll=item->>'id'));
    end if;
    items := items || jsonb_build_array(item);
  end loop;
  select coalesce(jsonb_object_agg(poll,choice),'{}'::jsonb) into selected
    from peripremios.ballots where voter = browser_id;
  return jsonb_build_object('version',1,'revision',cfg.revision::text,
    'polls',items,'background',cfg.catalog->'background','votes',selected);
end $$;

-- El servidor comprueba el cierre incluso si el navegador tiene una copia antigua.
create function public.peri_vote(browser_id uuid, poll_id text, option_id text, expected_revision text)
returns void language plpgsql security definer set search_path = '' as $$
declare
  cfg peripremios.settings;
  item jsonb;
begin
  select * into strict cfg from peripremios.settings for share;
  if expected_revision is distinct from cfg.revision::text then raise exception 'catalog_changed'; end if;
  select value into item from jsonb_array_elements(cfg.catalog->'polls') where value->>'id'=poll_id;
  if item->>'status' is distinct from 'open' or (item->>'deadline')::timestamptz <= clock_timestamp()
    then raise exception 'poll_closed'; end if;
  if not exists (select from jsonb_array_elements(item->'options') where value->>'id'=option_id)
    then raise exception 'invalid_option'; end if;
  insert into peripremios.ballots(poll,voter,choice) values (poll_id,browser_id,option_id)
    on conflict do nothing;
  if not found then raise exception 'duplicate_vote'; end if;
end $$;

-- El bloqueo se comparte con peri_vote para que un cierre no pierda votos.
-- Los totales se calculan desde las papeletas, nunca desde el navegador.
create function public.peri_save(changes jsonb, expected_revision text)
returns text language plpgsql security definer set search_path = '' as $$
declare
  cfg peripremios.settings;
  item jsonb;
  previous jsonb;
  clean jsonb := '[]';
  options jsonb;
begin
  if not peripremios.is_admin() then
    raise exception 'Acceso de administración denegado.' using errcode = '42501';
  end if;
  select * into strict cfg from peripremios.settings for update;
  if expected_revision is distinct from cfg.revision::text then raise exception 'catalog_changed'; end if;
  if jsonb_typeof(changes->'polls') is distinct from 'array'
    or jsonb_array_length(changes->'polls') > 100 or length(changes::text)>8000000 then
    raise exception 'invalid_catalog';
  end if;
  for item in select value from jsonb_array_elements(changes->'polls') loop
    if coalesce(item->>'id','') !~ '^[a-zA-Z0-9_-]{1,80}$'
       or coalesce(item->>'status','') not in ('draft','open','closed','published')
       or jsonb_typeof(item->'options') is distinct from 'array'
       or jsonb_array_length(item->'options') not between 2 and 12
       or exists(select from jsonb_array_elements(clean) where value->>'id'=item->>'id')
       then raise exception 'invalid_catalog'; end if;
    select value into previous from jsonb_array_elements(cfg.catalog->'polls') where value->>'id'=item->>'id';
    if item->>'status'='published' and coalesce(previous->>'status','') not in ('published','closed')
      and not (coalesce(previous->>'status','')='open' and coalesce((previous->>'deadline')::timestamptz <= now(),false))
      then raise exception 'close_first'; end if;
    if previous->>'status'='published' and item->>'status'<>'published' then raise exception 'already_published'; end if;
    if exists(select from peripremios.ballots where poll=item->>'id') and
      (select jsonb_agg(value->'id' order by value->>'id') from jsonb_array_elements(previous->'options'))
        is distinct from
      (select jsonb_agg(value->'id' order by value->>'id') from jsonb_array_elements(item->'options'))
      then raise exception 'options_locked'; end if;
    select jsonb_agg(value || '{"votes":0}'::jsonb order by ord) into options
      from jsonb_array_elements(item->'options') with ordinality as o(value,ord);
    clean := clean || jsonb_build_array(jsonb_set(item - 'hasVotes','{options}',options));
  end loop;
  delete from peripremios.ballots b where not exists (
    select from jsonb_array_elements(clean) where value->>'id'=b.poll);
  update peripremios.settings set revision=revision+1,
    catalog=jsonb_build_object('version',1,'background',changes->'background','polls',clean)
    returning revision into cfg.revision;
  return cfg.revision::text;
end $$;

revoke execute on function public.peri_read(uuid,text,boolean), public.peri_vote(uuid,text,text,text),
 public.peri_save(jsonb,text) from public, anon, authenticated;
grant execute on function public.peri_read(uuid,text,boolean), public.peri_vote(uuid,text,text,text) to anon, authenticated;
grant execute on function public.peri_save(jsonb,text) to authenticated;
commit;
