-- =====================================================================
-- Comandas · sin turno activo, los mozos no pueden enviar pedidos
-- Trigger (y no solo la UI): cubre la RPC enviar_pedido, inserts directos
-- y los reintentos de la cola offline. Cocina/admin y el seed no se bloquean.
-- =====================================================================

create or replace function public.tg_pedido_requiere_turno()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is not null
     and not public.es_staff()
     and public._turno_activo() is null then
    raise exception 'No hay un turno activo: pedile a cocina que inicie el turno' using errcode = 'P0001';
  end if;
  return new;
end $$;

revoke execute on function public.tg_pedido_requiere_turno() from public, anon, authenticated;

create trigger pedidos_requiere_turno
before insert on public.pedidos
for each row execute function public.tg_pedido_requiere_turno();
