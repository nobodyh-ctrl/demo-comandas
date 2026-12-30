"use client";

import { mensajeError } from "@/lib/format";
import { avisarMesaCerrada } from "@/lib/push";
import { avisar } from "@/lib/store/avisos";
import { sincronizar, useLocal } from "@/lib/store/local";
import { getSupabase } from "@/lib/supabase/client";
import type { EstadoPedido } from "@/lib/types";

async function avisarMozoPorPush(pedidoId: string) {
  try {
    await fetch("/api/push/listo", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ pedidoId }),
      keepalive: true,
    });
  } catch {
    /* si falla, el mozo igual lo ve en la app (realtime) */
  }
}

/** Cola por pedido: dos toques rápidos (Empezar → Listo) llegan a la base en orden, nunca al revés. */
const enCurso = new Map<string, Promise<void>>();

/** Cambio de estado optimista: se ve al instante y se revierte si falla. Al pasar a "listo" avisa por push. */
export function moverPedido(id: string, estado: EstadoPedido): Promise<void> {
  useLocal.setState({
    pedidos: useLocal
      .getState()
      .pedidos.map((p) => (p.id === id ? { ...p, estado, actualizado_en: new Date().toISOString() } : p)),
  });
  const previa = enCurso.get(id) ?? Promise.resolve();
  const siguiente = previa.then(async () => {
    const { error } = await getSupabase().from("pedidos").update({ estado }).eq("id", id);
    if (error) {
      avisar(mensajeError(error), "error");
      return;
    }
    // notificación del sistema al celular del mozo (aunque tenga la app cerrada)
    if (estado === "listo") void avisarMozoPorPush(id);
  });
  enCurso.set(id, siguiente);
  void siguiente.finally(() => {
    if (enCurso.get(id) === siguiente) {
      enCurso.delete(id);
      void sincronizar().catch(() => undefined); // reconcilia con la base (y revierte si falló)
    }
  });
  return siguiente;
}

export async function actualizarCuenta(cuentaId: string, cambios: Record<string, unknown>): Promise<boolean> {
  const { error } = await getSupabase().from("cuentas").update(cambios).eq("id", cuentaId);
  if (error) avisar(mensajeError(error), "error");
  else if (cambios.estado === "cerrada") avisarMesaCerrada(cuentaId);
  await sincronizar().catch(() => undefined);
  return !error;
}

export async function abrirMesa(mesaId: string, mozoId: string, comensales: number): Promise<boolean> {
  const { error } = await getSupabase().from("cuentas").insert({ mesa_id: mesaId, mozo_id: mozoId, comensales });
  if (error) avisar(mensajeError(error), "error");
  await sincronizar().catch(() => undefined);
  return !error;
}
