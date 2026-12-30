-- =====================================================================
-- Comandas · turnos y registro de movimientos del día
-- - Un solo turno abierto a la vez (índice único parcial).
-- - Los movimientos los registran triggers/RPCs: no dependen de la pantalla.
-- - El resumen se calcula desde los eventos (sobrevive aunque se cierren cuentas).
-- =====================================================================

create table public.turnos (
  id            uuid primary key default gen_random_uuid(),
  iniciado_en   timestamptz not null default now(),
  iniciado_por  uuid references public.perfiles (id) on delete set null,
  cerrado_en    timestamptz,
  cerrado_por   uuid references public.perfiles (id) on delete set null,
  resumen       jsonb,
  constraint turnos_cierre_valido check (cerrado_en is null or cerrado_en >= iniciado_en)
);
create unique index turnos_uno_abierto on public.turnos ((true)) where cerrado_en is null;
create index turnos_iniciado_idx on public.turnos (iniciado_en desc);

create type public.tipo_evento as enum (
  'turno_iniciado', 'turno_finalizado',
  'mesa_abierta', 'pedido_enviado',
  'pedido_en_preparacion', 'pedido_listo', 'pedido_entregado',
  'cuenta_pedida', 'mesa_cerrada'
);

create table public.eventos_turno (
  id           bigint generated always as identity primary key,
  turno_id     uuid not null references public.turnos (id) on delete cascade,
  tipo         public.tipo_evento not null,
  creado_en    timestamptz not null default now(),
  actor_id     uuid references public.perfiles (id) on delete set null,
  mozo_id      uuid references public.perfiles (id) on delete set null,
  mesa_numero  integer,
  cuenta_id    uuid,   -- sin FK a propósito: el historial sobrevive al cierre de cuentas
  pedido_id    uuid,
  monto        numeric(12,2),
  detalle      jsonb not null default '{}'
);
create index eventos_turno_idx on public.eventos_turno (turno_id, creado_en);

alter table public.turnos enable row level security;
alter table public.eventos_turno enable row level security;

-- todos los activos ven el turno (el mozo muestra "Turno activo"); escribir solo por RPC
create policy turnos_select on public.turnos
  for select to authenticated using ((select public.es_activo()));
-- el registro de movimientos y los resúmenes son de cocina/admin
create policy eventos_select on public.eventos_turno
  for select to authenticated using ((select public.es_staff()));

alter publication supabase_realtime add table public.turnos;

-- ---------------------------------------------------------------------
-- helpers internos
-- ---------------------------------------------------------------------
create or replace function public._turno_activo()
returns uuid
language sql stable security definer set search_path = ''
as $$ select id from public.turnos where cerrado_en is null limit 1 $$;

create or replace function public._total_cuenta(p_cuenta uuid)
returns numeric
language sql stable security definer set search_path = ''
as $$
  select coalesce(sum(i.cantidad * i.precio_unitario), 0)
  from public.pedido_items i join public.pedidos p on p.id = i.pedido_id
  where p.cuenta_id = p_cuenta
$$;

create or replace function public._evento(
  p_tipo public.tipo_evento,
  p_mozo uuid default null,
  p_mesa integer default null,
  p_cuenta uuid default null,
  p_pedido uuid default null,
  p_monto numeric default null,
  p_detalle jsonb default '{}'
)
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  v_turno uuid := public._turno_activo();
begin
  if v_turno is null then
    return; -- sin turno abierto no se registra
  end if;
  insert into public.eventos_turno (turno_id, tipo, actor_id, mozo_id, mesa_numero, cuenta_id, pedido_id, monto, detalle)
  values (v_turno, p_tipo, (select auth.uid()), p_mozo, p_mesa, p_cuenta, p_pedido, p_monto, coalesce(p_detalle, '{}'));
end $$;

revoke execute on function public._turno_activo(), public._total_cuenta(uuid),
  public._evento(public.tipo_evento, uuid, integer, uuid, uuid, numeric, jsonb)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- triggers de registro
-- ---------------------------------------------------------------------
create or replace function public.tg_evento_cuenta()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_mesa integer;
begin
  select numero into v_mesa from public.mesas where id = new.mesa_id;

  if tg_op = 'INSERT' then
    perform public._evento('mesa_abierta', new.mozo_id, v_mesa, new.id, null, null,
      jsonb_build_object('comensales', new.comensales));
    return new;
  end if;

  if new.estado is distinct from old.estado then
    if new.estado = 'cuenta_pedida' then
      perform public._evento('cuenta_pedida', new.mozo_id, v_mesa, new.id, null, public._total_cuenta(new.id),
        jsonb_build_object('comensales', new.comensales));
    elsif new.estado = 'cerrada' then
      perform public._evento('mesa_cerrada', new.mozo_id, v_mesa, new.id, null, public._total_cuenta(new.id),
        jsonb_build_object(
          'comensales', new.comensales,
          'minutos', floor(extract(epoch from (coalesce(new.cerrada_en, now()) - new.abierta_en)) / 60)
        ));
    end if;
  end if;
  return new;
end $$;

create trigger cuentas_evento
after insert or update of estado on public.cuentas
for each row execute function public.tg_evento_cuenta();

create or replace function public.tg_evento_pedido()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_mesa integer;
  v_mozo uuid;
  v_tipo public.tipo_evento;
begin
  if new.estado is not distinct from old.estado then
    return new;
  end if;
  v_tipo := case new.estado
    when 'en_preparacion' then 'pedido_en_preparacion'::public.tipo_evento
    when 'listo' then 'pedido_listo'::public.tipo_evento
    when 'entregado' then 'pedido_entregado'::public.tipo_evento
  end;
  if v_tipo is null then
    return new;
  end if;
  select m.numero, c.mozo_id into v_mesa, v_mozo
  from public.cuentas c join public.mesas m on m.id = c.mesa_id
  where c.id = new.cuenta_id;
  perform public._evento(v_tipo, v_mozo, v_mesa, new.cuenta_id, new.id, null,
    jsonb_build_object('minutos', floor(extract(epoch from (now() - new.creado_en)) / 60)));
  return new;
end $$;

create trigger pedidos_evento
after update of estado on public.pedidos
for each row execute function public.tg_evento_pedido();

-- ---------------------------------------------------------------------
-- enviar_pedido: igual que antes + registra "pedido_enviado" con sus ítems
-- ---------------------------------------------------------------------
create or replace function public.enviar_pedido(
  p_client_id uuid,
  p_cuenta_id uuid,
  p_items     jsonb,
  p_nota      text default null
)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_uid    uuid := (select auth.uid());
  v_cuenta public.cuentas;
  v_pedido uuid;
  v_mesa   integer;
begin
  if v_uid is null or public.mi_rol() is null then
    raise exception 'Tu sesión no es válida, volvé a entrar' using errcode = '42501';
  end if;

  select id into v_pedido from public.pedidos where client_id = p_client_id;
  if found then
    return v_pedido;
  end if;

  select * into v_cuenta from public.cuentas where id = p_cuenta_id for update;
  if not found or v_cuenta.estado = 'cerrada' then
    raise exception 'La mesa ya está cerrada' using errcode = 'P0001';
  end if;
  if v_cuenta.mozo_id <> v_uid and not public.es_staff() then
    raise exception 'Esta mesa la atiende otro mozo' using errcode = '42501';
  end if;

  if p_items is null or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0 or jsonb_array_length(p_items) > 60 then
    raise exception 'El pedido está vacío' using errcode = '22023';
  end if;

  insert into public.pedidos (client_id, cuenta_id, mozo_id, nota)
  values (p_client_id, p_cuenta_id, v_uid, nullif(left(btrim(coalesce(p_nota, '')), 300), ''))
  on conflict (client_id) do nothing
  returning id into v_pedido;

  if v_pedido is null then
    select id into v_pedido from public.pedidos where client_id = p_client_id;
    return v_pedido;
  end if;

  insert into public.pedido_items (pedido_id, producto_id, cantidad, nota)
  select
    v_pedido,
    (e ->> 'producto_id')::uuid,
    (e ->> 'cantidad')::int,
    nullif(left(btrim(coalesce(e ->> 'nota', '')), 200), '')
  from jsonb_array_elements(p_items) e;

  update public.productos pr
     set veces_pedido = pr.veces_pedido + s.cant
    from (
      select (e ->> 'producto_id')::uuid as id, sum((e ->> 'cantidad')::int) as cant
      from jsonb_array_elements(p_items) e
      group by 1
    ) s
   where pr.id = s.id;

  if v_cuenta.estado = 'cuenta_pedida' then
    update public.cuentas set estado = 'abierta' where id = p_cuenta_id;
  end if;

  select numero into v_mesa from public.mesas where id = v_cuenta.mesa_id;
  perform public._evento(
    'pedido_enviado', v_cuenta.mozo_id, v_mesa, p_cuenta_id, v_pedido,
    (select sum(i.cantidad * i.precio_unitario) from public.pedido_items i where i.pedido_id = v_pedido),
    jsonb_build_object('items', (
      select jsonb_agg(jsonb_build_object('nombre', pr.nombre, 'cantidad', i.cantidad, 'monto', i.cantidad * i.precio_unitario))
      from public.pedido_items i join public.productos pr on pr.id = i.producto_id
      where i.pedido_id = v_pedido
    ))
  );

  return v_pedido;
end $$;

revoke execute on function public.enviar_pedido(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.enviar_pedido(uuid, uuid, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------
-- resumen del turno (calculado desde los eventos)
-- ---------------------------------------------------------------------
create or replace function public.resumen_turno(p_turno uuid)
returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  t public.turnos;
  v jsonb;
begin
  if not public.es_staff() and (select auth.role()) is distinct from 'service_role' then
    raise exception 'Solo cocina o administración ven el resumen' using errcode = '42501';
  end if;
  select * into t from public.turnos where id = p_turno;
  if not found then
    raise exception 'Ese turno no existe' using errcode = 'P0002';
  end if;

  select jsonb_build_object(
    'turno', jsonb_build_object(
      'id', t.id,
      'iniciado_en', t.iniciado_en,
      'cerrado_en', t.cerrado_en,
      'iniciado_por', (select nombre from public.perfiles where id = t.iniciado_por),
      'cerrado_por', (select nombre from public.perfiles where id = t.cerrado_por),
      'duracion_min', floor(extract(epoch from (coalesce(t.cerrado_en, now()) - t.iniciado_en)) / 60)
    ),
    'totales', (
      select jsonb_build_object(
        'mesas_abiertas',   count(*) filter (where tipo = 'mesa_abierta'),
        'mesas_cerradas',   count(*) filter (where tipo = 'mesa_cerrada'),
        'comensales',       coalesce(sum((detalle ->> 'comensales')::int) filter (where tipo = 'mesa_abierta'), 0),
        'pedidos',          count(*) filter (where tipo = 'pedido_enviado'),
        'items',            coalesce(sum(n_items) filter (where tipo = 'pedido_enviado'), 0),
        'vendido',          coalesce(sum(monto) filter (where tipo = 'pedido_enviado'), 0),
        'facturado',        coalesce(sum(monto) filter (where tipo = 'mesa_cerrada'), 0),
        'ticket_promedio',  coalesce(round(avg(monto) filter (where tipo = 'mesa_cerrada')), 0),
        'cuentas_pedidas',  count(*) filter (where tipo = 'cuenta_pedida'),
        'pedidos_listos',   count(*) filter (where tipo = 'pedido_listo'),
        'cocina_prom_min',  coalesce(round(avg((detalle ->> 'minutos')::numeric) filter (where tipo = 'pedido_listo'), 1), 0)
      )
      from (
        select e.*, (select coalesce(sum((x ->> 'cantidad')::int), 0)
                     from jsonb_array_elements(coalesce(e.detalle -> 'items', '[]'::jsonb)) x) as n_items
        from public.eventos_turno e where e.turno_id = t.id
      ) ev
    ),
    'por_mozo', coalesce((
      select jsonb_agg(m order by (m ->> 'vendido')::numeric desc)
      from (
        select jsonb_build_object(
          'mozo', coalesce(p.nombre, 'Sin asignar'),
          'color', coalesce(p.color, '#57534E'),
          'mesas_cerradas', count(*) filter (where e.tipo = 'mesa_cerrada'),
          'pedidos', count(*) filter (where e.tipo = 'pedido_enviado'),
          'vendido', coalesce(sum(e.monto) filter (where e.tipo = 'pedido_enviado'), 0),
          'facturado', coalesce(sum(e.monto) filter (where e.tipo = 'mesa_cerrada'), 0)
        ) as m
        from public.eventos_turno e
        left join public.perfiles p on p.id = e.mozo_id
        where e.turno_id = t.id and e.tipo in ('mesa_cerrada', 'pedido_enviado')
        group by p.nombre, p.color
      ) s
    ), '[]'::jsonb),
    'productos', coalesce((
      select jsonb_agg(x order by (x ->> 'cantidad')::int desc)
      from (
        select jsonb_build_object('nombre', it ->> 'nombre', 'cantidad', sum((it ->> 'cantidad')::int), 'monto', sum((it ->> 'monto')::numeric)) as x
        from public.eventos_turno e, jsonb_array_elements(coalesce(e.detalle -> 'items', '[]'::jsonb)) it
        where e.turno_id = t.id and e.tipo = 'pedido_enviado'
        group by it ->> 'nombre'
        order by sum((it ->> 'cantidad')::int) desc
        limit 15
      ) s
    ), '[]'::jsonb),
    'abiertas_al_cierre', (select count(*) from public.cuentas where estado <> 'cerrada')
  ) into v;

  return v;
end $$;

revoke execute on function public.resumen_turno(uuid) from public, anon;
grant execute on function public.resumen_turno(uuid) to authenticated;

-- ---------------------------------------------------------------------
-- iniciar / finalizar turno (cocina o admin)
-- ---------------------------------------------------------------------
create or replace function public.iniciar_turno()
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_turno uuid := public._turno_activo();
begin
  if not public.es_staff() then
    raise exception 'Solo cocina o administración inician el turno' using errcode = '42501';
  end if;
  if v_turno is not null then
    return v_turno; -- ya había uno abierto: idempotente
  end if;
  insert into public.turnos (iniciado_por) values ((select auth.uid())) returning id into v_turno;
  perform public._evento('turno_iniciado');
  return v_turno;
exception when unique_violation then
  return public._turno_activo(); -- dos PCs a la vez: gana una, la otra se suma
end $$;

create or replace function public.finalizar_turno()
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  v_turno uuid := public._turno_activo();
begin
  if not public.es_staff() then
    raise exception 'Solo cocina o administración finalizan el turno' using errcode = '42501';
  end if;
  if v_turno is null then
    raise exception 'No hay un turno activo' using errcode = 'P0001';
  end if;
  perform public._evento('turno_finalizado');
  update public.turnos
     set cerrado_en = now(), cerrado_por = (select auth.uid())
   where id = v_turno;
  update public.turnos set resumen = public.resumen_turno(v_turno) where id = v_turno;
  return v_turno;
end $$;

revoke execute on function public.iniciar_turno(), public.finalizar_turno() from public, anon;
grant execute on function public.iniciar_turno(), public.finalizar_turno() to authenticated;

-- ---------------------------------------------------------------------
-- reiniciar_demo: también borra turnos y movimientos; lo puede usar el seed (service_role)
-- ---------------------------------------------------------------------
create or replace function public.reiniciar_demo()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() and (select auth.role()) is distinct from 'service_role' then
    raise exception 'Solo el administrador puede reiniciar la demo' using errcode = '42501';
  end if;
  delete from public.eventos_turno where true;
  delete from public.turnos where true;
  perform public.seed_demo();
end $$;

revoke execute on function public.reiniciar_demo() from public, anon;
grant execute on function public.reiniciar_demo() to authenticated, service_role;
