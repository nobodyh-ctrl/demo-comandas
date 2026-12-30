"use client";

import { Bell, Check } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { usePerfil } from "@/components/PerfilProvider";
import { notificar, sonarListo, vibrar } from "@/lib/alertas";
import { mensajeError } from "@/lib/format";
import { sincronizar, useLocal } from "@/lib/store/local";
import { getSupabase } from "@/lib/supabase/client";
import type { Pedido } from "@/lib/types";

export interface AvisoListo {
  pedido: Pedido;
  mesaNumero: number;
  mesaId: string;
}

/** Pedidos listos de las mesas del mozo + alerta (sonido, vibración, notificación) cuando aparece uno nuevo. */
export function useAvisosListos(): AvisoListo[] {
  const perfil = usePerfil();
  const pedidos = useLocal((s) => s.pedidos);
  const mesas = useLocal((s) => s.mesas);
  const cargado = useLocal((s) => s.cargado);

  const avisos = useMemo(() => {
    const porCuenta = new Map(mesas.filter((m) => m.cuenta_id).map((m) => [m.cuenta_id!, m]));
    return pedidos
      .filter((p) => p.estado === "listo")
      .map((p) => ({ p, m: porCuenta.get(p.cuenta_id) }))
      .filter(({ p, m }) => m && (m.mozo_id === perfil.id || p.mozo_id === perfil.id))
      .map(({ p, m }) => ({ pedido: p, mesaNumero: m!.numero, mesaId: m!.id }))
      .sort((a, b) => a.pedido.actualizado_en.localeCompare(b.pedido.actualizado_en));
  }, [pedidos, mesas, perfil.id]);

  const conocidos = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (!cargado) return;
    const ids = new Set(avisos.map((a) => a.pedido.id));
    if (conocidos.current === null) {
      conocidos.current = ids;
      return;
    }
    const nuevos = avisos.filter((a) => !conocidos.current!.has(a.pedido.id));
    conocidos.current = ids;
    if (nuevos.length) {
      sonarListo();
      vibrar([200, 100, 200, 100, 300]);
      for (const n of nuevos) {
        void notificar(`Pedido listo — Mesa ${n.mesaNumero}`, "Pasá a buscarlo por la cocina.", `listo-${n.pedido.id}`);
      }
    }
  }, [avisos, cargado]);

  return avisos;
}

export function BannersListos({
  avisos,
  onMesa,
  compacto = false,
}: {
  avisos: AvisoListo[];
  onMesa?: (id: string) => void;
  compacto?: boolean;
}) {
  const productos = useLocal((s) => s.productos);
  const [error, setError] = useState<string | null>(null);
  const [marcando, setMarcando] = useState<string | null>(null);

  if (!avisos.length) return null;

  const entregar = async (id: string) => {
    setMarcando(id);
    setError(null);
    const { error } = await getSupabase().from("pedidos").update({ estado: "entregado" }).eq("id", id);
    if (error) setError(mensajeError(error));
    await sincronizar().catch(() => undefined);
    setMarcando(null);
  };

  return (
    <section aria-label="Pedidos listos" aria-live="assertive" className="space-y-2">
      {avisos.map(({ pedido, mesaNumero, mesaId }) => {
        const resumen = pedido.items
          .map((i) => `${i.cantidad}× ${productos.find((p) => p.id === i.producto_id)?.nombre ?? "…"}`)
          .join(" · ");
        if (compacto) {
          return (
            <div
              key={pedido.id}
              className="est-listo flex h-12 animate-subir items-center gap-2 overflow-hidden rounded-lg border-2 pl-3"
              style={{ background: "var(--fondo)", borderColor: "var(--borde)", color: "var(--texto)" }}
            >
              <Bell className="campana size-5 shrink-0" aria-hidden />
              <span className="flex-1 truncate font-display text-lg font-bold uppercase">Listo — Mesa {mesaNumero}</span>
              <button
                type="button"
                onClick={() => entregar(pedido.id)}
                disabled={marcando === pedido.id}
                className="flex h-full items-center gap-1 bg-[var(--borde)] px-3 text-sm font-bold text-white disabled:opacity-60"
              >
                <Check className="size-4" aria-hidden /> Entregado
              </button>
            </div>
          );
        }
        return (
          <div
            key={pedido.id}
            className="est-listo anillo-listo flex animate-subir items-stretch overflow-hidden rounded-lg border-2"
            style={{ background: "var(--fondo)", borderColor: "var(--borde)", color: "var(--texto)" }}
          >
            <button
              type="button"
              onClick={() => onMesa?.(mesaId)}
              className="flex min-w-0 flex-1 items-center gap-3 p-3 text-left"
            >
              <Bell className="campana size-7 shrink-0" aria-hidden />
              <span className="min-w-0">
                <span className="block font-display text-2xl font-bold uppercase leading-tight">Pedido listo — Mesa {mesaNumero}</span>
                <span className="block truncate text-sm">{resumen}</span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => entregar(pedido.id)}
              disabled={marcando === pedido.id}
              className="flex w-24 shrink-0 flex-col items-center justify-center gap-0.5 border-l-2 border-[var(--borde)] bg-[var(--borde)] font-bold text-white disabled:opacity-60"
            >
              <Check className="size-6" aria-hidden />
              <span className="text-sm">Entregado</span>
            </button>
          </div>
        );
      })}
      {error && (
        <p role="alert" className="rounded bg-rojo-claro px-3 py-2 font-bold text-rojo-2">
          {error}
        </p>
      )}
    </section>
  );
}
