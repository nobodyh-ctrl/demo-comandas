-- =====================================================================
-- Comandas · funciones (RPC)
-- =====================================================================

-- ---------------------------------------------------------------------
-- enviar_pedido: crea pedido + ítems en UNA transacción.
-- Idempotente por p_client_id (doble toque / reintentos de la cola offline).
-- Precio tomado de la carta (trigger), nunca del cliente.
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
begin
  if v_uid is null or public.mi_rol() is null then
    raise exception 'Tu sesión no es válida, volvé a entrar' using errcode = '42501';
  end if;

  -- ya enviado antes: devolver el mismo pedido (no duplica)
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

  -- si había pedido la cuenta y pide algo más, la mesa vuelve a "abierta"
  if v_cuenta.estado = 'cuenta_pedida' then
    update public.cuentas set estado = 'abierta' where id = p_cuenta_id;
  end if;

  return v_pedido;
end $$;

revoke execute on function public.enviar_pedido(uuid, uuid, jsonb, text) from public, anon;
grant execute on function public.enviar_pedido(uuid, uuid, jsonb, text) to authenticated;

-- ---------------------------------------------------------------------
-- guardar_plano: reemplaza zonas y mesas en una transacción (solo admin).
-- security invoker: además del chequeo explícito aplica el RLS de admin.
-- ---------------------------------------------------------------------
create or replace function public.guardar_plano(p_zonas jsonb, p_mesas jsonb)
returns void
language plpgsql security invoker set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede editar el plano' using errcode = '42501';
  end if;
  if jsonb_typeof(p_zonas) <> 'array' or jsonb_typeof(p_mesas) <> 'array' then
    raise exception 'Plano inválido' using errcode = '22023';
  end if;
  if jsonb_array_length(p_zonas) = 0 then
    raise exception 'Tiene que haber al menos una zona' using errcode = '22023';
  end if;

  if exists (
    select 1
    from public.mesas m
    join public.cuentas c on c.mesa_id = m.id and c.estado <> 'cerrada'
    where m.id not in (select (e ->> 'id')::uuid from jsonb_array_elements(p_mesas) e)
  ) then
    raise exception 'No se puede borrar una mesa que está ocupada' using errcode = 'P0001';
  end if;

  delete from public.mesas
   where id not in (select (e ->> 'id')::uuid from jsonb_array_elements(p_mesas) e);

  insert into public.zonas (id, nombre, orden)
  select (e ->> 'id')::uuid, btrim(e ->> 'nombre'), (e ->> 'orden')::int
  from jsonb_array_elements(p_zonas) e
  on conflict (id) do update set nombre = excluded.nombre, orden = excluded.orden;

  insert into public.mesas (id, zona_id, numero, forma, capacidad, x, y, ancho, alto, rotacion)
  select
    (e ->> 'id')::uuid,
    (e ->> 'zona_id')::uuid,
    (e ->> 'numero')::int,
    (e ->> 'forma')::public.forma_mesa,
    (e ->> 'capacidad')::int,
    (e ->> 'x')::numeric,
    (e ->> 'y')::numeric,
    (e ->> 'ancho')::numeric,
    (e ->> 'alto')::numeric,
    (e ->> 'rotacion')::int
  from jsonb_array_elements(p_mesas) e
  on conflict (id) do update set
    zona_id = excluded.zona_id, numero = excluded.numero, forma = excluded.forma,
    capacidad = excluded.capacidad, x = excluded.x, y = excluded.y,
    ancho = excluded.ancho, alto = excluded.alto, rotacion = excluded.rotacion;

  delete from public.zonas
   where id not in (select (e ->> 'id')::uuid from jsonb_array_elements(p_zonas) e);
end $$;

revoke execute on function public.guardar_plano(jsonb, jsonb) from public, anon;
grant execute on function public.guardar_plano(jsonb, jsonb) to authenticated;

-- ---------------------------------------------------------------------
-- seed_demo: deja el local listo para mostrar. Solo service_role
-- (el script de seed) o reiniciar_demo() pueden llamarla.
-- ---------------------------------------------------------------------
create or replace function public.seed_demo()
returns void
language plpgsql security definer set search_path = ''
as $$
declare
  z_salon   uuid := gen_random_uuid();
  z_terraza uuid := gen_random_uuid();
  m101 uuid; m102 uuid; m103 uuid;
  v_cuenta uuid;
  v_pedido uuid;
begin
  -- operación: fuera todo (cascada a pedidos e ítems)
  delete from public.cuentas where true;
  delete from public.mesas where true;
  delete from public.zonas where true;

  -- ------------------------- carta -------------------------
  insert into public.categorias (nombre, orden, destino) values
    ('Entradas',    1, 'cocina'),
    ('Principales', 2, 'cocina'),
    ('Pizzas',      3, 'cocina'),
    ('Bebidas',     4, 'barra'),
    ('Cafetería',   5, 'barra'),
    ('Postres',     6, 'cocina')
  on conflict (nombre) do update set orden = excluded.orden, destino = excluded.destino;

  create temporary table _carta (slug text, cat text, nombre text, precio numeric, alias text[], veces int)
    on commit drop;
  insert into _carta values
    -- Entradas
    ('provoleta',            'Entradas',    'Provoleta a la parrilla',              9800, array['provo','queso asado'], 64),
    ('empanada-carne',       'Entradas',    'Empanada de carne cortada a cuchillo', 2900, array['empanada','empa','carne'], 88),
    ('empanada-jyq',         'Entradas',    'Empanada de jamón y queso',            2700, array['empanada','empa','jyq','jamon'], 51),
    ('rabas',                'Entradas',    'Rabas a la romana',                    16500, array['calamar','rabas'], 23),
    ('tabla-fiambres',       'Entradas',    'Tabla de fiambres y quesos',           18900, array['picada','tabla','fiambre'], 19),
    ('papas-fritas',         'Entradas',    'Papas fritas',                         7500, array['fritas','papas'], 72),
    -- Principales
    ('milanesa-napolitana',  'Principales', 'Milanesa napolitana',                  18500, array['mila','napo','napolitana'], 97),
    ('milanesa-fritas',      'Principales', 'Milanesa con papas fritas',            15900, array['mila','milanga'], 70),
    ('bife-chorizo',         'Principales', 'Bife de chorizo',                      24900, array['bife','carne','chorizo'], 58),
    ('vacio',                'Principales', 'Vacío a la parrilla',                  22500, array['vacio','parrilla'], 34),
    ('pollo-grille',         'Principales', 'Pollo grillé con ensalada',            14900, array['pollo','grille'], 27),
    ('ravioles-tuco',        'Principales', 'Ravioles de verdura con tuco',         13800, array['ravioles','pasta','tuco'], 31),
    ('noquis-mixta',         'Principales', 'Ñoquis con salsa mixta',               12900, array['noquis','ñoquis','pasta'], 29),
    ('revuelto-gramajo',     'Principales', 'Revuelto gramajo',                     13500, array['gramajo','revuelto'], 22),
    -- Pizzas
    ('pizza-muzzarella',     'Pizzas',      'Pizza muzzarella',                     14500, array['muzza','muza','mozzarella','muzzarela'], 81),
    ('pizza-napolitana',     'Pizzas',      'Pizza napolitana',                     16200, array['napo','napolitana'], 37),
    ('fugazzeta',            'Pizzas',      'Fugazzeta rellena',                    16800, array['fugazza','fuga','cebolla'], 42),
    ('pizza-especial',       'Pizzas',      'Pizza especial (jamón y morrones)',    17500, array['especial','jamon','morron'], 25),
    ('faina',                'Pizzas',      'Fainá',                                2500, array['faina'], 39),
    -- Bebidas
    ('quilmes',              'Bebidas',     'Cerveza Quilmes 1 L',                  6500, array['birra','cerveza','porron'], 90),
    ('coca-cola',            'Bebidas',     'Coca-Cola 500 ml',                     3500, array['coca','gaseosa'], 85),
    ('agua-sin-gas',         'Bebidas',     'Agua mineral sin gas',                 2800, array['agua'], 48),
    ('agua-con-gas',         'Bebidas',     'Agua con gas',                         2800, array['soda','agua gas'], 33),
    ('malbec-copa',          'Bebidas',     'Copa de Malbec',                       5500, array['vino','tinto','malbec'], 44),
    ('fernet-coca',          'Bebidas',     'Fernet con Coca',                      7500, array['fernet','fernecito'], 52),
    ('limonada',             'Bebidas',     'Limonada con menta y jengibre',        4800, array['limonada','jugo'], 26),
    -- Cafetería
    ('cafe',                 'Cafetería',   'Café',                                 2600, array['cafe','espresso','expreso'], 66),
    ('cortado',              'Cafetería',   'Cortado',                              2800, array['cortado','cafe'], 45),
    ('cafe-con-leche',       'Cafetería',   'Café con leche',                       3200, array['cafe con leche','lagrima'], 21),
    ('submarino',            'Cafetería',   'Submarino',                            3900, array['submarino','chocolate'], 12),
    -- Postres
    ('flan-mixto',           'Postres',     'Flan mixto',                           6500, array['flan','dulce de leche'], 49),
    ('panqueque-ddl',        'Postres',     'Panqueque con dulce de leche',         6900, array['panqueque','ddl'], 30),
    ('helado',               'Postres',     'Helado (2 bochas)',                    5900, array['helado','bochas'], 28),
    ('tiramisu',             'Postres',     'Tiramisú',                             7200, array['tiramisu'], 18),
    ('vigilante',            'Postres',     'Vigilante (queso y dulce)',            5200, array['queso y dulce','postre vigilante'], 14);

  delete from public.productos where slug not in (select slug from _carta);

  insert into public.productos (slug, categoria_id, nombre, precio, alias, disponible, veces_pedido)
  select k.slug, c.id, k.nombre, k.precio, k.alias, true, k.veces
  from _carta k join public.categorias c on c.nombre = k.cat
  on conflict (slug) do update set
    categoria_id = excluded.categoria_id, nombre = excluded.nombre, precio = excluded.precio,
    alias = excluded.alias, disponible = true, veces_pedido = excluded.veces_pedido;

  delete from public.categorias
   where nombre not in ('Entradas','Principales','Pizzas','Bebidas','Cafetería','Postres');

  -- ------------------------- plano -------------------------
  -- grilla 32 x 20 unidades
  insert into public.zonas (id, nombre, orden) values
    (z_salon, 'Salón', 1),
    (z_terraza, 'Terraza', 2);

  insert into public.mesas (zona_id, numero, forma, capacidad, x, y, ancho, alto, rotacion) values
    -- fila ventana
    (z_salon,  1, 'cuadrada',    4,  1.5,  1.5,  3.5, 3.5, 0),
    (z_salon,  2, 'cuadrada',    4,  7.0,  1.5,  3.5, 3.5, 0),
    (z_salon,  3, 'cuadrada',    4, 12.5,  1.5,  3.5, 3.5, 0),
    (z_salon,  4, 'cuadrada',    4, 18.0,  1.5,  3.5, 3.5, 0),
    (z_salon,  5, 'redonda',     2, 23.5,  1.75, 3.0, 3.0, 0),
    -- centro: mesas largas
    (z_salon,  6, 'rectangular', 6,  1.5,  8.0,  6.0, 3.5, 0),
    (z_salon,  7, 'rectangular', 6,  9.5,  8.0,  6.0, 3.5, 0),
    (z_salon,  8, 'rectangular', 8, 17.5,  8.0,  8.0, 3.5, 0),
    -- fondo
    (z_salon,  9, 'redonda',     2,  1.5, 14.5,  3.0, 3.0, 0),
    (z_salon, 10, 'redonda',     2,  6.5, 14.5,  3.0, 3.0, 0),
    (z_salon, 11, 'redonda',     2, 11.5, 14.5,  3.0, 3.0, 0),
    (z_salon, 12, 'cuadrada',    4, 16.5, 14.25, 3.5, 3.5, 0),
    (z_salon, 13, 'cuadrada',    4, 22.0, 14.25, 3.5, 3.5, 0),
    -- junto a la barra
    (z_salon, 14, 'redonda',     4, 28.0,  8.25, 3.0, 3.0, 0),
    -- terraza
    (z_terraza, 21, 'redonda',     2,  2.0, 2.0, 3.0, 3.0, 0),
    (z_terraza, 22, 'redonda',     2,  8.0, 2.0, 3.0, 3.0, 0),
    (z_terraza, 23, 'redonda',     2, 14.0, 2.0, 3.0, 3.0, 0),
    (z_terraza, 24, 'cuadrada',    4,  2.0, 9.0, 3.5, 3.5, 45),
    (z_terraza, 25, 'cuadrada',    4,  9.0, 9.0, 3.5, 3.5, 45),
    (z_terraza, 26, 'rectangular', 6, 16.0, 9.0, 6.0, 3.5, 0);

  -- --------------------- mesas ocupadas ---------------------
  select id into m101 from public.perfiles where codigo_mozo = '101';
  select id into m102 from public.perfiles where codigo_mozo = '102';
  select id into m103 from public.perfiles where codigo_mozo = '103';

  if m101 is null or m102 is null or m103 is null then
    return; -- sin mozos todavía: plano vacío
  end if;

  -- Mesa 3 · 101 · 4 personas · 42 min · un pedido entregado y otro en preparación
  insert into public.cuentas (mesa_id, mozo_id, comensales, abierta_en)
  select id, m101, 4, now() - interval '42 minutes' from public.mesas where numero = 3
  returning id into v_cuenta;
  insert into public.pedidos (client_id, cuenta_id, mozo_id, estado, creado_en, actualizado_en)
  values (gen_random_uuid(), v_cuenta, m101, 'entregado', now() - interval '40 minutes', now() - interval '30 minutes')
  returning id into v_pedido;
  insert into public.pedido_items (pedido_id, producto_id, cantidad, nota)
  select v_pedido, p.id, v.q, v.n
  from (values ('provoleta', 1, null::text), ('quilmes', 2, null), ('agua-sin-gas', 1, 'sin hielo')) v(s, q, n)
  join public.productos p on p.slug = v.s;
  insert into public.pedidos (client_id, cuenta_id, mozo_id, estado, creado_en, actualizado_en)
  values (gen_random_uuid(), v_cuenta, m101, 'en_preparacion', now() - interval '12 minutes', now() - interval '9 minutes')
  returning id into v_pedido;
  insert into public.pedido_items (pedido_id, producto_id, cantidad, nota)
  select v_pedido, p.id, v.q, v.n
  from (values ('milanesa-napolitana', 2, 'una sin jamón'::text), ('bife-chorizo', 1, 'jugoso'), ('papas-fritas', 1, null)) v(s, q, n)
  join public.productos p on p.slug = v.s;

  -- Mesa 7 · 102 · 6 personas · 27 min · pedido en preparación demorado
  insert into public.cuentas (mesa_id, mozo_id, comensales, abierta_en)
  select id, m102, 6, now() - interval '27 minutes' from public.mesas where numero = 7
  returning id into v_cuenta;
  insert into public.pedidos (client_id, cuenta_id, mozo_id, estado, creado_en, actualizado_en)
  values (gen_random_uuid(), v_cuenta, m102, 'en_preparacion', now() - interval '18 minutes', now() - interval '14 minutes')
  returning id into v_pedido;
  insert into public.pedido_items (pedido_id, producto_id, cantidad, nota)
  select v_pedido, p.id, v.q, v.n
  from (values ('pizza-muzzarella', 2, null::text), ('fugazzeta', 1, 'bien cocida'), ('fernet-coca', 3, null), ('coca-cola', 2, null)) v(s, q, n)
  join public.productos p on p.slug = v.s;

  -- Mesa 10 · 101 · 2 personas · 16 min · pedido LISTO esperando
  insert into public.cuentas (mesa_id, mozo_id, comensales, abierta_en)
  select id, m101, 2, now() - interval '16 minutes' from public.mesas where numero = 10
  returning id into v_cuenta;
  insert into public.pedidos (client_id, cuenta_id, mozo_id, estado, creado_en, actualizado_en)
  values (gen_random_uuid(), v_cuenta, m101, 'listo', now() - interval '13 minutes', now() - interval '1 minute')
  returning id into v_pedido;
  insert into public.pedido_items (pedido_id, producto_id, cantidad, nota)
  select v_pedido, p.id, v.q, v.n
  from (values ('empanada-carne', 4, null::text), ('malbec-copa', 2, null)) v(s, q, n)
  join public.productos p on p.slug = v.s;

  -- Mesa 12 · 103 · 4 personas · 71 min · pidió la cuenta
  insert into public.cuentas (mesa_id, mozo_id, comensales, abierta_en, estado)
  select id, m103, 4, now() - interval '71 minutes', 'cuenta_pedida' from public.mesas where numero = 12
  returning id into v_cuenta;
  insert into public.pedidos (client_id, cuenta_id, mozo_id, estado, creado_en, actualizado_en)
  values (gen_random_uuid(), v_cuenta, m103, 'entregado', now() - interval '68 minutes', now() - interval '50 minutes')
  returning id into v_pedido;
  insert into public.pedido_items (pedido_id, producto_id, cantidad, nota)
  select v_pedido, p.id, v.q, v.n
  from (values ('vacio', 2, null::text), ('ravioles-tuco', 1, null), ('pizza-napolitana', 1, null), ('quilmes', 2, null)) v(s, q, n)
  join public.productos p on p.slug = v.s;
  insert into public.pedidos (client_id, cuenta_id, mozo_id, estado, creado_en, actualizado_en)
  values (gen_random_uuid(), v_cuenta, m103, 'entregado', now() - interval '25 minutes', now() - interval '15 minutes')
  returning id into v_pedido;
  insert into public.pedido_items (pedido_id, producto_id, cantidad, nota)
  select v_pedido, p.id, v.q, v.n
  from (values ('flan-mixto', 2, null::text), ('cafe', 3, null)) v(s, q, n)
  join public.productos p on p.slug = v.s;

  -- Mesa 22 (terraza) · 102 · 3 personas · recién sentados, sin pedido
  insert into public.cuentas (mesa_id, mozo_id, comensales, abierta_en)
  select id, m102, 3, now() - interval '4 minutes' from public.mesas where numero = 22;

  -- Mesa 1 · 103 · 2 personas · 33 min · todo entregado, comiendo
  insert into public.cuentas (mesa_id, mozo_id, comensales, abierta_en)
  select id, m103, 2, now() - interval '33 minutes' from public.mesas where numero = 1
  returning id into v_cuenta;
  insert into public.pedidos (client_id, cuenta_id, mozo_id, estado, creado_en, actualizado_en)
  values (gen_random_uuid(), v_cuenta, m103, 'entregado', now() - interval '30 minutes', now() - interval '12 minutes')
  returning id into v_pedido;
  insert into public.pedido_items (pedido_id, producto_id, cantidad, nota)
  select v_pedido, p.id, v.q, v.n
  from (values ('noquis-mixta', 1, null::text), ('pollo-grille', 1, 'sin sal'), ('agua-con-gas', 1, null)) v(s, q, n)
  join public.productos p on p.slug = v.s;
end $$;

revoke execute on function public.seed_demo() from public, anon, authenticated;
grant execute on function public.seed_demo() to service_role;

-- ---------------------------------------------------------------------
-- reiniciar_demo: botón "Reiniciar demo" (solo admin)
-- ---------------------------------------------------------------------
create or replace function public.reiniciar_demo()
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if not public.es_admin() then
    raise exception 'Solo el administrador puede reiniciar la demo' using errcode = '42501';
  end if;
  perform public.seed_demo();
end $$;

revoke execute on function public.reiniciar_demo() from public, anon;
grant execute on function public.reiniciar_demo() to authenticated;
