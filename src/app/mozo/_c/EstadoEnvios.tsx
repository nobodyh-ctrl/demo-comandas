"use client";

import clsx from "clsx";
import { AlertTriangle, Check, CloudOff, LoaderCircle, RotateCw, Trash2 } from "lucide-react";
import { useOnline } from "@/lib/hooks";
import { procesarCola, useCola } from "@/lib/store/cola";

/** Estado visible de cada envío: Enviando… → Enviado ✓ / Sin conexión / Error. */
export function EstadoEnvios({ cuentaId }: { cuentaId?: string }) {
  const envios = useCola((s) => s.envios);
  const actualizar = useCola((s) => s.actualizar);
  const quitar = useCola((s) => s.quitar);
  const online = useOnline();
  const lista = cuentaId ? envios.filter((e) => e.cuenta_id === cuentaId) : envios.filter((e) => e.estado !== "enviado");
  if (!lista.length) return null;

  return (
    <ul className="space-y-2" aria-live="polite">
      {lista.map((e) => {
        const items = e.items.reduce((n, i) => n + i.cantidad, 0);
        const sinRed = e.estado === "pendiente" && !online;
        return (
          <li
            key={e.client_id}
            className={clsx(
              "flex min-h-14 animate-subir items-center gap-3 rounded-lg border-2 px-3 py-2 font-bold",
              e.estado === "enviado" && "border-[#1e8a45] bg-[#cdebd5] text-[#0c4d23]",
              (e.estado === "enviando" || (e.estado === "pendiente" && online)) && "border-tinta-3 bg-white text-tinta",
              sinRed && "border-[#c27a00] bg-[#fbe3b5] text-[#6b3d00]",
              e.estado === "error" && "border-rojo bg-rojo-claro text-rojo-2",
            )}
          >
            {e.estado === "enviado" && <Check className="size-6 animate-pop" aria-hidden />}
            {(e.estado === "enviando" || (e.estado === "pendiente" && online)) && (
              <LoaderCircle className="size-6 animate-spin" aria-hidden />
            )}
            {sinRed && <CloudOff className="size-6" aria-hidden />}
            {e.estado === "error" && <AlertTriangle className="size-6" aria-hidden />}

            <span className="min-w-0 flex-1 leading-tight">
              {!cuentaId && <span className="mr-1">Mesa {e.mesa_numero} ·</span>}
              {e.estado === "enviado" && <>Enviado a cocina ✓</>}
              {(e.estado === "enviando" || (e.estado === "pendiente" && online)) && <>Enviando {items} ítems…</>}
              {sinRed && (
                <>
                  Sin conexión
                  <span className="block text-sm font-normal">Se envía solo cuando vuelva la red. No se pierde.</span>
                </>
              )}
              {e.estado === "error" && (
                <>
                  No se pudo enviar
                  <span className="block text-sm font-normal">{e.error}</span>
                </>
              )}
            </span>

            {e.estado === "error" && (
              <span className="flex gap-1">
                <button
                  type="button"
                  className="grid size-11 place-items-center rounded bg-white/70"
                  aria-label="Reintentar envío"
                  onClick={() => {
                    actualizar(e.client_id, { estado: "pendiente", error: undefined });
                    void procesarCola();
                  }}
                >
                  <RotateCw className="size-5" />
                </button>
                <button
                  type="button"
                  className="grid size-11 place-items-center rounded bg-white/70"
                  aria-label="Descartar envío"
                  onClick={() => quitar(e.client_id)}
                >
                  <Trash2 className="size-5" />
                </button>
              </span>
            )}
          </li>
        );
      })}
    </ul>
  );
}
