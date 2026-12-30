"use client";

import { createContext, useContext, useEffect } from "react";
import { iniciarSync } from "@/lib/store/local";
import type { Perfil } from "@/lib/types";

const Ctx = createContext<Perfil | null>(null);

/** Perfil validado en el server + arranque de la sincronización en tiempo real. */
export function PerfilProvider({ perfil, children }: { perfil: Perfil; children: React.ReactNode }) {
  useEffect(() => iniciarSync(), []);
  return <Ctx.Provider value={perfil}>{children}</Ctx.Provider>;
}

export function usePerfil(): Perfil {
  const p = useContext(Ctx);
  if (!p) throw new Error("usePerfil fuera de PerfilProvider");
  return p;
}
