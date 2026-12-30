"use client";

import clsx from "clsx";
import { useEffect, useState } from "react";
import { MesaPlano } from "@/components/plano/MesaPlano";
import { Plano } from "@/components/plano/Plano";
import { ESTADO_MESA, ORDEN_ESTADOS } from "@/lib/estados";
import { iniciales, minutosDesde, precio, tiempo } from "@/lib/format";
import { useAhora } from "@/lib/hooks";
import { useLocal } from "@/lib/store/local";
import type { MesaEstado, Perfil } from "@/lib/types";
import { MesaPanel } from "./MesaPanel";

export function PlanoVivo() {
  const { zonas, mesas, perfiles, cargado } = useLocal();
  const ahora = useAhora(20_000);
  const [zonaId, setZonaId] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState<string | null>(null);

  useEffect(() => {
    if (!zonaId && zonas[0]) setZonaId(zonas[0].id);
    if (zonaId && zonas.length && !zonas.some((z) => z.id === zonaId)) setZonaId(zonas[0]!.id);
  }, [zonas, zonaId]);

  const enZona = mesas.filter((m) => m.zona_id === zonaId);

  return (
    <section aria-label="Plano del salón" className="flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-center gap-3">
        <div role="tablist" aria-label="Zonas" className="flex gap-1">
          {zonas.map((z) => {
            const ocupadas = mesas.filter((m) => m.zona_id === z.id && m.cuenta_id).length;
            const total = mesas.filter((m) => m.zona_id === z.id).length;
            return (
              <button
                key={z.id}
                role="tab"
                aria-selected={z.id === zonaId}
                onClick={() => setZonaId(z.id)}
                className={clsx(
                  "flex h-11 items-center gap-2 rounded-t-lg border-b-4 px-4 font-display text-xl font-bold uppercase tracking-wide",
                  z.id === zonaId ? "border-[#e8a317] bg-pizarra-3 text-tiza" : "border-transparent text-tiza-3 hover:text-tiza",
                )}
              >
                {z.nombre}
                <span className="font-mono text-sm text-tiza-2">
                  {ocupadas}/{total}
                </span>
              </button>
            );
          })}
        </div>
        <ul className="ml-auto flex flex-wrap gap-x-4 gap-y-1 text-sm" aria-label="Referencias">
          {ORDEN_ESTADOS.map((e) => {
            const info = ESTADO_MESA[e];
            const Icon = info.icon;
            return (
              <li key={e} className={clsx(info.clase, "flex items-center gap-1.5 font-bold")} style={{ color: "var(--acento)" }}>
                <span
                  className={clsx("size-3.5 rounded-sm border-2", e === "libre" && "border-dashed")}
                  style={{ background: "var(--fondo)", borderColor: "var(--borde)" }}
                  aria-hidden
                />
                <Icon className="size-4" aria-hidden />
                {info.corto}
              </li>
            );
          })}
        </ul>
      </div>

      {/* celular: el mapa no entra legible → grilla de tarjetas (como en la app del mozo) */}
      <ul className="grid grid-cols-3 gap-2 min-[480px]:grid-cols-4 md:hidden" aria-label="Mesas">
        {enZona
          .slice()
          .sort((a, b) => a.numero - b.numero)
          .map((m) => (
            <li key={m.id}>
              <TarjetaMesa mesa={m} ahora={ahora} mozo={perfiles.find((p) => p.id === m.mozo_id)} onClick={() => setSeleccion(m.id)} />
            </li>
          ))}
      </ul>

      {/* tablet/PC: plano; en PC ocupa todo el alto disponible */}
      <div className="hidden aspect-[32/20] w-full md:flex lg:aspect-auto lg:min-h-0 lg:flex-1">
        {!cargado ? (
          <div className="size-full animate-pulse rounded-xl bg-pizarra-2" />
        ) : (
          <Plano llenar className="h-full">
            {(u) =>
              enZona.map((m) => (
                <MesaPlano
                  key={m.id}
                  mesa={m}
                  u={u}
                  ahora={ahora}
                  mozo={perfiles.find((p) => p.id === m.mozo_id)}
                  seleccionada={seleccion === m.id}
                  onClick={() => setSeleccion(m.id)}
                />
              ))
            }
          </Plano>
        )}
      </div>

      <MesaPanel mesaId={seleccion} onClose={() => setSeleccion(null)} />
    </section>
  );
}

/** Tarjeta de mesa para celular: estado por color + ícono + texto, comensales, mozo, tiempo y total. */
function TarjetaMesa({ mesa, mozo, ahora, onClick }: { mesa: MesaEstado; mozo?: Perfil; ahora: number; onClick: () => void }) {
  const info = ESTADO_MESA[mesa.estado];
  const Icon = info.icon;
  const libre = mesa.estado === "libre";
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Mesa ${mesa.numero}, ${info.label}${mozo ? `, ${mozo.nombre}` : ""}${libre ? "" : `, total ${precio(mesa.total)}`}`}
      className={clsx(
        info.clase,
        "relative flex aspect-square w-full flex-col rounded-lg border-2 p-2 text-left",
        libre && "border-dashed",
        mesa.estado === "pedido_listo" && "anillo-listo",
      )}
      style={{ background: "var(--fondo)", borderColor: "var(--borde)", color: "var(--texto)" }}
    >
      <span className="num text-3xl font-bold leading-none">{mesa.numero}</span>
      {mozo && !libre && (
        <span
          className="absolute right-1.5 top-1.5 grid size-6 place-items-center rounded-full font-display text-[11px] font-bold text-white"
          style={{ backgroundColor: mozo.color }}
          aria-hidden
        >
          {iniciales(mozo.nombre)}
        </span>
      )}
      <span className="mt-auto flex items-center gap-1 text-xs font-bold" style={{ color: "var(--acento)" }}>
        <Icon className={clsx("size-3.5 shrink-0", mesa.estado === "pedido_listo" && "campana")} aria-hidden />
        <span className="truncate">{info.corto}</span>
      </span>
      {libre ? (
        <span className="text-xs opacity-80">{mesa.capacidad} lugares</span>
      ) : (
        <span className="truncate font-mono text-[11px] font-bold">
          {mesa.comensales}p · {tiempo(minutosDesde(mesa.abierta_en, ahora))}
        </span>
      )}
      {!libre && <span className="truncate font-mono text-[11px] font-bold opacity-90">{precio(mesa.total)}</span>}
    </button>
  );
}
