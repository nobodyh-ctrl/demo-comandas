"use client";

import clsx from "clsx";
import { Users } from "lucide-react";
import { ESTADO_MESA } from "@/lib/estados";
import { iniciales, minutosDesde, precio, tiempo } from "@/lib/format";
import type { MesaEstado, Perfil } from "@/lib/types";

interface Props {
  mesa: MesaEstado;
  u: number;
  mozo?: Perfil;
  ahora: number;
  seleccionada?: boolean;
  onClick?: () => void;
}

/** Mesa en el plano en vivo: forma, número, estado (color + ícono + texto), comensales, mozo, tiempo y total. */
export function MesaPlano({ mesa, u, mozo, ahora, seleccionada, onClick }: Props) {
  const info = ESTADO_MESA[mesa.estado];
  const Icon = info.icon;
  const w = mesa.ancho * u;
  const h = mesa.alto * u;
  const lado = Math.min(w, h);
  const libre = mesa.estado === "libre";
  const fNum = Math.max(16, lado * 0.34);
  const fChico = Math.min(15, Math.max(9, lado * 0.125));
  const amplia = lado >= 78;
  const min = minutosDesde(mesa.abierta_en, ahora);

  const etiqueta = libre
    ? `Mesa ${mesa.numero}, libre, ${mesa.capacidad} lugares`
    : `Mesa ${mesa.numero}, ${info.label}, ${mesa.comensales} comensales, ${mozo?.nombre ?? ""}, hace ${tiempo(min)}, total ${precio(mesa.total)}`;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      aria-pressed={seleccionada}
      className={clsx(
        info.clase,
        "absolute border-2 transition-[box-shadow,transform] hover:z-10 hover:scale-[1.03] focus-visible:z-10",
        mesa.forma === "redonda" ? "rounded-full" : "rounded-lg",
        libre && "border-dashed",
        mesa.estado === "pedido_listo" && "anillo-listo",
        seleccionada && "z-10 ring-4 ring-[#e8a317] ring-offset-2 ring-offset-pizarra-2",
      )}
      style={{
        left: mesa.x * u,
        top: mesa.y * u,
        width: w,
        height: h,
        transform: `rotate(${mesa.rotacion}deg)`,
        background: "var(--fondo)",
        borderColor: "var(--borde)",
        color: "var(--texto)",
      }}
    >
      <span
        className="flex size-full flex-col items-center justify-center leading-none"
        style={{ transform: `rotate(${-mesa.rotacion}deg)`, gap: lado * 0.03 }}
      >
        <span className="num font-bold" style={{ fontSize: fNum }}>
          {mesa.numero}
        </span>

        <span className="flex items-center gap-1 font-bold" style={{ fontSize: fChico, color: "var(--acento)" }}>
          <Icon className={clsx(mesa.estado === "pedido_listo" && "campana")} style={{ width: fChico + 2, height: fChico + 2 }} aria-hidden />
          {libre ? `${mesa.capacidad}` : amplia || w > h * 1.4 ? info.corto : null}
        </span>

        {!libre && (
          <span className="flex items-center gap-1 whitespace-nowrap font-mono font-bold" style={{ fontSize: fChico }}>
            <Users style={{ width: fChico, height: fChico }} aria-hidden />
            {mesa.comensales}
            <span className="opacity-70">·</span>
            {tiempo(min)}
          </span>
        )}
        {!libre && (amplia || w > h * 1.4) && (
          <span className="font-mono font-bold opacity-90" style={{ fontSize: fChico }}>
            {precio(mesa.total)}
          </span>
        )}
      </span>

      {mozo && !libre && (
        <span
          className="absolute grid place-items-center rounded-full font-display font-bold text-white ring-2 ring-pizarra"
          style={{
            backgroundColor: mozo.color,
            width: Math.max(20, lado * 0.26),
            height: Math.max(20, lado * 0.26),
            fontSize: Math.max(10, lado * 0.11),
            right: mesa.forma === "redonda" ? lado * 0.02 : -6,
            top: mesa.forma === "redonda" ? lado * 0.02 : -6,
            transform: `rotate(${-mesa.rotacion}deg)`,
          }}
          title={mozo.nombre}
          aria-hidden
        >
          {iniciales(mozo.nombre)}
        </span>
      )}
    </button>
  );
}
