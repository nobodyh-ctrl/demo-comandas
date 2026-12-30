"use client";

import { useEffect } from "react";
import { desactivarPush } from "@/lib/push";
import { borrarFotoLocal } from "@/lib/store/local";
import { getSupabase } from "@/lib/supabase/client";

/** Cierra la sesión (local) y vuelve al login. También la usa el server si el perfil está inactivo. */
export default function Salir() {
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const destino = params.get("a") === "pc" ? "/login/pc" : "/login";
    // páginas cacheadas por el SW pueden tener datos del usuario: se borran al salir
    navigator.serviceWorker?.controller?.postMessage("limpiar-paginas");
    borrarFotoLocal();
    // primero desuscribir este celular (necesita la sesión para borrar la fila), después salir
    desactivarPush()
      .then(() => getSupabase().auth.signOut({ scope: "local" }))
      .finally(() => window.location.replace(destino));
  }, []);
  return (
    <main className="grid min-h-dvh place-items-center">
      <p className="font-display text-2xl uppercase tracking-wide text-tinta-2">Cerrando sesión…</p>
    </main>
  );
}
