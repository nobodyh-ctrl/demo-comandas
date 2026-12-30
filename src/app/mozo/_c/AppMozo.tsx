"use client";

import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef } from "react";
import { usePerfil } from "@/components/PerfilProvider";
import { desbloquearAudio, notificar, vibrar } from "@/lib/alertas";
import { fechaCorta, hora, precio } from "@/lib/format";
import { avisar } from "@/lib/store/avisos";
import { iniciarCola } from "@/lib/store/cola";
import { useLocal } from "@/lib/store/local";
import { useMesasCerradas } from "@/lib/useMesasCerradas";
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

  // cada vez que el mozo entra a la app: avisarle qué turno está activo
  const turno = useLocal((s) => s.turno);
  const cargado = useLocal((s) => s.cargado);
  const avisado = useRef(false);
  useEffect(() => {
    if (!cargado || avisado.current) return;
    avisado.current = true;
    if (turno) avisar(`Turno activo · ${fechaCorta(turno.iniciado_en)} desde ${hora(turno.iniciado_en)}`, "ok");
    else avisar("Todavía no hay un turno activo. Avisá en cocina.", "info");
  }, [cargado, turno]);

  // mesa cerrada: al que la cerró, confirmación; a los demás, "quedó libre" (+ vibración y notificación)
  const perfil = usePerfil();
  const perfiles = useLocal((s) => s.perfiles);
  useMesasCerradas((m) => {
    if (m.mozo_id === perfil.id) {
      avisar(`Cerraste la mesa ${m.numero} · ${precio(m.total)}`, "ok");
      return;
    }
    const quien = perfiles.find((p) => p.id === m.mozo_id)?.nombre;
    avisar(`Mesa ${m.numero} quedó libre`, "info");
    vibrar(60);
    void notificar(`Mesa ${m.numero} quedó libre`, quien ? `Atendió ${quien}` : "Ya se puede ocupar", `cerrada-${m.cuenta_id}`);
  });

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
