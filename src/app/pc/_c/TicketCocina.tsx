"use client";

import clsx from "clsx";
import { ArrowRight, Check, Clock, Flame, TriangleAlert, Users, Wine } from "lucide-react";
import { DEMORA_AMBAR, DEMORA_ROJO, SIGUIENTE } from "@/lib/estados";
import { hora, minutosDesde, tiempo } from "@/lib/format";
import { useLocal } from "@/lib/store/local";
import type { Pedido } from "@/lib/types";
import { moverPedido } from "./acciones";

const ACCION: Record<string, { texto: string; clase: string; icon: typeof Check }> = {
  nuevo: { texto: "Empezar", clase: "bg-[#f0a830] text-pizarra hover:bg-[#f5b84a]", icon: Flame },
  en_preparacion: { texto: "Listo", clase: "bg-[#2fae5a] text-white hover:bg-[#38c066]", icon: Check },
  listo: { texto: "Entregado", clase: "border-2 border-tiza-3 text-tiza hover:bg-pizarra-4", icon: ArrowRight },
};

interface Props {
  pedido: Pedido;
  ahora: number;
  nuevo: boolean;
  compacto: boolean;
  levantado: boolean;
}

/** Ticket de cocina: mesa enorme, demora con color, notas resaltadas. Legible a 2 metros. */
export function TicketCocina({ pedido, ahora, nuevo, compacto, levantado }: Props) {
  const mesa = useLocal((s) => s.mesas.find((m) => m.cuenta_id === pedido.cuenta_id));
  const mozo = useLocal((s) => s.perfiles.find((p) => p.id === pedido.mozo_id));
  const productos = useLocal((s) => s.productos);
  const categorias = useLocal((s) => s.categorias);

  const listo = pedido.estado === "listo";
  const min = minutosDesde(listo ? pedido.actualizado_en : pedido.creado_en, ahora);
  const demora = listo ? "ok" : min >= DEMORA_ROJO ? "rojo" : min >= DEMORA_AMBAR ? "ambar" : "ok";
  const accion = ACCION[pedido.estado]!;
  const sig = SIGUIENTE[pedido.estado];
  const AccionIcon = accion.icon;

  const banda = { ok: listo ? "#2fae5a" : "#5d6359", ambar: "#f0a830", rojo: "#e5484d" }[demora];

  return (
    <article
      aria-label={`Mesa ${mesa?.numero ?? ""}, ${pedido.items.length} ítems, hace ${tiempo(min)}`}
      className={clsx(
        "perforado rounded-b-lg rounded-t-sm bg-pizarra-3 shadow-[0_8px_20px_-8px_rgba(0,0,0,0.6)] [--perf:var(--color-pizarra-2)]",
        nuevo && "animate-ticket-in destello",
        levantado && "rotate-2 scale-105 shadow-2xl",
      )}
    >
      <div className="h-2" style={{ background: banda }} aria-hidden />
      <header className="flex items-start gap-3 px-3 pt-2">
        <div className="leading-none">
          <span className="block font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-tiza-2">Mesa</span>
          <span className={clsx("num block font-extrabold", compacto ? "text-5xl" : "text-6xl")}>{mesa?.numero ?? "–"}</span>
        </div>
        <div className="ml-auto text-right">
          <span
            className={clsx(
              "inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-0.5 font-mono font-bold",
              compacto ? "text-lg" : "text-2xl",
              demora === "rojo" && "bg-[#e5484d] text-white",
              demora === "ambar" && "bg-[#f0a830] text-pizarra",
              demora === "ok" && "text-tiza",
            )}
          >
            <Clock className={compacto ? "size-4" : "size-5"} aria-hidden />
            {tiempo(min)}
          </span>
          <span className="mt-1 block whitespace-nowrap font-mono text-sm text-tiza-2">
            {listo ? "listo" : "entró"} {hora(listo ? pedido.actualizado_en : pedido.creado_en)}
          </span>
        </div>
      </header>

      <div className="flex items-center gap-2 px-3 pb-2 pt-1 text-[15px] text-tiza-2">
        {mozo && (
          <span className="inline-flex items-center gap-1.5 font-bold text-tiza">
            <span className="size-3 rounded-full" style={{ background: mozo.color }} aria-hidden />
            {mozo.nombre}
          </span>
        )}
        {mesa?.comensales ? (
          <span className="inline-flex items-center gap-1">
            <Users className="size-4" aria-hidden />
            {mesa.comensales}
          </span>
        ) : null}
      </div>

      <ul className="space-y-2 border-t-2 border-dashed border-pizarra-4 px-3 py-3">
        {pedido.items.map((it) => {
          const prod = productos.find((p) => p.id === it.producto_id);
          const barra = categorias.find((c) => c.id === prod?.categoria_id)?.destino === "barra";
          return (
            <li key={it.id} className="flex items-start gap-3">
              <span
                className={clsx(
                  "num grid shrink-0 place-items-center rounded-md bg-tiza font-extrabold text-pizarra",
                  compacto ? "h-9 min-w-9 text-2xl" : "h-11 min-w-11 text-3xl",
                )}
              >
                {it.cantidad}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className={clsx("font-bold leading-tight", compacto ? "text-lg" : "text-xl")}>
                  {prod?.nombre ?? "Producto"}
                  {barra && (
                    <span className="ml-2 inline-flex items-center gap-0.5 rounded bg-pizarra-4 px-1.5 py-0.5 align-middle font-mono text-[11px] font-bold uppercase tracking-wider text-tiza-2">
                      <Wine className="size-3" aria-hidden /> barra
                    </span>
                  )}
                </p>
                {it.nota && (
                  <p className="mt-1 inline-flex items-center gap-1 rounded-sm bg-resaltador px-1.5 py-0.5 text-[17px] font-bold uppercase leading-tight text-tinta">
                    <TriangleAlert className="size-4 shrink-0" aria-label="Nota" /> {it.nota}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      {pedido.nota && (
        <p className="mx-3 mb-3 rounded-sm bg-resaltador px-2 py-1 font-bold text-tinta">Nota: {pedido.nota}</p>
      )}

      {sig && (
        <div className="px-3 pb-3">
          <button
            type="button"
            onPointerDown={(e) => e.stopPropagation()}
            onClick={() => moverPedido(pedido.id, sig)}
            className={clsx(
              "flex w-full items-center justify-center gap-2 rounded-md font-display font-bold uppercase tracking-wide",
              compacto ? "h-12 text-xl" : "h-14 text-2xl",
              accion.clase,
            )}
          >
            <AccionIcon className="size-6" aria-hidden />
            {accion.texto}
          </button>
        </div>
      )}
    </article>
  );
}
