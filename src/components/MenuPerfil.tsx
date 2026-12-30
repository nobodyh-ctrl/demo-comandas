"use client";

import clsx from "clsx";
import { LogOut, UserRound } from "lucide-react";
import { useState } from "react";
import { Confirmar } from "@/components/Confirmar";
import { Sheet } from "@/components/Sheet";
import { iniciales } from "@/lib/format";
import { useCola } from "@/lib/store/cola";
import type { Perfil } from "@/lib/types";

export function AvatarMozo({ perfil, size = "md" }: { perfil: Pick<Perfil, "nombre" | "color">; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={clsx(
        "inline-grid shrink-0 place-items-center rounded-full font-display font-bold text-white ring-2 ring-white/80",
        size === "sm" && "size-6 text-[11px]",
        size === "md" && "size-9 text-sm",
        size === "lg" && "size-14 text-xl",
      )}
      style={{ backgroundColor: perfil.color }}
      aria-hidden
    >
      {iniciales(perfil.nombre)}
    </span>
  );
}

export function MenuPerfil({ perfil, oscuro = false }: { perfil: Perfil; oscuro?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [confirmar, setConfirmar] = useState(false);
  const pendientes = useCola((s) => s.envios.filter((e) => e.estado === "pendiente" || e.estado === "enviando").length);

  const salir = () => {
    window.location.replace(perfil.rol === "mozo" ? "/salir" : "/salir?a=pc");
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setAbierto(true)}
        className={clsx(
          "flex min-h-12 items-center gap-2 rounded-full py-1 pl-1 pr-3 font-bold",
          oscuro ? "bg-pizarra-3 text-tiza hover:bg-pizarra-4" : "bg-papel-2 text-tinta",
        )}
        aria-label={`Menú de ${perfil.nombre}`}
      >
        <AvatarMozo perfil={perfil} />
        <span className="max-w-28 truncate">{perfil.nombre.split(" ")[0]}</span>
      </button>

      <Sheet
        open={abierto}
        onOpenChange={setAbierto}
        oscuro={oscuro}
        lado={oscuro ? "derecha" : "abajo"}
        titulo={<span className="font-display text-2xl font-bold uppercase tracking-wide">Mi perfil</span>}
      >
        <div className="flex items-center gap-4 pb-6">
          <AvatarMozo perfil={perfil} size="lg" />
          <div>
            <p className="text-xl font-bold">{perfil.nombre}</p>
            <p className={oscuro ? "text-tiza-2" : "text-tinta-2"}>
              <UserRound className="mr-1 inline size-4 align-[-2px]" aria-hidden />
              {perfil.rol === "mozo" ? `Mozo · código ${perfil.codigo_mozo}` : perfil.rol === "admin" ? "Administración" : "Cocina"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setConfirmar(true)}
          className="mb-6 flex h-14 w-full items-center justify-center gap-2 rounded-md border-2 border-rojo font-bold text-rojo"
        >
          <LogOut className="size-5" aria-hidden /> Cerrar sesión
        </button>
      </Sheet>

      <Confirmar
        open={confirmar}
        onOpenChange={setConfirmar}
        oscuro={oscuro}
        titulo="¿Cerrar sesión?"
        detalle={
          pendientes > 0 ? (
            <p>
              <b>Ojo:</b> tenés {pendientes} pedido{pendientes > 1 ? "s" : ""} esperando conexión. Si salís, quedan guardados en este
              celular y se envían cuando vuelvas a entrar.
            </p>
          ) : (
            <p>Vas a tener que volver a poner tu código y contraseña.</p>
          )
        }
        confirmar="Cerrar sesión"
        peligro
        onConfirmar={salir}
      />
    </>
  );
}
