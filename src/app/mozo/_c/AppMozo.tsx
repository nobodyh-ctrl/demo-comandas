"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";
import { desbloquearAudio } from "@/lib/alertas";
import { iniciarCola } from "@/lib/store/cola";
import { MesaDetalle } from "./MesaDetalle";
import { MisMesas } from "./MisMesas";

/**
 * Una sola ruta (/mozo) con la mesa en la URL (?mesa=...).
 * Cambiar de vista no pide nada al servidor: funciona aunque se caiga la red.
 */
export function AppMozo() {
  const params = useSearchParams();
  const mesaId = params.get("mesa");

  useEffect(() => {
    iniciarCola();
    // iOS/Android bloquean el audio hasta el primer toque
    const desbloquear = () => void desbloquearAudio();
    window.addEventListener("pointerdown", desbloquear, { once: true });
    return () => window.removeEventListener("pointerdown", desbloquear);
  }, []);

  const irAMesa = useCallback((id: string) => {
    window.history.pushState({ mesa: id }, "", `/mozo?mesa=${id}`);
    window.scrollTo(0, 0);
  }, []);

  const volver = useCallback(() => {
    const st = window.history.state as { mesa?: string } | null;
    if (st && "mesa" in st) window.history.back();
    else window.history.replaceState(null, "", "/mozo");
  }, []);

  return mesaId ? <MesaDetalle key={mesaId} mesaId={mesaId} onVolver={volver} /> : <MisMesas onMesa={irAMesa} />;
}
