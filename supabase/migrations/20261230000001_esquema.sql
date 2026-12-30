-- =====================================================================
-- Comandas · esquema base
-- Tablas, tipos, índices y vista derivada del estado de mesas.
-- =====================================================================

create type public.rol_usuario as enum ('mozo', 'cocina', 'admin');
create type public.forma_mesa as enum ('redonda', 'cuadrada', 'rectangular');
create type public.estado_cuenta as enum ('abierta', 'cuenta_pedida', 'cerrada');
create type public.destino_categoria as enum ('cocina', 'barra');
create type public.estado_pedido as enum ('nuevo', 'en_preparacion', 'listo', 'entregado');

-- ---------------------------------------------------------------------
-- perfiles: 1:1 con auth.users
-- ---------------------------------------------------------------------
create table public.perfiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  nombre       text not null check (char_length(nombre) between 1 and 60),
  codigo_mozo  text unique check (codigo_mozo ~ '^[0-9]{2,6}$'),
  rol          public.rol_usuario not null default 'mozo',
  color        text not null default '#B8322A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  activo       boolean not null default true,
  creado_en    timestamptz not null default now(),
  constraint perfiles_mozo_tiene_codigo check (rol <> 'mozo' or codigo_mozo is not null)
);

-- ---------------------------------------------------------------------
-- plano
-- ---------------------------------------------------------------------
create table public.zonas (
  id      uuid primary key default gen_random_uuid(),
  nombre  text not null check (char_length(nombre) between 1 and 40),
  orden   integer not null default 0
);

create table public.mesas (
  id         uuid primary key default gen_random_uuid(),
  zona_id    uuid not null references public.zonas (id) on delete cascade,
  numero     integer not null check (numero between 1 and 999),
  forma      public.forma_mesa not null default 'cuadrada',
  capacidad  integer not null default 4 check (capacidad between 1 and 30),
  -- unidades de grilla (el plano mide 32 x 20 unidades); escala en el cliente
  x          numeric(6,2) not null default 0 check (x >= 0 and x <= 64),
  y          numeric(6,2) not null default 0 check (y >= 0 and y <= 40),
  ancho      numeric(6,2) not null default 3.5 check (ancho between 1 and 20),
  alto       numeric(6,2) not null default 3.5 check (alto between 1 and 20),
  rotacion   integer not null default 0 check (rotacion between 0 and 359),
  -- diferible: permite intercambiar números al guardar el plano en una transacción
  constraint mesas_numero_key unique (numero) deferrable initially deferred
);
create index mesas_zona_idx on public.mesas (zona_id);

-- ---------------------------------------------------------------------
-- cuentas: ocupación de una mesa
-- ---------------------------------------------------------------------
create table public.cuentas (
  id          uuid primary key default gen_random_uuid(),
  mesa_id     uuid not null references public.mesas (id) on delete cascade,
  mozo_id     uuid not null references public.perfiles (id) on delete restrict,
  comensales  integer not null check (comensales between 1 and 50),
  estado      public.estado_cuenta not null default 'abierta',
  abierta_en  timestamptz not null default now(),
  cerrada_en  timestamptz,
  nota        text check (char_length(nota) <= 500)
);
-- una sola cuenta viva por mesa: evita que dos mozos abran la misma mesa a la vez
create unique index cuentas_una_viva_por_mesa on public.cuentas (mesa_id) where estado <> 'cerrada';
create index cuentas_mozo_idx on public.cuentas (mozo_id);
create index cuentas_estado_idx on public.cuentas (estado);

-- ---------------------------------------------------------------------
-- carta
-- ---------------------------------------------------------------------
create table public.categorias (
  id       uuid primary key default gen_random_uuid(),
  nombre   text not null unique check (char_length(nombre) between 1 and 40),
  orden    integer not null default 0,
  destino  public.destino_categoria not null default 'cocina'
);

create table public.productos (
  id            uuid primary key default gen_random_uuid(),
  slug          text not null unique check (slug ~ '^[a-z0-9-]{2,60}$'),
  categoria_id  uuid not null references public.categorias (id) on delete restrict,
  nombre        text not null check (char_length(nombre) between 1 and 80),
  precio        numeric(12,2) not null check (precio >= 0),
  foto_url      text check (char_length(foto_url) <= 300),
  disponible    boolean not null default true,
  alias         text[] not null default '{}',
  veces_pedido  integer not null default 0 check (veces_pedido >= 0)
);
create index productos_categoria_idx on public.productos (categoria_id);

-- ---------------------------------------------------------------------
-- pedidos
-- ---------------------------------------------------------------------
create table public.pedidos (
  id              uuid primary key default gen_random_uuid(),
  -- generado en el celular: hace idempotente el envío (doble toque, cola offline)
  client_id       uuid not null unique,
  cuenta_id       uuid not null references public.cuentas (id) on delete cascade,
  mozo_id         uuid not null references public.perfiles (id) on delete restrict,
  estado          public.estado_pedido not null default 'nuevo',
  creado_en       timestamptz not null default now(),
  actualizado_en  timestamptz not null default now(),
  nota            text check (char_length(nota) <= 300)
);
create index pedidos_cuenta_idx on public.pedidos (cuenta_id);
create index pedidos_estado_idx on public.pedidos (estado) where estado <> 'entregado';
create index pedidos_mozo_idx on public.pedidos (mozo_id);

create table public.pedido_items (
  id               uuid primary key default gen_random_uuid(),
  pedido_id        uuid not null references public.pedidos (id) on delete cascade,
  producto_id      uuid not null references public.productos (id) on delete restrict,
  cantidad         integer not null check (cantidad between 1 and 99),
  nota             text check (char_length(nota) <= 200),
  precio_unitario  numeric(12,2) not null default 0 check (precio_unitario >= 0)
);
create index pedido_items_pedido_idx on public.pedido_items (pedido_id);
create index pedido_items_producto_idx on public.pedido_items (producto_id);

-- ---------------------------------------------------------------------
-- estado de mesa DERIVADO (no se guarda duplicado)
-- security_invoker: respeta el RLS de quien consulta
-- prioridad: pedido_listo > cuenta_pedida > en_cocina > ocupada > libre
-- ---------------------------------------------------------------------
create view public.v_mesas_estado
with (security_invoker = true) as
select
  m.id,
  m.zona_id,
  m.numero,
  m.forma,
  m.capacidad,
  m.x, m.y, m.ancho, m.alto, m.rotacion,
  c.id          as cuenta_id,
  c.mozo_id,
  c.comensales,
  c.estado      as cuenta_estado,
  c.abierta_en,
  c.nota        as cuenta_nota,
  coalesce(t.total, 0)::numeric(12,2) as total,
  coalesce(p.listos, 0)::int           as pedidos_listos,
  coalesce(p.en_cocina, 0)::int        as pedidos_en_cocina,
  case
    when c.id is null                 then 'libre'
    when coalesce(p.listos, 0) > 0    then 'pedido_listo'
    when c.estado = 'cuenta_pedida'   then 'cuenta_pedida'
    when coalesce(p.en_cocina, 0) > 0 then 'en_cocina'
    else 'ocupada'
  end as estado
from public.mesas m
left join public.cuentas c
  on c.mesa_id = m.id and c.estado <> 'cerrada'
left join lateral (
  select
    count(*) filter (where pe.estado = 'listo')                        as listos,
    count(*) filter (where pe.estado in ('nuevo', 'en_preparacion'))   as en_cocina
  from public.pedidos pe
  where pe.cuenta_id = c.id
) p on true
left join lateral (
  select sum(i.cantidad * i.precio_unitario) as total
  from public.pedido_items i
  join public.pedidos pe on pe.id = i.pedido_id
  where pe.cuenta_id = c.id
) t on true;
