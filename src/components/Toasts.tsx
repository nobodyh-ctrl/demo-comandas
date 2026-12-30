"use client";

import clsx from "clsx";
import { AlertTriangle, Check, Info, X } from "lucide-react";
import { useAvisos } from "@/lib/store/avisos";

export function Toasts() {
  const { avisos, cerrar } = useAvisos();
  return (
    <div className="pointer-events-none fixed bottom-4 left-1/2 z-[70] flex w-[min(92vw,460px)] -translate-x-1/2 flex-col gap-2" aria-live="assertive">
      {avisos.map((a) => {
        const Icon = a.tipo === "error" ? AlertTriangle : a.tipo === "ok" ? Check : Info;
        return (
          <div
            key={a.id}
            role={a.tipo === "error" ? "alert" : "status"}
            className={clsx(
              "pointer-events-auto flex animate-subir items-center gap-3 rounded-lg px-4 py-3 font-bold shadow-xl",
              a.tipo === "error" && "bg-rojo text-white",
              a.tipo === "ok" && "bg-[#1e8a45] text-white",
              a.tipo === "info" && "bg-tinta text-papel",
            )}
          >
            <Icon className="size-5 shrink-0" aria-hidden />
            <span className="flex-1">{a.texto}</span>
            <button type="button" onClick={() => cerrar(a.id)} className="grid size-8 place-items-center" aria-label="Cerrar">
              <X className="size-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
