"use client";

import clsx from "clsx";
import { useLocal } from "@/lib/store/local";
import { useOnline } from "@/lib/hooks";

export function IndicadorConexion({ oscuro = false, compacto = false }: { oscuro?: boolean; compacto?: boolean }) {
  const conexion = useLocal((s) => s.conexion);
  const online = useOnline();
  const vivo = online && conexion === "en_vivo";
  const texto = !online ? "Sin conexión" : conexion === "en_vivo" ? "En vivo" : conexion === "conectando" ? "Conectando…" : "Reconectando…";

  return (
    <span
      role="status"
      aria-live="polite"
      className={clsx(
        "inline-flex h-8 items-center gap-2 rounded-full px-3 text-sm font-bold",
        vivo
          ? oscuro
            ? "bg-[#0f3a1f] text-[#9ff0b9]"
            : "bg-[#cdebd5] text-[#0c4d23]"
          : oscuro
            ? "bg-[#3d2b0c] text-[#ffd58a]"
            : "bg-[#fbe3b5] text-[#6b3d00]",
      )}
    >
      <span className="relative flex size-2.5">
        {vivo && <span className="absolute inline-flex size-full animate-ping rounded-full bg-current opacity-60" />}
        <span className="relative inline-flex size-2.5 rounded-full bg-current" />
      </span>
      {compacto ? <span className="sr-only">{texto}</span> : texto}
    </span>
  );
}
