"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { notificar, parpadearTitulo, sonarCuenta, sonarNuevo } from "@/lib/alertas";
import { precio } from "@/lib/format";
import { avisar } from "@/lib/store/avisos";
import { useLocal } from "@/lib/store/local";

const REPETIR_MS = 30_000;

/**
 * Detecta pedidos nuevos (por diferencia, así también funciona tras una reconexión)
 * y dispara: sonido, notificación de escritorio, título parpadeante y animación.
 * Repite el sonido cada 30 s mientras haya pedidos "nuevo" sin tomar.
 */
export function useAlertasCocina(activo: boolean) {
  const pedidos = useLocal((s) => s.pedidos);
  const mesas = useLocal((s) => s.mesas);
  const cargado = useLocal((s) => s.cargado);
  const [recientes, setRecientes] = useState<Set<string>>(new Set());
  const conocidos = useRef<Set<string> | null>(null);

  const nuevos = useMemo(() => pedidos.filter((p) => p.estado === "nuevo"), [pedidos]);

  useEffect(() => {
    if (!cargado) return;
    const ids = new Set(nuevos.map((p) => p.id));
    if (conocidos.current === null) {
      conocidos.current = ids;
      return;
    }
    const llegaron = nuevos.filter((p) => !conocidos.current!.has(p.id));
    conocidos.current = ids;
    if (!llegaron.length) return;

    setRecientes((r) => new Set([...r, ...llegaron.map((p) => p.id)]));
    setTimeout(() => {
      setRecientes((r) => {
        const s = new Set(r);
        llegaron.forEach((p) => s.delete(p.id));
        return s;
      });
    }, 4000);

    if (!activo) return;
    sonarNuevo();
    for (const p of llegaron) {
      const mesa = mesas.find((m) => m.cuenta_id === p.cuenta_id);
      const items = p.items.reduce((n, i) => n + i.cantidad, 0);
      void notificar(`Nuevo pedido — Mesa ${mesa?.numero ?? "?"}`, `${items} ítems`, `pedido-${p.id}`);
    }
  }, [nuevos, cargado, activo, mesas]);

  // título parpadeante mientras haya nuevos
  useEffect(() => {
    if (!activo) return;
    parpadearTitulo(nuevos.length ? `(${nuevos.length}) Nuevo pedido` : null);
  }, [nuevos.length, activo]);
  useEffect(() => () => parpadearTitulo(null), []);

  // recordatorio sonoro cada 30 s
  const hayNuevos = nuevos.length > 0;
  useEffect(() => {
    if (!activo || !hayNuevos) return;
    const i = setInterval(() => sonarNuevo(), REPETIR_MS);
    return () => clearInterval(i);
  }, [activo, hayNuevos]);

  // ---- "pidieron la cuenta": notificación de Windows + sonido + aviso en la app
  const perfiles = useLocal((s) => s.perfiles);
  const cuentasPedidas = useMemo(
    () => mesas.filter((m) => m.cuenta_estado === "cuenta_pedida").sort((a, b) => a.numero - b.numero),
    [mesas],
  );
  const cuentasConocidas = useRef<Set<string> | null>(null);
  useEffect(() => {
    if (!cargado) return;
    const ids = new Set(cuentasPedidas.map((m) => m.cuenta_id!));
    if (cuentasConocidas.current === null) {
      cuentasConocidas.current = ids;
      return;
    }
    const nuevas = cuentasPedidas.filter((m) => !cuentasConocidas.current!.has(m.cuenta_id!));
    cuentasConocidas.current = ids;
    if (!nuevas.length || !activo) return;
    sonarCuenta();
    for (const m of nuevas) {
      const mozo = perfiles.find((p) => p.id === m.mozo_id)?.nombre;
      const texto = `Mesa ${m.numero} pidió la cuenta`;
      const detalle = `${mozo ? `Atiende ${mozo} · ` : ""}Total ${precio(m.total)}`;
      avisar(`${texto} · ${precio(m.total)}`, "info");
      void notificar(texto, detalle, `cuenta-${m.cuenta_id}`);
    }
  }, [cuentasPedidas, cargado, activo, perfiles]);

  return { recientes, nuevos: nuevos.length, cuentasPedidas };
}
