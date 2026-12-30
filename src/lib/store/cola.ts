"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { getSupabase } from "@/lib/supabase/client";
import { mensajeError } from "@/lib/format";

/**
 * Cola de envíos persistente (localStorage).
 * - Cada pedido lleva un client_id generado en el celular => el servidor
 *   no lo duplica aunque se reintente mil veces (idempotencia).
 * - Si no hay red, queda "pendiente" y se reintenta solo.
 */

export interface ItemEnvio {
  producto_id: string;
  cantidad: number;
  nota: string;
}

export type EstadoEnvio = "pendiente" | "enviando" | "enviado" | "error";

export interface Envio {
  client_id: string;
  cuenta_id: string;
  mesa_numero: number;
  items: ItemEnvio[];
  creado: number;
  estado: EstadoEnvio;
  intentos: number;
  error?: string;
}

interface ColaState {
  envios: Envio[];
  encolar: (e: Omit<Envio, "estado" | "intentos" | "creado">) => void;
  actualizar: (clientId: string, cambios: Partial<Envio>) => void;
  quitar: (clientId: string) => void;
}

export const useCola = create<ColaState>()(
  persist(
    (set) => ({
      envios: [],
      encolar: (e) =>
        set((s) =>
          s.envios.some((x) => x.client_id === e.client_id)
            ? s
            : { envios: [...s.envios, { ...e, estado: "pendiente", intentos: 0, creado: Date.now() }] },
        ),
      actualizar: (clientId, cambios) =>
        set((s) => ({ envios: s.envios.map((x) => (x.client_id === clientId ? { ...x, ...cambios } : x)) })),
      quitar: (clientId) => set((s) => ({ envios: s.envios.filter((x) => x.client_id !== clientId) })),
    }),
    {
      name: "comandas-cola",
      storage: createJSONStorage(() => localStorage),
      // si la app se cerró en medio de un envío, al volver lo reintenta
      onRehydrateStorage: () => (state) => {
        state?.envios.forEach((e) => {
          if (e.estado === "enviando") e.estado = "pendiente";
        });
      },
    },
  ),
);

function esErrorDeRed(e: { message?: string; code?: string; status?: number } | null): boolean {
  if (!e) return false;
  if (e.status === 0 || e.status === 401 || (e.status ?? 0) >= 500) return true;
  if (!e.code) return true; // sin código de Postgres => no llegó al servidor
  return /Failed to fetch|NetworkError|network|Load failed|JWT/i.test(e.message ?? "");
}

let procesando = false;

export async function procesarCola(): Promise<void> {
  if (procesando) return;
  procesando = true;
  try {
    const supabase = getSupabase();
    // orden de llegada; uno por vez para respetar el orden en cocina
    for (;;) {
      const siguiente = useCola.getState().envios.find((e) => e.estado === "pendiente");
      if (!siguiente) break;
      if (typeof navigator !== "undefined" && navigator.onLine === false) break;

      const { actualizar, quitar } = useCola.getState();
      actualizar(siguiente.client_id, { estado: "enviando", intentos: siguiente.intentos + 1 });

      const { error, status } = await supabase
        .rpc("enviar_pedido", {
          p_client_id: siguiente.client_id,
          p_cuenta_id: siguiente.cuenta_id,
          p_items: siguiente.items,
          p_nota: null,
        })
        .then(
          (r) => ({ error: r.error, status: r.status }),
          (e: unknown) => ({ error: { message: String(e) } as { message: string; code?: string }, status: 0 }),
        );

      if (!error) {
        actualizar(siguiente.client_id, { estado: "enviado", error: undefined });
        // se borra de la cola un rato después (para mostrar el ✓)
        setTimeout(() => quitar(siguiente.client_id), 4000);
        continue;
      }

      if (esErrorDeRed({ ...error, status })) {
        actualizar(siguiente.client_id, { estado: "pendiente" });
        break; // sin red: esperamos al próximo disparo
      }

      actualizar(siguiente.client_id, { estado: "error", error: mensajeError(error) });
    }
  } finally {
    procesando = false;
  }
}

let iniciado = false;

/** Engancha los disparadores de reintento (una sola vez por pestaña). */
export function iniciarCola() {
  if (iniciado || typeof window === "undefined") return;
  iniciado = true;
  const disparar = () => void procesarCola();
  window.addEventListener("online", disparar);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") disparar();
  });
  setInterval(() => {
    if (useCola.getState().envios.some((e) => e.estado === "pendiente")) disparar();
  }, 4000);
  disparar();
}
