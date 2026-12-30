"use client";

import { create } from "zustand";
import { getSupabase } from "@/lib/supabase/client";
import type { Categoria, MesaEstado, Pedido, Perfil, Producto, Turno, Zona } from "@/lib/types";

export type Conexion = "conectando" | "en_vivo" | "reconectando";

interface LocalState {
  cargado: boolean;
  conexion: Conexion;
  zonas: Zona[];
  mesas: MesaEstado[];
  perfiles: Perfil[];
  categorias: Categoria[];
  productos: Producto[];
  /** pedidos de todas las cuentas vivas (incluye entregados, para la cuenta) */
  pedidos: Pedido[];
  /** turno abierto (null = no hay turno activo) */
  turno: Turno | null;
  ultimaSync: number;
  error: string | null;
}

export const useLocal = create<LocalState>(() => ({
  cargado: false,
  conexion: "conectando",
  zonas: [],
  mesas: [],
  perfiles: [],
  categorias: [],
  productos: [],
  pedidos: [],
  turno: null,
  ultimaSync: 0,
  error: null,
}));

const num = (v: unknown) => (v == null ? 0 : Number(v));

let secuencia = 0;

/** Trae todo el estado del local. Barato: un local tiene decenas de filas. */
export async function sincronizar(): Promise<void> {
  const supabase = getSupabase();
  const mia = ++secuencia;

  const [zonas, mesas, perfiles, categorias, productos, pedidos, turno] = await Promise.all([
    supabase.from("zonas").select("id, nombre, orden").order("orden"),
    supabase.from("v_mesas_estado").select("*").order("numero"),
    supabase.from("perfiles").select("id, nombre, codigo_mozo, rol, color, activo").order("codigo_mozo"),
    supabase.from("categorias").select("id, nombre, orden, destino").order("orden"),
    supabase
      .from("productos")
      .select("id, slug, categoria_id, nombre, precio, foto_url, disponible, alias, veces_pedido")
      .order("nombre"),
    supabase
      .from("pedidos")
      .select(
        "id, client_id, cuenta_id, mozo_id, estado, creado_en, actualizado_en, nota, items:pedido_items(id, pedido_id, producto_id, cantidad, nota, precio_unitario), cuentas!inner(estado)",
      )
      .neq("cuentas.estado", "cerrada")
      .order("creado_en"),
    supabase.from("turnos").select("id, iniciado_en, iniciado_por, cerrado_en").is("cerrado_en", null).maybeSingle(),
  ]);

  if (mia !== secuencia) return; // llegó una respuesta más nueva

  const err =
    zonas.error ?? mesas.error ?? perfiles.error ?? categorias.error ?? productos.error ?? pedidos.error ?? turno.error;
  if (err) {
    useLocal.setState({ error: err.message });
    throw err;
  }

  type PedidoCrudo = Omit<Pedido, "items"> & { items: Pedido["items"] | null; cuentas?: unknown };

  const datos = {
    ultimaSync: Date.now(),
    turno: (turno.data ?? null) as Turno | null,
    zonas: (zonas.data ?? []) as Zona[],
    mesas: ((mesas.data ?? []) as MesaEstado[]).map((m) => ({
      ...m,
      x: num(m.x),
      y: num(m.y),
      ancho: num(m.ancho),
      alto: num(m.alto),
      total: num(m.total),
    })),
    perfiles: (perfiles.data ?? []) as Perfil[],
    categorias: (categorias.data ?? []) as Categoria[],
    productos: ((productos.data ?? []) as Producto[]).map((p) => ({ ...p, precio: num(p.precio) })),
    pedidos: ((pedidos.data ?? []) as unknown as PedidoCrudo[]).map(({ cuentas: _c, ...p }) => {
      void _c;
      return {
        ...p,
        items: (p.items ?? []).map((i) => ({ ...i, precio_unitario: num(i.precio_unitario) })),
      };
    }),
  };

  useLocal.setState({ ...datos, cargado: true, error: null });
  guardarFoto(datos);
}

/* --------- última foto en el dispositivo: la app abre aunque no haya red --------- */

const FOTO = "comandas-foto-local";

function guardarFoto(datos: object) {
  try {
    localStorage.setItem(FOTO, JSON.stringify(datos));
  } catch {
    /* sin espacio o modo privado: no es crítico */
  }
}

function restaurarFoto() {
  if (useLocal.getState().cargado) return;
  try {
    const raw = localStorage.getItem(FOTO);
    if (raw) useLocal.setState({ ...(JSON.parse(raw) as Partial<LocalState>), cargado: true });
  } catch {
    /* foto corrupta: se ignora */
  }
}

/** Al cerrar sesión: no dejar datos del local en el dispositivo. */
export function borrarFotoLocal() {
  try {
    localStorage.removeItem(FOTO);
  } catch {}
}

/* ------------------------------------------------------------------ */
/* Realtime: un canal, cualquier cambio => resincronizar (con debounce) */
/* ------------------------------------------------------------------ */

const TABLAS = ["cuentas", "pedidos", "pedido_items", "mesas", "zonas", "productos", "categorias", "perfiles", "turnos"];

let refs = 0;
let detener: (() => void) | null = null;

export function iniciarSync(): () => void {
  refs++;
  if (!detener) detener = arrancar();
  return () => {
    refs--;
    if (refs === 0 && detener) {
      detener();
      detener = null;
    }
  };
}

function arrancar(): () => void {
  const supabase = getSupabase();
  let timer: ReturnType<typeof setTimeout> | null = null;
  let primeraVez = true;
  let vivo = true;

  const pedir = (ms = 120) => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      sincronizar().catch(() => {
        /* el indicador de conexión ya lo refleja; reintenta en el próximo ciclo */
      });
    }, ms);
  };

  let canal: ReturnType<typeof supabase.channel> | null = null;

  (async () => {
    // asegurar que el socket viaje con el JWT del usuario (si no, RLS no deja pasar eventos)
    const { data } = await supabase.auth.getSession();
    if (data.session) await supabase.realtime.setAuth(data.session.access_token);
    if (!vivo) return;

    canal = supabase.channel("local");
    for (const table of TABLAS) {
      canal.on("postgres_changes", { event: "*", schema: "public", table }, () => pedir());
    }
    canal.subscribe((status) => {
      if (status === "SUBSCRIBED") {
        useLocal.setState({ conexion: "en_vivo" });
        // al (re)conectar resincronizamos todo por si se perdió un evento
        pedir(primeraVez ? 0 : 50);
        primeraVez = false;
      } else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") {
        useLocal.setState({ conexion: "reconectando" });
      }
    });
  })();

  // mostrar al instante lo último conocido y pedir datos frescos sin esperar al socket
  restaurarFoto();
  pedir(0);

  const { data: authSub } = supabase.auth.onAuthStateChange((_e, session) => {
    if (session) void supabase.realtime.setAuth(session.access_token);
  });

  const onOnline = () => pedir(0);
  const onOffline = () => useLocal.setState({ conexion: "reconectando" });
  const onVisible = () => {
    if (document.visibilityState === "visible") pedir(0);
  };
  window.addEventListener("online", onOnline);
  window.addEventListener("offline", onOffline);
  document.addEventListener("visibilitychange", onVisible);

  // red de seguridad: resincroniza cada 30 s aunque no lleguen eventos
  const poll = setInterval(() => pedir(0), 30_000);

  return () => {
    vivo = false;
    if (timer) clearTimeout(timer);
    clearInterval(poll);
    authSub.subscription.unsubscribe();
    window.removeEventListener("online", onOnline);
    window.removeEventListener("offline", onOffline);
    document.removeEventListener("visibilitychange", onVisible);
    if (canal) void supabase.removeChannel(canal);
  };
}
