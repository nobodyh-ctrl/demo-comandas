"use client";

import clsx from "clsx";
import { ChefHat, Columns2, History, LayoutGrid, LoaderCircle, PencilRuler, Play, Receipt, Settings, Square, Volume2, VolumeX } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { Confirmar } from "@/components/Confirmar";
import { IndicadorConexion } from "@/components/IndicadorConexion";
import { Marca } from "@/components/Marca";
import { MenuPerfil } from "@/components/MenuPerfil";
import { PieApp } from "@/components/PieApp";
import { usePerfil } from "@/components/PerfilProvider";
import { TurnoChip } from "@/components/TurnoChip";
import {
  audioListo,
  desbloquearAudio,
  mantenerPantallaPrendida,
  notificar,
  pedirPermisoNotificaciones,
  sonarListo,
  sonarNuevo,
} from "@/lib/alertas";
import { fechaCorta, hora, mensajeError, precio } from "@/lib/format";
import { avisar } from "@/lib/store/avisos";
import { sincronizar, useLocal } from "@/lib/store/local";
import { getSupabase } from "@/lib/supabase/client";
import { useMesasCerradas } from "@/lib/useMesasCerradas";
import { PlanoVivo } from "./PlanoVivo";
import { TableroCocina } from "./TableroCocina";
import { useAlertasCocina } from "./useAlertasCocina";

type Vista = "plano" | "cocina" | "ambos";
const PREF_VISTA = "comandas-vista-pc";

/** Activa sonido, notificaciones de Windows y pantalla prendida. Llamar dentro de un toque/tecla. */
async function activarAlertas(): Promise<boolean> {
  void pedirPermisoNotificaciones(); // sin esperar: el cartel puede quedar sin respuesta
  void mantenerPantallaPrendida();
  await desbloquearAudio();
  return audioListo();
}

export function AppPC() {
  const perfil = usePerfil();
  const router = useRouter();
  const turno = useLocal((s) => s.turno);
  const cargado = useLocal((s) => s.cargado);
  const mesas = useLocal((s) => s.mesas);
  const [vista, setVista] = useState<Vista>("ambos");
  const [sonido, setSonido] = useState(false);
  const [sinTurnoOk, setSinTurnoOk] = useState(false);
  const [confirmarFin, setConfirmarFin] = useState(false);
  const [finalizando, setFinalizando] = useState(false);
  const { recientes, nuevos, cuentasPedidas } = useAlertasCocina(!!turno);
  const perfiles = useLocal((s) => s.perfiles);

  // mesa cerrada: aviso en la app + sonido corto + notificación de Windows
  useMesasCerradas((m) => {
    const mozo = perfiles.find((p) => p.id === m.mozo_id)?.nombre;
    avisar(`Mesa ${m.numero} cerrada · ${precio(m.total)}`, "ok");
    if (!turno) return;
    sonarListo();
    void notificar(`Mesa ${m.numero} cerrada`, `Cobrado ${precio(m.total)}${mozo ? ` · Atendió ${mozo}` : ""}`, `cerrada-${m.cuenta_id}`);
  });

  useEffect(() => {
    try {
      const v = localStorage.getItem(PREF_VISTA) as Vista | null;
      if (v === "plano" || v === "cocina" || v === "ambos") setVista(v);
      else setVista(window.innerWidth >= 1680 ? "ambos" : "cocina");
    } catch {}
  }, []);

  const cambiarVista = (v: Vista) => {
    setVista(v);
    try {
      localStorage.setItem(PREF_VISTA, v);
    } catch {}
  };

  // atajos de teclado: 1 plano · 2 cocina · 3 ambos
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || t.closest("input, textarea, select, [role=dialog]")) return;
      if (e.key === "1") cambiarVista("plano");
      if (e.key === "2") cambiarVista("cocina");
      if (e.key === "3") cambiarVista("ambos");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // el navegador exige un gesto para el sonido: el primer toque o tecla lo activa (una vez por pestaña)
  useEffect(() => {
    if (audioListo()) {
      setSonido(true);
      return;
    }
    const activar = () => void activarAlertas().then(setSonido);
    window.addEventListener("pointerdown", activar, { once: true });
    window.addEventListener("keydown", activar, { once: true });
    return () => {
      window.removeEventListener("pointerdown", activar);
      window.removeEventListener("keydown", activar);
    };
  }, []);

  // cada vez que se entra con un turno abierto: avisar cuál es (sin pantalla bloqueante)
  const avisado = useRef(false);
  useEffect(() => {
    if (!cargado || !turno || avisado.current) return;
    avisado.current = true;
    avisar(`Turno activo · ${fechaCorta(turno.iniciado_en)} desde ${hora(turno.iniciado_en)}`, "ok");
  }, [cargado, turno]);

  const iniciarTurno = async () => {
    const ok = await activarAlertas();
    setSonido(ok);
    const { error } = await getSupabase().rpc("iniciar_turno");
    if (error) {
      avisar(mensajeError(error), "error");
      return;
    }
    sonarNuevo(); // confirma que se escucha
    avisado.current = true;
    avisar("Turno iniciado. ¡Buen servicio!", "ok");
    await sincronizar().catch(() => undefined);
  };

  const finalizarTurno = async () => {
    setFinalizando(true);
    const { data, error } = await getSupabase().rpc("finalizar_turno");
    setFinalizando(false);
    if (error) {
      avisar(mensajeError(error), "error");
      return;
    }
    await sincronizar().catch(() => undefined);
    router.push(`/pc/turnos/${data as string}`);
  };

  const abiertas = mesas.filter((m) => m.cuenta_id).length;

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-b border-pizarra-4 px-3 py-3 lg:px-5">
        <Marca tono="oscuro" compacta />
        <Resumen nuevos={nuevos} />

        <div className="flex w-full flex-wrap items-center gap-2 lg:ml-auto lg:w-auto lg:gap-3">
          <div role="tablist" aria-label="Vista" className="flex rounded-lg bg-pizarra-3 p-1">
            {(
              [
                ["plano", "Plano", LayoutGrid, "1"],
                ["ambos", "Ambos", Columns2, "3"],
                ["cocina", "Cocina", ChefHat, "2"],
              ] as const
            ).map(([v, l, Icon, k]) => (
              <button
                key={v}
                role="tab"
                aria-selected={vista === v}
                aria-keyshortcuts={k}
                onClick={() => cambiarVista(v)}
                className={clsx(
                  "flex h-10 items-center gap-2 rounded-md px-3 font-bold",
                  vista === v ? "bg-tiza text-pizarra" : "text-tiza-2 hover:text-tiza",
                )}
              >
                <Icon className="size-4" aria-hidden />
                {l}
                <kbd className={clsx("hidden rounded px-1 font-mono text-[11px] lg:inline", vista === v ? "bg-pizarra/15" : "bg-pizarra-4")}>{k}</kbd>
              </button>
            ))}
          </div>
          <IndicadorConexion oscuro />
          {perfil.rol === "admin" && (
            <>
              <Link
                href="/pc/plano"
                aria-label="Editar plano"
                className="flex h-10 items-center gap-2 rounded-md border border-pizarra-4 px-3 font-bold text-tiza-2 hover:bg-pizarra-3 hover:text-tiza"
              >
                <PencilRuler className="size-4" aria-hidden /> <span className="hidden sm:inline">Editar plano</span>
              </Link>
              <Link
                href="/pc/admin"
                className="grid size-10 place-items-center rounded-md border border-pizarra-4 text-tiza-2 hover:bg-pizarra-3 hover:text-tiza"
                aria-label="Administración"
                title="Administración"
              >
                <Settings className="size-5" />
              </Link>
            </>
          )}
          <MenuPerfil perfil={perfil} oscuro />
        </div>
      </header>

      {/* barra del turno: estado, cuentas pedidas, sonido y cierre */}
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-pizarra-4 bg-pizarra-2 px-3 py-2 lg:gap-3 lg:px-5">
        <TurnoChip oscuro />
        {cuentasPedidas.length > 0 && (
          <div role="region" aria-label="Cuentas pedidas" className="flex min-w-0 flex-wrap items-center gap-2" aria-live="polite">
            <span className="flex items-center gap-1.5 text-sm font-bold uppercase tracking-wider text-[#f29bb5]">
              <Receipt className="size-4" aria-hidden /> Pidieron la cuenta:
            </span>
            {cuentasPedidas.map((m) => (
              <span
                key={m.id}
                className="animate-pop rounded-full border-2 border-[#e47596] bg-[#431425] px-3 py-0.5 font-bold text-[#fbd7e2]"
              >
                Mesa {m.numero} · <span className="font-mono">{precio(m.total)}</span>
              </span>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 sm:ml-auto">
          {!sonido && (
            <button
              type="button"
              onClick={() => void activarAlertas().then(setSonido)}
              className="flex h-9 animate-pulse items-center gap-2 whitespace-nowrap rounded-md bg-[#3d2b0c] px-3 text-sm font-bold text-[#ffd58a]"
            >
              <VolumeX className="size-4" aria-hidden /> <span className="sm:hidden">Activar sonido</span>
              <span className="hidden sm:inline">Tocá para activar el sonido</span>
            </button>
          )}
          {sonido && (
            <span className="flex h-9 items-center gap-1.5 px-2 text-sm text-tiza-2" title="Sonido activo">
              <Volume2 className="size-4" aria-hidden /> <span className="hidden sm:inline">Sonido activo</span>
            </span>
          )}
          <Link
            href="/pc/turnos"
            aria-label="Turnos"
            className="flex h-9 items-center gap-2 whitespace-nowrap rounded-md px-3 text-sm font-bold text-tiza-2 hover:bg-pizarra-3 hover:text-tiza"
          >
            <History className="size-4" aria-hidden /> <span className="hidden sm:inline">Turnos</span>
          </Link>
          {turno ? (
            <button
              type="button"
              onClick={() => setConfirmarFin(true)}
              disabled={finalizando}
              className="flex h-9 items-center gap-2 whitespace-nowrap rounded-md border-2 border-[#e5484d] px-3 text-sm font-bold text-[#ffb4a8] hover:bg-[#3a1512] disabled:opacity-50"
            >
              {finalizando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Square className="size-4" aria-hidden />}
              Finalizar turno
            </button>
          ) : (
            cargado && (
              <button
                type="button"
                onClick={iniciarTurno}
                className="flex h-9 items-center gap-2 whitespace-nowrap rounded-md bg-rojo px-3 text-sm font-bold text-white hover:bg-rojo-2"
              >
                <Play className="size-4" aria-hidden /> Iniciar turno
              </button>
            )
          )}
        </div>
      </div>

      <main
        className={clsx(
          "grid min-h-0 flex-1 gap-4 p-3 lg:p-4",
          vista === "ambos" ? "grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(620px,46%)]" : "grid-cols-1",
        )}
      >
        {vista !== "cocina" && <PlanoVivo />}
        {vista !== "plano" && <TableroCocina recientes={recientes} compacto={vista === "ambos"} />}
      </main>
      <PieApp tono="oscuro" className="shrink-0 border-t border-pizarra-4 !py-1.5" />

      {cargado && !turno && !sinTurnoOk && <IniciarTurno onIniciar={iniciarTurno} onAhoraNo={() => setSinTurnoOk(true)} />}

      <Confirmar
        open={confirmarFin}
        onOpenChange={setConfirmarFin}
        oscuro
        titulo="¿Finalizar el turno?"
        detalle={
          <>
            <p>Se cierra el registro del turno y vas a ver el resumen (también en PDF).</p>
            {abiertas > 0 && (
              <p className="mt-2 font-bold text-[#ffb4a8]">
                Ojo: quedan {abiertas} mesa{abiertas > 1 ? "s" : ""} abierta{abiertas > 1 ? "s" : ""}. Lo que se cobre después va al
                próximo turno.
              </p>
            )}
          </>
        }
        confirmar="Finalizar turno"
        peligro
        onConfirmar={finalizarTurno}
      />
    </div>
  );
}

function Resumen({ nuevos }: { nuevos: number }) {
  const mesas = useLocal((s) => s.mesas);
  const pedidos = useLocal((s) => s.pedidos);
  const r = useMemo(() => {
    const ocupadas = mesas.filter((m) => m.cuenta_id);
    return {
      ocupadas: ocupadas.length,
      total: mesas.length,
      comensales: ocupadas.reduce((n, m) => n + (m.comensales ?? 0), 0),
      enCocina: pedidos.filter((p) => p.estado === "nuevo" || p.estado === "en_preparacion").length,
    };
  }, [mesas, pedidos]);

  return (
    <p
      className="flex flex-wrap items-baseline gap-x-3 font-display text-base font-semibold uppercase tracking-wide text-tiza-2 lg:gap-x-4 lg:text-xl"
      aria-live="polite"
    >
      <span>
        <b className="num text-2xl text-tiza lg:text-3xl">{r.ocupadas}</b> de {r.total} mesas ocupadas
      </span>
      <span>
        <b className="num text-2xl text-tiza lg:text-3xl">{r.comensales}</b> comensales
      </span>
      <span>
        <b className={clsx("num text-2xl lg:text-3xl", nuevos ? "text-[#f5b84a]" : "text-tiza")}>{r.enCocina}</b> pedidos en cocina
      </span>
    </p>
  );
}

/** Solo aparece si NO hay turno abierto. Con turno abierto, entrar no pide nada (solo avisa). */
function IniciarTurno({ onIniciar, onAhoraNo }: { onIniciar: () => Promise<void>; onAhoraNo: () => void }) {
  const [cargando, setCargando] = useState(false);
  // hasta que React toma el control, un toque se perdería: el botón espera
  const [hidratado, setHidratado] = useState(false);
  useEffect(() => setHidratado(true), []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-turno"
      className="fixed inset-0 z-50 grid place-items-center bg-pizarra/95 p-6 backdrop-blur-sm"
    >
      <div className="max-w-xl text-center">
        <p className="font-mono text-sm font-bold uppercase tracking-[0.3em] text-[#f5b84a]">No hay turno activo</p>
        <h1 id="titulo-turno" className="mt-2 font-display text-5xl font-extrabold uppercase leading-none sm:text-7xl">
          ¿Arrancamos?
        </h1>
        <p className="mx-auto mt-4 max-w-md text-lg text-tiza-2">
          Al iniciar el turno empieza el registro del día, se activan el sonido y las notificaciones, y la pantalla queda siempre
          prendida. Se hace una sola vez: si salís y volvés, el turno sigue abierto.
        </p>
        <button
          type="button"
          autoFocus
          disabled={cargando || !hidratado}
          onClick={async () => {
            setCargando(true);
            await onIniciar();
            setCargando(false);
          }}
          className="mt-8 inline-flex h-20 items-center gap-4 rounded-2xl bg-rojo px-8 font-display text-3xl font-bold sm:h-24 sm:px-12 sm:text-4xl uppercase tracking-wide text-white shadow-[0_6px_0_var(--color-rojo-2)] transition hover:bg-[#c42c23] active:translate-y-1.5 active:shadow-none disabled:opacity-70"
        >
          {cargando ? <LoaderCircle className="size-10 animate-spin" aria-hidden /> : <Volume2 className="size-10" aria-hidden />}
          Iniciar turno
        </button>
        <div>
          <button
            type="button"
            onClick={onAhoraNo}
            disabled={!hidratado}
            className="mt-5 min-h-11 px-4 font-bold text-tiza-2 underline underline-offset-4 hover:text-tiza"
          >
            Ahora no, solo quiero mirar o configurar
          </button>
        </div>
      </div>
    </div>
  );
}
