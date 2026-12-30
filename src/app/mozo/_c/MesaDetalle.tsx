"use client";

import clsx from "clsx";
import { ChevronLeft, LoaderCircle, Minus, Plus, Users } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { usePerfil } from "@/components/PerfilProvider";
import { ESTADO_MESA } from "@/lib/estados";
import { mensajeError } from "@/lib/format";
import { sincronizar, useLocal } from "@/lib/store/local";
import { getSupabase } from "@/lib/supabase/client";
import type { MesaEstado } from "@/lib/types";
import { BannersListos, useAvisosListos } from "./AvisosListos";
import { CuentaMesa } from "./CuentaMesa";
import { TomarPedido } from "./TomarPedido";

export function MesaDetalle({ mesaId, onVolver }: { mesaId: string; onVolver: () => void }) {
  const perfil = usePerfil();
  const cargado = useLocal((s) => s.cargado);
  const mesa = useLocal((s) => s.mesas.find((m) => m.id === mesaId));
  const mozo = useLocal((s) => s.perfiles.find((p) => p.id === mesa?.mozo_id));
  const avisos = useAvisosListos();
  const [tab, setTab] = useState<"pedido" | "cuenta">("pedido");
  const raiz = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLElement>(null);
  const hayMesa = !!mesa;

  // el buscador queda pegado justo debajo del encabezado (alto variable)
  useEffect(() => {
    const h = header.current;
    const r = raiz.current;
    if (!h || !r) return;
    const ro = new ResizeObserver(() => r.style.setProperty("--alto-header", `${h.offsetHeight}px`));
    ro.observe(h);
    return () => ro.disconnect();
  }, [cargado, hayMesa]);

  if (!cargado) {
    return (
      <div className="grid min-h-dvh place-items-center">
        <LoaderCircle className="size-10 animate-spin text-tinta-3" aria-label="Cargando" />
      </div>
    );
  }
  if (!mesa) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center">
        <p className="font-display text-3xl font-bold uppercase">Esa mesa ya no existe</p>
        <button onClick={onVolver} className="h-14 rounded-md bg-tinta px-6 font-bold text-papel">
          Volver a las mesas
        </button>
      </div>
    );
  }

  const info = ESTADO_MESA[mesa.estado];
  const Icon = info.icon;
  const puedeEditar = mesa.mozo_id === perfil.id || perfil.rol !== "mozo";

  return (
    <div ref={raiz} className="flex min-h-dvh flex-col bg-papel">
      <header ref={header} className="pt-seguro sticky top-0 z-20 border-b-2 border-tinta bg-papel">
        <div className="flex items-center gap-2 px-2 pb-2 pt-1">
          <button
            type="button"
            onClick={onVolver}
            className="flex h-12 items-center gap-0.5 rounded-md pl-1 pr-3 font-bold text-tinta-2"
          >
            <ChevronLeft className="size-7" aria-hidden /> Mesas
          </button>
          <h1 className="flex items-baseline gap-2">
            <span className="font-display text-xl font-bold uppercase text-tinta-2">Mesa</span>
            <span className="num text-5xl font-bold leading-none">{mesa.numero}</span>
          </h1>
          <span
            className={clsx(info.clase, "ml-auto inline-flex h-9 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-bold")}
            style={{ background: "var(--fondo)", borderColor: "var(--borde)", color: "var(--texto)" }}
          >
            <Icon className="size-4" aria-hidden />
            {info.corto}
          </span>
        </div>

        {mesa.cuenta_id && (
          <div className="flex items-center gap-3 px-4 pb-2 text-[15px] text-tinta-2">
            <span className="inline-flex items-center gap-1 font-bold text-tinta">
              <Users className="size-4" aria-hidden /> {mesa.comensales}
            </span>
            {mozo && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-3 rounded-full" style={{ background: mozo.color }} aria-hidden />
                {mozo.id === perfil.id ? "Tuya" : `Atiende ${mozo.nombre}`}
              </span>
            )}
          </div>
        )}

        {mesa.cuenta_id && puedeEditar && (
          <div role="tablist" className="grid grid-cols-2 border-t border-linea">
            {(
              [
                ["pedido", "Tomar pedido"],
                ["cuenta", "Cuenta"],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                role="tab"
                aria-selected={tab === v}
                onClick={() => setTab(v)}
                className={clsx(
                  "h-12 font-display text-lg font-bold uppercase tracking-wide",
                  tab === v ? "border-b-4 border-rojo text-tinta" : "border-b-4 border-transparent text-tinta-3",
                )}
              >
                {l}
              </button>
            ))}
          </div>
        )}
      </header>

      {avisos.length > 0 && (
        <div className="px-4 pt-3">
          <BannersListos avisos={avisos} compacto />
        </div>
      )}

      {!mesa.cuenta_id ? (
        <AbrirMesa mesa={mesa} />
      ) : !puedeEditar ? (
        <CuentaMesa mesa={mesa} soloLectura onCerrada={onVolver} />
      ) : tab === "pedido" ? (
        <TomarPedido mesa={mesa} />
      ) : (
        <CuentaMesa mesa={mesa} onCerrada={onVolver} />
      )}
    </div>
  );
}

function AbrirMesa({ mesa }: { mesa: MesaEstado }) {
  const perfil = usePerfil();
  const [mas, setMas] = useState(9);
  const [abriendo, setAbriendo] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const abrir = async (n: number) => {
    if (abriendo) return;
    setAbriendo(n);
    setError(null);
    const { error } = await getSupabase().from("cuentas").insert({ mesa_id: mesa.id, mozo_id: perfil.id, comensales: n });
    if (error) {
      setError(mensajeError(error));
      setAbriendo(null);
      await sincronizar().catch(() => undefined);
      return;
    }
    await sincronizar().catch(() => undefined);
    // el componente padre cambia solo a "Tomar pedido" cuando llega la cuenta
  };

  return (
    <main className="flex flex-1 flex-col gap-5 px-4 pb-8 pt-6">
      <div>
        <h2 className="font-display text-3xl font-extrabold uppercase leading-none">¿Cuántos son?</h2>
        <p className="mt-1 text-tinta-2">Tocá la cantidad y la mesa queda abierta a tu nombre.</p>
      </div>

      <div className="grid grid-cols-4 gap-2.5">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => abrir(n)}
            disabled={abriendo !== null}
            className={clsx(
              "num grid aspect-square place-items-center rounded-lg border-2 border-tinta bg-white text-5xl font-bold shadow-[0_3px_0_var(--color-tinta)] transition active:translate-y-[3px] active:shadow-none disabled:opacity-50",
              abriendo === n && "!bg-tinta !text-papel !opacity-100",
            )}
            aria-label={`${n} ${n === 1 ? "comensal" : "comensales"}`}
          >
            {abriendo === n ? <LoaderCircle className="size-8 animate-spin" aria-hidden /> : n}
          </button>
        ))}
      </div>

      <div className="flex items-stretch gap-2.5">
        <button
          type="button"
          onClick={() => setMas((m) => Math.max(9, m - 1))}
          className="grid size-16 place-items-center rounded-lg border-2 border-tinta bg-white"
          aria-label="Uno menos"
        >
          <Minus className="size-6" />
        </button>
        <button
          type="button"
          onClick={() => abrir(mas)}
          disabled={abriendo !== null}
          className="flex flex-1 items-center justify-center gap-2 rounded-lg border-2 border-tinta bg-white font-display text-2xl font-bold uppercase"
        >
          {abriendo === mas ? <LoaderCircle className="size-6 animate-spin" aria-hidden /> : <Plus className="size-6" aria-hidden />}
          <span className="num text-4xl">{mas}</span> personas
        </button>
        <button
          type="button"
          onClick={() => setMas((m) => Math.min(50, m + 1))}
          className="grid size-16 place-items-center rounded-lg border-2 border-tinta bg-white"
          aria-label="Uno más"
        >
          <Plus className="size-6" />
        </button>
      </div>

      {error && (
        <p role="alert" className="rounded-md border-l-4 border-rojo bg-rojo-claro px-3 py-3 font-bold text-rojo-2">
          {error}
        </p>
      )}

      <p className="mt-auto text-center text-sm text-tinta-3">
        Mesa para {mesa.capacidad} · {mesa.forma}
      </p>
    </main>
  );
}
