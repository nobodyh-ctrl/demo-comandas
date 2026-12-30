"use client";

import clsx from "clsx";
import { Check, DoorOpen, Minus, Plus, Receipt } from "lucide-react";
import { useMemo, useState } from "react";
import { Confirmar } from "@/components/Confirmar";
import { ESTADO_PEDIDO } from "@/lib/estados";
import { hora, mensajeError, minutosDesde, precio, tiempo } from "@/lib/format";
import { useAhora } from "@/lib/hooks";
import { sincronizar, useLocal } from "@/lib/store/local";
import { avisarMesaCerrada } from "@/lib/push";
import { getSupabase } from "@/lib/supabase/client";
import type { EstadoPedido, MesaEstado } from "@/lib/types";

const COLOR_PEDIDO: Record<EstadoPedido, string> = {
  nuevo: "bg-[#fbe3b5] text-[#6b3d00]",
  en_preparacion: "bg-[#fbe3b5] text-[#6b3d00]",
  listo: "bg-[#cdebd5] text-[#0c4d23]",
  entregado: "bg-papel-2 text-tinta-2",
};

export function CuentaMesa({ mesa, soloLectura = false, onCerrada }: { mesa: MesaEstado; soloLectura?: boolean; onCerrada: () => void }) {
  // seleccionar el array estable y filtrar con memo: un selector que crea arrays nuevos loopea en React 19
  const todos = useLocal((s) => s.pedidos);
  const pedidos = useMemo(() => todos.filter((p) => p.cuenta_id === mesa.cuenta_id), [todos, mesa.cuenta_id]);
  const productos = useLocal((s) => s.productos);
  const ahora = useAhora();
  const [confirmarCierre, setConfirmarCierre] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pendientes = pedidos.filter((p) => p.estado !== "entregado").length;
  const nombre = (id: string) => productos.find((p) => p.id === id)?.nombre ?? "Producto";

  const actualizarCuenta = async (cambios: Record<string, unknown>) => {
    setOcupado(true);
    setError(null);
    const { error } = await getSupabase().from("cuentas").update(cambios).eq("id", mesa.cuenta_id!);
    if (error) setError(mensajeError(error));
    await sincronizar().catch(() => undefined);
    setOcupado(false);
    return !error;
  };

  return (
    <main className="flex-1 space-y-4 px-4 pb-10 pt-4">
      {/* ticket */}
      <section className="dentado bg-white px-4 pb-6 pt-4 shadow-[0_1px_0_var(--color-linea)]">
        <div className="flex items-baseline justify-between border-b-2 border-dashed border-linea pb-2 font-mono text-sm text-tinta-2">
          <span>Abierta {mesa.abierta_en ? hora(mesa.abierta_en) : ""}</span>
          <span>hace {tiempo(minutosDesde(mesa.abierta_en, ahora))}</span>
        </div>

        {pedidos.length === 0 && <p className="py-6 text-center text-tinta-2">Todavía no hay pedidos en esta mesa.</p>}

        {pedidos.map((p, i) => (
          <div key={p.id} className="border-b border-dashed border-linea py-3 last:border-b-0">
            <div className="mb-1 flex items-center justify-between">
              <span className="font-mono text-xs font-bold uppercase tracking-wider text-tinta-3">
                Pedido {i + 1} · {hora(p.creado_en)}
              </span>
              <span className={clsx("rounded-full px-2.5 py-0.5 text-xs font-bold", COLOR_PEDIDO[p.estado])}>
                {ESTADO_PEDIDO[p.estado]}
              </span>
            </div>
            <ul className="space-y-1">
              {p.items.map((it) => (
                <li key={it.id} className="flex gap-2 font-mono text-[15px]">
                  <span className="w-7 font-bold">{it.cantidad}×</span>
                  <span className="min-w-0 flex-1">
                    <span className="font-sans font-bold">{nombre(it.producto_id)}</span>
                    {it.nota && <span className="ml-1 bg-resaltador px-1 font-sans text-sm font-bold">{it.nota}</span>}
                  </span>
                  <span>{precio(it.precio_unitario * it.cantidad)}</span>
                </li>
              ))}
            </ul>
            {p.estado === "listo" && !soloLectura && (
              <button
                type="button"
                onClick={async () => {
                  setError(null);
                  const { error } = await getSupabase().from("pedidos").update({ estado: "entregado" }).eq("id", p.id);
                  if (error) setError(mensajeError(error));
                  await sincronizar().catch(() => undefined);
                }}
                className="mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-md bg-[#1e8a45] font-bold text-white"
              >
                <Check className="size-5" aria-hidden /> Lo llevé a la mesa
              </button>
            )}
          </div>
        ))}

        <div className="mt-2 flex items-baseline justify-between border-t-2 border-tinta pt-3">
          <span className="font-display text-2xl font-bold uppercase">Total</span>
          <span className="font-mono text-3xl font-bold">{precio(mesa.total)}</span>
        </div>
        {mesa.comensales ? (
          <p className="text-right font-mono text-sm text-tinta-2">
            {precio(Math.round(mesa.total / mesa.comensales))} por persona
          </p>
        ) : null}
      </section>

      {!soloLectura && (
        <>
          <section className="flex items-center justify-between rounded-lg border-2 border-linea bg-white px-4 py-2">
            <span className="font-bold">Comensales</span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={ocupado || (mesa.comensales ?? 1) <= 1}
                onClick={() => actualizarCuenta({ comensales: (mesa.comensales ?? 1) - 1 })}
                className="grid size-12 place-items-center rounded-full border-2 border-tinta disabled:opacity-40"
                aria-label="Un comensal menos"
              >
                <Minus className="size-5" />
              </button>
              <span className="num w-10 text-center text-3xl font-bold">{mesa.comensales}</span>
              <button
                type="button"
                disabled={ocupado}
                onClick={() => actualizarCuenta({ comensales: (mesa.comensales ?? 0) + 1 })}
                className="grid size-12 place-items-center rounded-full border-2 border-tinta disabled:opacity-40"
                aria-label="Un comensal más"
              >
                <Plus className="size-5" />
              </button>
            </div>
          </section>

          {error && (
            <p role="alert" className="rounded-md border-l-4 border-rojo bg-rojo-claro px-3 py-3 font-bold text-rojo-2">
              {error}
            </p>
          )}

          <div className="grid gap-3">
            {mesa.cuenta_estado === "abierta" ? (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => actualizarCuenta({ estado: "cuenta_pedida" })}
                className="flex h-16 items-center justify-center gap-2 rounded-lg border-2 border-[#8e2546] bg-[#f2d6de] font-display text-2xl font-bold uppercase tracking-wide text-[#5e1029]"
              >
                <Receipt className="size-6" aria-hidden /> Pidió la cuenta
              </button>
            ) : (
              <p className="flex h-16 items-center justify-center gap-2 rounded-lg bg-[#f2d6de] font-display text-xl font-bold uppercase text-[#5e1029]">
                <Receipt className="size-6" aria-hidden /> Cuenta pedida
              </p>
            )}
            <button
              type="button"
              disabled={ocupado}
              onClick={() => setConfirmarCierre(true)}
              className="flex h-16 items-center justify-center gap-2 rounded-lg bg-tinta font-display text-2xl font-bold uppercase tracking-wide text-papel"
            >
              <DoorOpen className="size-6" aria-hidden /> Cerrar mesa
            </button>
          </div>

          <Confirmar
            open={confirmarCierre}
            onOpenChange={setConfirmarCierre}
            titulo={`¿Cerrar la mesa ${mesa.numero}?`}
            detalle={
              <>
                <p>
                  Total cobrado: <b className="font-mono">{precio(mesa.total)}</b>. La mesa queda libre.
                </p>
                {pendientes > 0 && (
                  <p className="mt-2 font-bold text-rojo-2">
                    Ojo: hay {pendientes} pedido{pendientes > 1 ? "s" : ""} sin entregar.
                  </p>
                )}
              </>
            }
            confirmar="Cerrar mesa"
            peligro
            onConfirmar={async () => {
              const ok = await actualizarCuenta({ estado: "cerrada" });
              if (ok) avisarMesaCerrada(mesa.cuenta_id!);
              if (ok) onCerrada();
            }}
          />
        </>
      )}
    </main>
  );
}
