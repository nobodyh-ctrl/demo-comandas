"use client";

import clsx from "clsx";
import { fechaCorta, hora } from "@/lib/format";
import { useLocal } from "@/lib/store/local";

/** "● Turno activo · lun 30/12 · desde 18:30" (verde) o "○ Sin turno activo" (gris). */
export function TurnoChip({ oscuro = false, compacto = false }: { oscuro?: boolean; compacto?: boolean }) {
  const turno = useLocal((s) => s.turno);
  const cargado = useLocal((s) => s.cargado);
  if (!cargado) return null;

  return (
    <span
      role="status"
      aria-label={turno ? `Turno activo desde ${fechaCorta(turno.iniciado_en)} ${hora(turno.iniciado_en)}` : "Sin turno activo"}
      className={clsx(
        "inline-flex h-8 max-w-full items-center gap-2 whitespace-nowrap rounded-full px-3 text-sm font-bold",
        turno
          ? oscuro
            ? "bg-[#0f3a1f] text-[#cff7da]"
            : "bg-[#cdebd5] text-[#0c4d23]"
          : oscuro
            ? "bg-pizarra-3 text-tiza-2"
            : "bg-papel-2 text-tinta-2",
      )}
    >
      <span className="relative flex size-2.5 shrink-0">
        {turno && <span className="absolute inline-flex size-full animate-ping rounded-full bg-[#2fae5a] opacity-60" />}
        <span className={clsx("relative inline-flex size-2.5 rounded-full", turno ? "bg-[#2fae5a]" : "border-2 border-current")} />
      </span>
      {turno ? (
        <span className="truncate">
          Turno activo
          {!compacto && <span className="font-normal"> · {fechaCorta(turno.iniciado_en)}</span>}
          <span className="font-normal"> · desde {hora(turno.iniciado_en)}</span>
        </span>
      ) : (
        "Sin turno activo"
      )}
    </span>
  );
}
