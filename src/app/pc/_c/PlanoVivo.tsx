"use client";

import clsx from "clsx";
import { useEffect, useState } from "react";
import { MesaPlano } from "@/components/plano/MesaPlano";
import { Plano } from "@/components/plano/Plano";
import { ESTADO_MESA, ORDEN_ESTADOS } from "@/lib/estados";
import { useAhora } from "@/lib/hooks";
import { useLocal } from "@/lib/store/local";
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
    <section aria-label="Plano del salón" className="flex min-h-0 flex-col gap-3 overflow-auto">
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

      <div className="mx-auto w-full" style={{ maxWidth: "calc((100dvh - 150px) * 1.6)" }}>
        {!cargado ? (
          <div className="aspect-[32/20] w-full animate-pulse rounded-xl bg-pizarra-2" />
        ) : (
          <Plano>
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
