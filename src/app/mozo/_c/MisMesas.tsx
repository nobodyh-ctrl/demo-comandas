"use client";

import clsx from "clsx";
import { BellOff, BellRing, CloudOff, LoaderCircle, Share, Users, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Confirmar } from "@/components/Confirmar";
import { IndicadorConexion } from "@/components/IndicadorConexion";
import { PieApp } from "@/components/PieApp";
import { AvatarMozo, MenuPerfil } from "@/components/MenuPerfil";
import { usePerfil } from "@/components/PerfilProvider";
import { TurnoChip } from "@/components/TurnoChip";
import { desbloquearAudio, vibrar } from "@/lib/alertas";
import { activarPush, estadoPush, sincronizarPush, type EstadoPush } from "@/lib/push";
import { ESTADO_MESA } from "@/lib/estados";
import { minutosDesde, tiempo } from "@/lib/format";
import { useAhora, useOnline } from "@/lib/hooks";
import { LOCAL } from "@/lib/local";
import { useLocal } from "@/lib/store/local";
import type { MesaEstado, Perfil } from "@/lib/types";
import { BannersListos, useAvisosListos } from "./AvisosListos";
import { EstadoEnvios } from "./EstadoEnvios";

type Filtro = "todas" | "mias" | "libres";

export function MisMesas({ onMesa }: { onMesa: (id: string) => void }) {
  const perfil = usePerfil();
  const { cargado, zonas, mesas, perfiles, error } = useLocal();
  const avisos = useAvisosListos();
  const online = useOnline();
  const ahora = useAhora(30_000);
  const [filtro, setFiltro] = useState<Filtro>("todas");

  const mias = mesas.filter((m) => m.mozo_id === perfil.id);
  const porZona = useMemo(
    () =>
      zonas.map((z) => ({
        zona: z,
        mesas: mesas
          .filter((m) => m.zona_id === z.id)
          .filter((m) => (filtro === "mias" ? m.mozo_id === perfil.id : filtro === "libres" ? m.estado === "libre" : true)),
      })),
    [zonas, mesas, filtro, perfil.id],
  );

  return (
    <div className="min-h-dvh bg-papel">
      <header className="pt-seguro sticky top-0 z-20 border-b-2 border-tinta bg-papel/95 px-4 pb-3 backdrop-blur-sm">
        <div className="flex items-center justify-between gap-3 pt-2">
          <div className="min-w-0">
            <p className="font-mono text-[11px] font-bold uppercase tracking-[0.2em] text-rojo">{LOCAL.nombre}</p>
            <h1 className="font-display text-4xl font-extrabold uppercase leading-none">Mesas</h1>
          </div>
          <div className="flex items-center gap-2">
            <IndicadorConexion compacto />
            <MenuPerfil perfil={perfil} />
          </div>
        </div>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1">
          <TurnoChip />
          <p className="text-[15px] text-tinta-2">
            <b className="text-tinta">{mias.length}</b> {mias.length === 1 ? "mesa tuya" : "mesas tuyas"} ·{" "}
            {mesas.filter((m) => m.estado === "libre").length} libres
          </p>
        </div>
      </header>

      <main className="space-y-4 px-4 pb-10 pt-4">
        {!online && (
          <p className="flex items-center gap-2 rounded-lg bg-tinta px-3 py-3 font-bold text-papel">
            <CloudOff className="size-5 shrink-0" aria-hidden /> Sin conexión. Podés seguir tomando pedidos: se envían solos al volver.
          </p>
        )}

        <ActivarAvisos />
        <BannersListos avisos={avisos} onMesa={onMesa} />
        <EstadoEnvios />

        <div role="tablist" aria-label="Filtrar mesas" className="grid grid-cols-3 gap-1 rounded-lg bg-papel-2 p-1">
          {(
            [
              ["todas", "Todas"],
              ["mias", "Mías"],
              ["libres", "Libres"],
            ] as const
          ).map(([v, l]) => (
            <button
              key={v}
              role="tab"
              aria-selected={filtro === v}
              onClick={() => setFiltro(v)}
              className={clsx(
                "h-12 rounded-md font-display text-lg font-bold uppercase tracking-wide",
                filtro === v ? "bg-tinta text-papel" : "text-tinta-2",
              )}
            >
              {l}
            </button>
          ))}
        </div>

        {!cargado && !error && <EsqueletoMesas />}
        {error && !cargado && (
          <p role="alert" className="rounded-lg bg-rojo-claro p-4 font-bold text-rojo-2">
            No pudimos cargar las mesas. Revisá la conexión; reintentamos solos.
          </p>
        )}

        {porZona.map(({ zona, mesas: ms }) =>
          ms.length ? (
            <section key={zona.id} aria-labelledby={`zona-${zona.id}`}>
              <h2
                id={`zona-${zona.id}`}
                className="mb-2 flex items-center gap-2 font-display text-xl font-bold uppercase tracking-widest text-tinta-2"
              >
                {zona.nombre}
                <span className="h-px flex-1 bg-linea" aria-hidden />
              </h2>
              <ul className="grid grid-cols-3 gap-2.5 min-[480px]:grid-cols-4">
                {ms.map((m) => (
                  <li key={m.id}>
                    <MesaTile
                      mesa={m}
                      mia={m.mozo_id === perfil.id}
                      mozo={perfiles.find((p) => p.id === m.mozo_id)}
                      ahora={ahora}
                      onClick={() => onMesa(m.id)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ) : null,
        )}

        {cargado && filtro === "mias" && mias.length === 0 && (
          <p className="rounded-lg border-2 border-dashed border-linea p-6 text-center text-tinta-2">
            Todavía no tenés mesas. Tocá una libre para abrirla.
          </p>
        )}
      </main>
      <PieApp className="pb-seguro border-t border-linea pt-3" />
    </div>
  );
}

function MesaTile({
  mesa,
  mia,
  mozo,
  ahora,
  onClick,
}: {
  mesa: MesaEstado;
  mia: boolean;
  mozo?: Perfil;
  ahora: number;
  onClick: () => void;
}) {
  const info = ESTADO_MESA[mesa.estado];
  const Icon = info.icon;
  const libre = mesa.estado === "libre";
  const etiqueta = `Mesa ${mesa.numero}, ${info.label}${mozo ? `, atiende ${mozo.nombre}` : ""}${mia ? ", es tuya" : ""}`;

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={etiqueta}
      className={clsx(
        info.clase,
        "relative flex aspect-[1/1.05] w-full flex-col rounded-lg border-2 p-2 text-left transition active:scale-[0.97]",
        libre && "border-dashed",
        mia && "border-[3px] shadow-[3px_3px_0_var(--color-tinta)]",
        mesa.estado === "pedido_listo" && "anillo-listo",
        !mia && !libre && "opacity-80",
      )}
      style={{ background: "var(--fondo)", borderColor: mia ? "var(--color-tinta)" : "var(--borde)", color: "var(--texto)" }}
    >
      {mia && (
        <span className="absolute -right-[3px] -top-[3px] rounded-bl-md rounded-tr-lg bg-tinta px-1.5 py-0.5 font-mono text-[10px] font-bold uppercase tracking-wider text-papel">
          Tuya
        </span>
      )}
      <span className="num text-[2.6rem] font-bold leading-[0.9]">{mesa.numero}</span>
      {!libre && mesa.abierta_en && (
        <span className="font-mono text-xs font-bold opacity-80">{tiempo(minutosDesde(mesa.abierta_en, ahora))}</span>
      )}
      <span className="mt-auto flex items-center gap-1 text-[13px] font-bold leading-tight" style={{ color: "var(--acento)" }}>
        <Icon className={clsx("size-4 shrink-0", mesa.estado === "pedido_listo" && "campana")} aria-hidden />
        <span className="truncate">{info.corto}</span>
      </span>
      {!libre && (
        <span className="mt-0.5 flex items-center gap-1 text-[13px] font-bold">
          <Users className="size-3.5" aria-hidden />
          {mesa.comensales}
          {mozo && (
            <span className="ml-auto">
              <AvatarMozo perfil={mozo} size="sm" />
            </span>
          )}
        </span>
      )}
      {libre && <span className="text-[13px] opacity-80">{mesa.capacidad} lugares</span>}
    </button>
  );
}

/**
 * Notificaciones del celular (Web Push): llegan aunque la app esté cerrada o la pantalla bloqueada.
 * iPhone: solo con la app instalada en la pantalla de inicio (iOS 16.4+).
 */
const PUSH_NO = "comandas-push-ahora-no"; // momento en que dijo "Ahora no"
const OCHO_HORAS = 8 * 60 * 60 * 1000;

function ActivarAvisos() {
  const [estado, setEstado] = useState<EstadoPush | null>(null);
  const [cargando, setCargando] = useState(false);
  const [oculto, setOculto] = useState(false);
  const [fallo, setFallo] = useState(false);
  const [popup, setPopup] = useState(false);

  useEffect(() => {
    let vivo = true;
    (async () => {
      // primero re-registrar (si ya tenía permiso, al volver a entrar queda activo sin preguntar)
      await sincronizarPush();
      const e = await estadoPush();
      if (!vivo) return;
      setEstado(e);
      try {
        setOculto(localStorage.getItem("comandas-aviso-push-oculto") === "1");
        const dijoNo = Number(localStorage.getItem(PUSH_NO) ?? 0);
        if (e === "pendiente" && Date.now() - dijoNo > OCHO_HORAS) setPopup(true);
      } catch {
        if (e === "pendiente") setPopup(true);
      }
    })();
    return () => {
      vivo = false;
    };
  }, []);

  const activar = async () => {
    setCargando(true);
    // primero el permiso (iOS lo exige dentro del toque), después el audio
    const final = await activarPush().catch(() => "error" as const);
    void desbloquearAudio();
    setCargando(false);
    if (final === "error") {
      setFallo(true);
      return;
    }
    setFallo(false);
    setEstado(final);
    if (final === "activo") vibrar(40);
  };

  const popupActivar = (
    <Confirmar
      open={popup}
      onOpenChange={(v) => {
        setPopup(v);
        // cerrarlo de cualquier forma cuenta como "ahora no": no insiste por 8 horas (queda el botón)
        if (!v) {
          try {
            localStorage.setItem(PUSH_NO, String(Date.now()));
          } catch {}
        }
      }}
      titulo="¿Activar notificaciones?"
      detalle={
        <p>
          Te avisamos en el celular cuando un pedido está listo para llevar, <b>aunque tengas la app cerrada</b> o el celular
          bloqueado.
        </p>
      }
      confirmar="Sí, activar"
      cancelar="Ahora no"
      onConfirmar={() => void activar()}
    />
  );

  if (!estado || estado === "activo" || estado === "no-soportado") return null;
  if (oculto && estado !== "pendiente") return null;

  const ocultar = () => {
    setOculto(true);
    try {
      localStorage.setItem("comandas-aviso-push-oculto", "1");
    } catch {}
  };

  if (estado === "ios-instalar") {
    return (
      <aside className="relative rounded-lg border-2 border-dashed border-tinta-3 bg-papel-2 p-3 pr-12 text-[15px]">
        <p className="flex items-center gap-2 font-bold">
          <BellRing className="size-5 text-rojo" aria-hidden /> Avisos con la app cerrada
        </p>
        <p className="mt-1 text-tinta-2">
          En iPhone hay que <b>instalar la app</b>: tocá <Share className="inline size-4 align-[-2px]" aria-label="Compartir" />{" "}
          Compartir → <b>Agregar a inicio</b>, abrila desde el ícono y activá los avisos ahí.
        </p>
        <button type="button" onClick={ocultar} className="absolute right-1 top-1 grid size-11 place-items-center" aria-label="Cerrar aviso">
          <X className="size-5" />
        </button>
      </aside>
    );
  }

  if (estado === "bloqueado") {
    return (
      <aside className="relative rounded-lg border-2 border-[#c27a00] bg-[#fbe3b5] p-3 pr-12 text-[15px] text-[#6b3d00]">
        <p className="flex items-center gap-2 font-bold">
          <BellOff className="size-5" aria-hidden /> Las notificaciones están bloqueadas
        </p>
        <p className="mt-1">
          Activalas en los ajustes del celular (Notificaciones → Comandas). Mientras tanto, los avisos aparecen dentro de la app.
        </p>
        <button type="button" onClick={ocultar} className="absolute right-1 top-1 grid size-11 place-items-center" aria-label="Cerrar aviso">
          <X className="size-5" />
        </button>
      </aside>
    );
  }

  return (
    <>
    {popupActivar}
    <button
      type="button"
      disabled={cargando}
      onClick={() => void activar()}
      className="flex min-h-14 w-full items-center gap-3 rounded-lg border-2 border-tinta bg-white px-3 text-left font-bold disabled:opacity-60"
    >
      {cargando ? <LoaderCircle className="size-6 shrink-0 animate-spin" aria-hidden /> : <BellRing className="size-6 shrink-0 text-rojo" aria-hidden />}
      <span>
        Activar notificaciones
        <span className="block text-sm font-normal text-tinta-2">
          {fallo
            ? "No se pudo activar. Revisá la conexión y probá de nuevo; mientras tanto avisamos dentro de la app."
            : "Te avisa en el celular cuando un pedido está listo, aunque la app esté cerrada."}
        </span>
      </span>
    </button>
    </>
  );
}

function EsqueletoMesas() {
  return (
    <ul className="grid grid-cols-3 gap-2.5" aria-label="Cargando mesas">
      {Array.from({ length: 9 }, (_, i) => (
        <li key={i} className="aspect-[1/1.05] animate-pulse rounded-lg bg-papel-2" />
      ))}
    </ul>
  );
}
