-- =====================================================================
-- Comandas · seguridad: helpers de rol, triggers de integridad y RLS
-- =====================================================================

-- ---------------------------------------------------------------------
-- helpers de rol (security definer para no recursar en RLS de perfiles)
-- ---------------------------------------------------------------------
create or replace function public.mi_rol()
returns public.rol_usuario
language sql stable security definer set search_path = ''
as $$
  select p.rol from public.perfiles p
  where p.id = (select auth.uid()) and p.activo
$$;

create or replace function public.es_activo()
returns boolean
language sql stable security definer set search_path = ''
as $$ select public.mi_rol() is not null $$;

create or replace function public.es_staff()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.mi_rol() in ('cocina', 'admin'), false) $$;

create or replace function public.es_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$ select coalesce(public.mi_rol() = 'admin', false) $$;

revoke execute on function public.mi_rol(), public.es_activo(), public.es_staff(), public.es_admin() from public, anon;
grant execute on function public.mi_rol(), public.es_activo(), public.es_staff(), public.es_admin() to authenticated;

-- ---------------------------------------------------------------------
-- triggers de integridad
-- (auth.uid() es null para service_role / migraciones: esos pasan)
-- ---------------------------------------------------------------------

-- precio siempre desde la carta; nunca confiar en el cliente
create or replace function public.tg_item_precio()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_precio numeric;
  v_disp   boolean;
begin
  if tg_op = 'UPDATE' then
    new.producto_id := old.producto_id;
    new.precio_unitario := old.precio_unitario;
    return new;
  end if;

  select pr.precio, pr.disponible into v_precio, v_disp
  from public.productos pr where pr.id = new.producto_id;

  if not found then
    raise exception 'El producto ya no existe en la carta' using errcode = 'P0002';
  end if;
  if not v_disp and (select auth.uid()) is not null then
    raise exception 'Hay un producto que se acaba de quedar sin stock' using errcode = 'P0001';
  end if;

  new.precio_unitario := v_precio;
  return new;
end $$;

create trigger pedido_items_precio
before insert or update on public.pedido_items
for each row execute function public.tg_item_precio();

-- pedidos: el mozo solo puede pasar listo -> entregado; campos inmutables
create or replace function public.tg_pedido_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  new.actualizado_en := now();
  new.client_id := old.client_id;
  new.creado_en := old.creado_en;

  if (select auth.uid()) is null or public.es_staff() then
    return new;
  end if;

  new.cuenta_id := old.cuenta_id;
  new.mozo_id := old.mozo_id;

  if new.estado is distinct from old.estado
     and not (old.estado = 'listo' and new.estado = 'entregado') then
    raise exception 'Ese cambio de estado lo hace la cocina' using errcode = '42501';
  end if;
  return new;
end $$;

create trigger pedidos_guard
before update on public.pedidos
for each row execute function public.tg_pedido_guard();

-- cuentas: mozo no mueve la cuenta de mesa; una cerrada no se reabre
create or replace function public.tg_cuenta_guard()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if old.estado = 'cerrada' and new.estado <> 'cerrada' then
    raise exception 'La cuenta ya está cerrada' using errcode = 'P0001';
  end if;

  if new.estado = 'cerrada' and old.estado <> 'cerrada' then
    new.cerrada_en := now();
  end if;

  if (select auth.uid()) is not null and not public.es_staff() then
    new.mesa_id := old.mesa_id;
    new.abierta_en := old.abierta_en;
    new.mozo_id := old.mozo_id;
  end if;
  return new;
end $$;

create trigger cuentas_guard
before update on public.cuentas
for each row execute function public.tg_cuenta_guard();

-- ---------------------------------------------------------------------
-- RLS en TODAS las tablas
-- ---------------------------------------------------------------------
alter table public.perfiles     enable row level security;
alter table public.zonas        enable row level security;
alter table public.mesas        enable row level security;
alter table public.cuentas      enable row level security;
alter table public.categorias   enable row level security;
alter table public.productos    enable row level security;
alter table public.pedidos      enable row level security;
alter table public.pedido_items enable row level security;

-- anon no toca nada
revoke all on all tables in schema public from anon;

-- perfiles: todos los activos ven nombres/colores; solo admin edita
create policy perfiles_select on public.perfiles
  for select to authenticated
  using ((select public.es_activo()) or id = (select auth.uid()));
create policy perfiles_admin_write on public.perfiles
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- plano y carta: todos leen; solo admin escribe
create policy zonas_select on public.zonas
  for select to authenticated using ((select public.es_activo()));
create policy zonas_admin on public.zonas
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy mesas_select on public.mesas
  for select to authenticated using ((select public.es_activo()));
create policy mesas_admin on public.mesas
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy categorias_select on public.categorias
  for select to authenticated using ((select public.es_activo()));
create policy categorias_admin on public.categorias
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

create policy productos_select on public.productos
  for select to authenticated using ((select public.es_activo()));
create policy productos_admin on public.productos
  for all to authenticated
  using ((select public.es_admin())) with check ((select public.es_admin()));

-- cuentas: todos ven (el mozo ve todas las mesas);
-- el mozo abre/edita solo las suyas; cocina y admin todo
create policy cuentas_select on public.cuentas
  for select to authenticated using ((select public.es_activo()));
create policy cuentas_insert on public.cuentas
  for insert to authenticated
  with check (
    (select public.es_activo())
    and (mozo_id = (select auth.uid()) or (select public.es_staff()))
  );
create policy cuentas_update on public.cuentas
  for update to authenticated
  using (mozo_id = (select auth.uid()) or (select public.es_staff()))
  with check (
    (select public.es_activo())
    and (mozo_id = (select auth.uid()) or (select public.es_staff()))
  );
create policy cuentas_delete on public.cuentas
  for delete to authenticated using ((select public.es_admin()));

-- pedidos: el mozo crea/edita solo pedidos de SUS cuentas
create policy pedidos_select on public.pedidos
  for select to authenticated using ((select public.es_activo()));
create policy pedidos_insert on public.pedidos
  for insert to authenticated
  with check (
    (select public.es_activo())
    and mozo_id = (select auth.uid())
    and exists (
      select 1 from public.cuentas c
      where c.id = cuenta_id
        and c.estado <> 'cerrada'
        and (c.mozo_id = (select auth.uid()) or (select public.es_staff()))
    )
  );
create policy pedidos_update on public.pedidos
  for update to authenticated
  using (
    (select public.es_staff())
    or exists (select 1 from public.cuentas c where c.id = cuenta_id and c.mozo_id = (select auth.uid()))
  )
  with check (
    (select public.es_staff())
    or exists (select 1 from public.cuentas c where c.id = cuenta_id and c.mozo_id = (select auth.uid()))
  );
create policy pedidos_delete on public.pedidos
  for delete to authenticated using ((select public.es_admin()));

create policy pedido_items_select on public.pedido_items
  for select to authenticated using ((select public.es_activo()));
create policy pedido_items_insert on public.pedido_items
  for insert to authenticated
  with check (
    (select public.es_activo())
    and exists (
      select 1 from public.pedidos p
      join public.cuentas c on c.id = p.cuenta_id
      where p.id = pedido_id
        and p.estado = 'nuevo'
        and (c.mozo_id = (select auth.uid()) or (select public.es_staff()))
    )
  );
create policy pedido_items_update on public.pedido_items
  for update to authenticated
  using ((select public.es_staff())) with check ((select public.es_staff()));
create policy pedido_items_delete on public.pedido_items
  for delete to authenticated using ((select public.es_staff()));

-- ---------------------------------------------------------------------
-- Realtime: la PC y los celulares escuchan estos cambios
-- ---------------------------------------------------------------------
alter publication supabase_realtime add table
  public.cuentas, public.pedidos, public.pedido_items,
  public.mesas, public.zonas, public.productos, public.categorias, public.perfiles;

-- ---------------------------------------------------------------------
-- Storage: fotos de productos (lectura pública, escritura admin)
-- ---------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('productos', 'productos', true, 2097152, array['image/webp', 'image/jpeg', 'image/png'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create policy productos_fotos_admin_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'productos' and (select public.es_admin()));
create policy productos_fotos_admin_update on storage.objects
  for update to authenticated
  using (bucket_id = 'productos' and (select public.es_admin()));
create policy productos_fotos_admin_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'productos' and (select public.es_admin()));
