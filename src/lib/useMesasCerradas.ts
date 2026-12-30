"use client";

import { useEffect, useRef } from "react";
import { useLocal } from "@/lib/store/local";
import type { MesaEstado } from "@/lib/types";

/**
 * Detecta en tiempo real las mesas que se acaban de cerrar (su cuenta desaparece y la mesa
 * sigue existiendo y libre). Llama `alCerrar` con la mesa tal como estaba antes del cierre
 * (número, total, mozo). Ignora cambios masivos (reinicio de demo, edición del plano).
 */
export function useMesasCerradas(alCerrar: (mesa: MesaEstado) => void) {
  const mesas = useLocal((s) => s.mesas);
  const cargado = useLocal((s) => s.cargado);
  const previas = useRef<Map<string, MesaEstado> | null>(null);
  const cb = useRef(alCerrar);
  useEffect(() => {
    cb.current = alCerrar;
  });

  useEffect(() => {
    if (!cargado) return;
    const actuales = new Map(mesas.filter((m) => m.cuenta_id).map((m) => [m.cuenta_id!, m]));
    if (previas.current) {
      const cerradas = [...previas.current]
        .filter(([cid, m]) => !actuales.has(cid) && mesas.some((x) => x.id === m.id && !x.cuenta_id))
        .map(([, m]) => m);
      if (cerradas.length > 0 && cerradas.length <= 3) cerradas.forEach((m) => cb.current(m));
    }
    previas.current = actuales;
  }, [mesas, cargado]);
}
