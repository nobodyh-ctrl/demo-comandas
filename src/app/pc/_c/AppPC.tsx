"use client";

import clsx from "clsx";
import { ChefHat, Columns2, LayoutGrid, PencilRuler, Settings, Volume2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { IndicadorConexion } from "@/components/IndicadorConexion";
import { Marca } from "@/components/Marca";
import { MenuPerfil } from "@/components/MenuPerfil";
import { usePerfil } from "@/components/PerfilProvider";
import { desbloquearAudio, mantenerPantallaPrendida, pedirPermisoNotificaciones, sonarNuevo } from "@/lib/alertas";
import { useLocal } from "@/lib/store/local";
import { PlanoVivo } from "./PlanoVivo";
import { TableroCocina } from "./TableroCocina";
import { useAlertasCocina } from "./useAlertasCocina";

type Vista = "plano" | "cocina" | "ambos";
const PREF_VISTA = "comandas-vista-pc";

export function AppPC() {
  const perfil = usePerfil();
  const [turno, setTurno] = useState(false);
  const [vista, setVista] = useState<Vista>("ambos");
  const { recientes, nuevos } = useAlertasCocina(turno);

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

  const iniciarTurno = async () => {
    // pedir permiso dentro del gesto, pero SIN esperar: si nadie responde el cartel del
    // navegador, la promesa queda pendiente para siempre y el turno no arrancaría
    void pedirPermisoNotificaciones();
    void mantenerPantallaPrendida();
    await desbloquearAudio();
    sonarNuevo(); // confirma que se escucha
    setTurno(true);
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center gap-x-6 gap-y-2 border-b border-pizarra-4 px-5 py-3">
        <Marca tono="oscuro" compacta />
        <Resumen nuevos={nuevos} />

        <div className="ml-auto flex items-center gap-3">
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
                <kbd className={clsx("rounded px-1 font-mono text-[11px]", vista === v ? "bg-pizarra/15" : "bg-pizarra-4")}>{k}</kbd>
              </button>
            ))}
          </div>
          <IndicadorConexion oscuro />
          {perfil.rol === "admin" && (
            <>
              <Link
                href="/pc/plano"
                className="flex h-10 items-center gap-2 rounded-md border border-pizarra-4 px-3 font-bold text-tiza-2 hover:bg-pizarra-3 hover:text-tiza"
              >
                <PencilRuler className="size-4" aria-hidden /> Editar plano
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

      <main
        className={clsx(
          "grid min-h-0 flex-1 gap-4 p-4",
          vista === "ambos" ? "grid-cols-[minmax(0,1fr)_minmax(620px,46%)]" : "grid-cols-1",
        )}
      >
        {vista !== "cocina" && <PlanoVivo />}
        {vista !== "plano" && <TableroCocina recientes={recientes} compacto={vista === "ambos"} />}
      </main>

      {!turno && <IniciarTurno onIniciar={iniciarTurno} />}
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
    <p className="flex flex-wrap items-baseline gap-x-4 font-display text-xl font-semibold uppercase tracking-wide text-tiza-2" aria-live="polite">
      <span>
        <b className="num text-3xl text-tiza">{r.ocupadas}</b> de {r.total} mesas ocupadas
      </span>
      <span>
        <b className="num text-3xl text-tiza">{r.comensales}</b> comensales
      </span>
      <span>
        <b className={clsx("num text-3xl", nuevos ? "text-[#f5b84a]" : "text-tiza")}>{r.enCocina}</b> pedidos en cocina
      </span>
    </p>
  );
}

function IniciarTurno({ onIniciar }: { onIniciar: () => void }) {
  const [cargando, setCargando] = useState(false);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="titulo-turno"
      className="fixed inset-0 z-50 grid place-items-center bg-pizarra/95 p-6 backdrop-blur-sm"
    >
      <div className="max-w-xl text-center">
        <p className="font-mono text-sm font-bold uppercase tracking-[0.3em] text-[#f5b84a]">Salón y cocina</p>
        <h1 id="titulo-turno" className="mt-2 font-display text-7xl font-extrabold uppercase leading-none">
          ¿Arrancamos?
        </h1>
        <p className="mx-auto mt-4 max-w-md text-lg text-tiza-2">
          Al iniciar el turno se activan el sonido de los pedidos, las notificaciones y la pantalla queda siempre prendida.
        </p>
        <button
          type="button"
          autoFocus
          disabled={cargando}
          onClick={async () => {
            setCargando(true);
            await onIniciar();
          }}
          className="mt-8 inline-flex h-24 items-center gap-4 rounded-2xl bg-rojo px-12 font-display text-4xl font-bold uppercase tracking-wide text-white shadow-[0_6px_0_var(--color-rojo-2)] transition hover:bg-[#c42c23] active:translate-y-1.5 active:shadow-none"
        >
          <Volume2 className="size-10" aria-hidden /> Iniciar turno
        </button>
      </div>
    </div>
  );
}
