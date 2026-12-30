-- =====================================================================
-- Comandas · Web Push: suscripciones de los celulares
-- Un celular pertenece al último usuario que activó los avisos en él.
-- =====================================================================

create table public.push_suscripciones (
  id          uuid primary key default gen_random_uuid(),
  perfil_id   uuid not null references public.perfiles (id) on delete cascade,
  endpoint    text not null unique check (char_length(endpoint) <= 1000 and endpoint like 'https://%'),
  p256dh      text not null check (char_length(p256dh) between 10 and 200),
  auth        text not null check (char_length(auth) between 8 and 100),
  user_agent  text check (char_length(user_agent) <= 300),
  creado_en   timestamptz not null default now()
);
create index push_suscripciones_perfil_idx on public.push_suscripciones (perfil_id);

alter table public.push_suscripciones enable row level security;

-- cada uno ve y borra solo las suyas; el envío lo hace el servidor con la clave secreta
create policy push_select_propias on public.push_suscripciones
  for select to authenticated using (perfil_id = (select auth.uid()));
create policy push_delete_propias on public.push_suscripciones
  for delete to authenticated using (perfil_id = (select auth.uid()));

-- alta/reasignación por RPC: si el mismo celular lo usaba otro mozo, pasa a quien lo activa ahora
create or replace function public.registrar_push(
  p_endpoint text,
  p_p256dh text,
  p_auth text,
  p_user_agent text default null
)
returns void
language plpgsql security definer set search_path = ''
as $$
begin
  if (select auth.uid()) is null or not public.es_activo() then
    raise exception 'Tu sesión no es válida, volvé a entrar' using errcode = '42501';
  end if;
  insert into public.push_suscripciones (perfil_id, endpoint, p256dh, auth, user_agent)
  values ((select auth.uid()), p_endpoint, p_p256dh, p_auth, left(p_user_agent, 300))
  on conflict (endpoint) do update
    set perfil_id = excluded.perfil_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent,
        creado_en = now();
end $$;

revoke execute on function public.registrar_push(text, text, text, text) from public, anon;
grant execute on function public.registrar_push(text, text, text, text) to authenticated;
