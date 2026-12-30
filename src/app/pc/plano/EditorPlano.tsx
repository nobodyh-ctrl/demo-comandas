"use client";

import clsx from "clsx";
import {
  ArrowLeft,
  Circle,
  Copy,
  LoaderCircle,
  Pencil,
  Plus,
  RectangleHorizontal,
  RotateCcw,
  RotateCw,
  Save,
  Square,
  Trash2,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Confirmar } from "@/components/Confirmar";
import { Plano } from "@/components/plano/Plano";
import { mensajeError } from "@/lib/format";
import { avisar } from "@/lib/store/avisos";
import { sincronizar, useLocal } from "@/lib/store/local";
import { getSupabase } from "@/lib/supabase/client";
import { PLANO_H, PLANO_W, type Forma, type Mesa, type Zona } from "@/lib/types";
import { uuid } from "@/lib/uuid";

interface Estado {
  zonas: Zona[];
  mesas: Mesa[];
}

const PASO = 0.5;
const snap = (v: number) => Math.round(v / PASO) * PASO;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const PLANTILLAS: Record<Forma, { capacidad: number; ancho: number; alto: number; icon: typeof Circle; label: string }> = {
  redonda: { capacidad: 2, ancho: 3, alto: 3, icon: Circle, label: "Redonda" },
  cuadrada: { capacidad: 4, ancho: 3.5, alto: 3.5, icon: Square, label: "Cuadrada" },
  rectangular: { capacidad: 6, ancho: 6, alto: 3.5, icon: RectangleHorizontal, label: "Rectangular" },
};

function limpiar(m: Mesa): Mesa {
  const { id, zona_id, numero, forma, capacidad, x, y, ancho, alto, rotacion } = m;
  return { id, zona_id, numero, forma, capacidad, x, y, ancho, alto, rotacion };
}

export function EditorPlano() {
  const { cargado, zonas: zonasDB, mesas: mesasDB } = useLocal();
  const [estado, setEstado] = useState<Estado>({ zonas: [], mesas: [] });
  const [base, setBase] = useState<string>("");
  const [historial, setHistorial] = useState<Estado[]>([]);
  const [zonaId, setZonaId] = useState<string | null>(null);
  const [sel, setSel] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [borrar, setBorrar] = useState(false);
  const [borrarZona, setBorrarZona] = useState(false);
  const [renombrando, setRenombrando] = useState<string | null>(null);
  const planoRef = useRef<HTMLDivElement>(null);
  const uRef = useRef(0);

  const serial = (e: Estado) => JSON.stringify({ z: e.zonas, m: [...e.mesas].sort((a, b) => a.id.localeCompare(b.id)) });
  const sucio = cargado && base !== "" && serial(estado) !== base;

  // carga inicial / resync si no hay cambios locales
  useEffect(() => {
    if (!cargado) return;
    if (base && serial(estado) !== base) return;
    const e: Estado = { zonas: zonasDB.map((z) => ({ ...z })), mesas: mesasDB.map(limpiar) };
    setEstado(e);
    setBase(serial(e));
    setZonaId((z) => (z && e.zonas.some((x) => x.id === z) ? z : (e.zonas[0]?.id ?? null)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cargado, zonasDB, mesasDB]);

  // avisar al salir con cambios sin guardar
  useEffect(() => {
    if (!sucio) return;
    const h = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [sucio]);

  const aplicar = useCallback((fn: (e: Estado) => Estado, guardarHistorial = true) => {
    setEstado((prev) => {
      if (guardarHistorial) setHistorial((h) => [...h.slice(-49), prev]);
      return fn(prev);
    });
  }, []);

  const deshacer = useCallback(() => {
    setHistorial((h) => {
      if (!h.length) return h;
      setEstado(h[h.length - 1]!);
      return h.slice(0, -1);
    });
  }, []);

  const mesa = estado.mesas.find((m) => m.id === sel) ?? null;
  const enZona = estado.mesas.filter((m) => m.zona_id === zonaId);

  const editarMesa = useCallback(
    (id: string, cambios: Partial<Mesa>, hist = true) =>
      aplicar((e) => ({ ...e, mesas: e.mesas.map((m) => (m.id === id ? ajustar({ ...m, ...cambios }) : m)) }), hist),
    [aplicar],
  );

  const agregar = (forma: Forma) => {
    if (!zonaId) return;
    const t = PLANTILLAS[forma];
    const numero = Math.max(0, ...estado.mesas.map((m) => m.numero)) + 1;
    const nueva: Mesa = {
      id: uuid(),
      zona_id: zonaId,
      numero,
      forma,
      capacidad: t.capacidad,
      ancho: t.ancho,
      alto: t.alto,
      x: snap((PLANO_W - t.ancho) / 2),
      y: snap((PLANO_H - t.alto) / 2),
      rotacion: 0,
    };
    aplicar((e) => ({ ...e, mesas: [...e.mesas, nueva] }));
    setSel(nueva.id);
  };

  const duplicar = () => {
    if (!mesa) return;
    const numero = Math.max(0, ...estado.mesas.map((m) => m.numero)) + 1;
    const copia = ajustar({ ...mesa, id: uuid(), numero, x: mesa.x + 1, y: mesa.y + 1 });
    aplicar((e) => ({ ...e, mesas: [...e.mesas, copia] }));
    setSel(copia.id);
  };

  const eliminar = () => {
    if (!mesa) return;
    const ocupada = mesasDB.find((m) => m.id === mesa.id)?.cuenta_id;
    if (ocupada) {
      avisar(`La mesa ${mesa.numero} está ocupada: cerrala antes de borrarla.`, "error");
      return;
    }
    aplicar((e) => ({ ...e, mesas: e.mesas.filter((m) => m.id !== mesa.id) }));
    setSel(null);
  };

  const nuevaZona = () => {
    const z: Zona = { id: uuid(), nombre: `Zona ${estado.zonas.length + 1}`, orden: estado.zonas.length + 1 };
    aplicar((e) => ({ ...e, zonas: [...e.zonas, z] }));
    setZonaId(z.id);
    setRenombrando(z.id);
  };

  const guardar = async () => {
    const nums = estado.mesas.map((m) => m.numero);
    const rep = nums.find((n, i) => nums.indexOf(n) !== i);
    if (rep !== undefined) {
      avisar(`Hay dos mesas con el número ${rep}.`, "error");
      return;
    }
    if (estado.zonas.some((z) => !z.nombre.trim())) {
      avisar("Hay una zona sin nombre.", "error");
      return;
    }
    setGuardando(true);
    const { error } = await getSupabase().rpc("guardar_plano", {
      p_zonas: estado.zonas.map((z, i) => ({ ...z, nombre: z.nombre.trim(), orden: i + 1 })),
      p_mesas: estado.mesas,
    });
    setGuardando(false);
    if (error) {
      avisar(mensajeError(error), "error");
      return;
    }
    setBase(serial(estado));
    setHistorial([]);
    avisar("Plano guardado. Ya se ve en todos los celulares.", "ok");
    void sincronizar().catch(() => undefined);
  };

  // teclado: flechas mueven, Supr borra, Ctrl+Z deshace, Ctrl+D duplica
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.closest("input, select, textarea, [role=dialog]")) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        deshacer();
        return;
      }
      if (!mesa) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "d") {
        e.preventDefault();
        duplicar();
        return;
      }
      const paso = e.shiftKey ? 2 : PASO;
      const mov: Record<string, [number, number]> = {
        ArrowLeft: [-paso, 0],
        ArrowRight: [paso, 0],
        ArrowUp: [0, -paso],
        ArrowDown: [0, paso],
      };
      if (mov[e.key]) {
        e.preventDefault();
        const [dx, dy] = mov[e.key]!;
        editarMesa(mesa.id, { x: mesa.x + dx, y: mesa.y + dy });
      } else if (e.key === "Delete" || e.key === "Backspace") {
        e.preventDefault();
        setBorrar(true);
      } else if (e.key === "Escape") {
        setSel(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  /* ------------------------- arrastre y resize ------------------------- */
  const drag = useRef<{
    id: string;
    modo: "mover" | "tamano";
    sx: number;
    sy: number;
    orig: Mesa;
    previo: Estado;
    movido: boolean;
  } | null>(null);

  const empezar = (e: React.PointerEvent, m: Mesa, modo: "mover" | "tamano") => {
    e.stopPropagation();
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    setSel(m.id);
    drag.current = { id: m.id, modo, sx: e.clientX, sy: e.clientY, orig: m, previo: estado, movido: false };
  };

  const mover = (e: React.PointerEvent) => {
    const d = drag.current;
    const u = uRef.current;
    if (!d || !u) return;
    const dx = (e.clientX - d.sx) / u;
    const dy = (e.clientY - d.sy) / u;
    if (!d.movido && Math.abs(dx) + Math.abs(dy) < 0.2) return;
    d.movido = true;
    if (d.modo === "mover") {
      editarMesa(d.id, { x: snap(d.orig.x + dx), y: snap(d.orig.y + dy) }, false);
    } else {
      const ancho = snap(d.orig.ancho + dx);
      const alto = d.orig.forma === "redonda" ? ancho : snap(d.orig.alto + dy);
      editarMesa(d.id, { ancho, alto }, false);
    }
  };

  const soltar = () => {
    const d = drag.current;
    drag.current = null;
    if (d?.movido) setHistorial((h) => [...h.slice(-49), d.previo]);
  };

  const numerosRepetidos = useMemo(() => {
    const c = new Map<number, number>();
    estado.mesas.forEach((m) => c.set(m.numero, (c.get(m.numero) ?? 0) + 1));
    return new Set([...c].filter(([, n]) => n > 1).map(([k]) => k));
  }, [estado.mesas]);

  const zonaActual = estado.zonas.find((z) => z.id === zonaId);

  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden">
      <header className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-b border-pizarra-4 px-3 py-3 lg:px-5">
        <Link
          href="/pc"
          className="flex h-11 items-center gap-2 rounded-md px-2 font-bold text-tiza-2 hover:bg-pizarra-3 hover:text-tiza"
          onClick={(e) => {
            if (sucio && !window.confirm("Tenés cambios sin guardar. ¿Salir igual?")) e.preventDefault();
          }}
        >
          <ArrowLeft className="size-5" aria-hidden /> Volver
        </Link>
        <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide">Editar plano</h1>
        <span
          role="status"
          className={clsx(
            "rounded-full px-3 py-1 text-sm font-bold",
            sucio ? "bg-[#3d2b0c] text-[#ffd58a]" : "bg-pizarra-3 text-tiza-2",
          )}
        >
          {sucio ? "Cambios sin guardar" : "Todo guardado"}
        </span>
        <div className="ml-auto flex items-center gap-2">
          <button
            type="button"
            onClick={deshacer}
            disabled={!historial.length}
            className="flex h-11 items-center gap-2 rounded-md border border-pizarra-4 px-3 font-bold hover:bg-pizarra-3 disabled:opacity-40"
            aria-keyshortcuts="Control+Z"
          >
            <Undo2 className="size-4" aria-hidden /> Deshacer
          </button>
          <button
            type="button"
            onClick={guardar}
            disabled={!sucio || guardando}
            className="flex h-11 items-center gap-2 rounded-md bg-rojo px-5 font-bold text-white hover:bg-rojo-2 disabled:opacity-40"
          >
            {guardando ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : <Save className="size-4" aria-hidden />}
            Guardar plano
          </button>
        </div>
      </header>

      <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 p-3 lg:grid-cols-[220px_minmax(0,1fr)_300px] lg:p-4">
        {/* paleta */}
        <aside className="space-y-4 overflow-y-auto">
          <section>
            <h2 className="mb-2 text-sm font-bold uppercase tracking-widest text-tiza-2">Agregar mesa</h2>
            <div className="grid gap-2">
              {(Object.keys(PLANTILLAS) as Forma[]).map((f) => {
                const t = PLANTILLAS[f];
                const Icon = t.icon;
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => agregar(f)}
                    className="flex h-12 items-center gap-3 rounded-lg border-2 border-dashed border-pizarra-4 px-3 font-bold hover:border-tiza-3 hover:bg-pizarra-3"
                  >
                    <Icon className="size-5" aria-hidden />
                    {t.label}
                    <Plus className="ml-auto size-4 text-tiza-3" aria-hidden />
                  </button>
                );
              })}
            </div>
          </section>
          <section className="hidden text-sm text-tiza-2 lg:block">
            <h2 className="mb-2 font-bold uppercase tracking-widest">Atajos</h2>
            <ul className="space-y-1">
              <li><kbd className="font-mono">←↑→↓</kbd> mover (Shift: más)</li>
              <li><kbd className="font-mono">Ctrl+D</kbd> duplicar</li>
              <li><kbd className="font-mono">Supr</kbd> borrar</li>
              <li><kbd className="font-mono">Ctrl+Z</kbd> deshacer</li>
            </ul>
          </section>
        </aside>

        {/* lienzo */}
        <section className="flex min-h-0 flex-col gap-3 overflow-auto">
          <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label="Zonas">
            {estado.zonas.map((z) =>
              renombrando === z.id ? (
                <input
                  key={z.id}
                  autoFocus
                  defaultValue={z.nombre}
                  maxLength={40}
                  aria-label="Nombre de la zona"
                  onBlur={(e) => {
                    const nombre = e.target.value.trim() || z.nombre;
                    aplicar((s) => ({ ...s, zonas: s.zonas.map((x) => (x.id === z.id ? { ...x, nombre } : x)) }));
                    setRenombrando(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") (e.target as HTMLInputElement).blur();
                    if (e.key === "Escape") setRenombrando(null);
                  }}
                  className="h-11 w-40 rounded-md border-2 border-[#e8a317] bg-pizarra-3 px-3 font-display text-xl font-bold uppercase"
                />
              ) : (
                <button
                  key={z.id}
                  role="tab"
                  aria-selected={z.id === zonaId}
                  onClick={() => {
                    setZonaId(z.id);
                    setSel(null);
                  }}
                  onDoubleClick={() => setRenombrando(z.id)}
                  className={clsx(
                    "h-11 rounded-t-lg border-b-4 px-4 font-display text-xl font-bold uppercase tracking-wide",
                    z.id === zonaId ? "border-[#e8a317] bg-pizarra-3" : "border-transparent text-tiza-3 hover:text-tiza",
                  )}
                >
                  {z.nombre}
                </button>
              ),
            )}
            {zonaActual && (
              <button
                type="button"
                onClick={() => setRenombrando(zonaActual.id)}
                className="grid size-11 place-items-center rounded-md text-tiza-2 hover:bg-pizarra-3"
                aria-label={`Renombrar ${zonaActual.nombre}`}
                title="Renombrar zona"
              >
                <Pencil className="size-4" />
              </button>
            )}
            <button
              type="button"
              onClick={nuevaZona}
              className="flex h-11 items-center gap-1 rounded-md px-3 font-bold text-tiza-2 hover:bg-pizarra-3"
            >
              <Plus className="size-4" aria-hidden /> Zona
            </button>
            {zonaActual && estado.zonas.length > 1 && (
              <button
                type="button"
                onClick={() => setBorrarZona(true)}
                className="ml-auto flex h-11 items-center gap-1 rounded-md px-3 text-sm font-bold text-tiza-3 hover:bg-pizarra-3 hover:text-[#ff9b90]"
              >
                <Trash2 className="size-4" aria-hidden /> Borrar zona
              </button>
            )}
          </div>

          <div className="mx-auto w-full" style={{ maxWidth: "calc((100dvh - 160px) * 1.6)" }}>
            <Plano ref={planoRef} onPointerDown={() => setSel(null)} className="touch-none">
              {(u) => {
                uRef.current = u;
                return enZona.map((m) => (
                  <div
                    key={m.id}
                    role="button"
                    tabIndex={0}
                    aria-label={`Mesa ${m.numero}, ${m.forma}, ${m.capacidad} lugares`}
                    aria-pressed={sel === m.id}
                    onPointerDown={(e) => empezar(e, m, "mover")}
                    onPointerMove={mover}
                    onPointerUp={soltar}
                    onPointerCancel={soltar}
                    onFocus={() => setSel(m.id)}
                    className={clsx(
                      "absolute grid cursor-grab touch-none place-items-center border-2 bg-pizarra-3 text-tiza active:cursor-grabbing",
                      m.forma === "redonda" ? "rounded-full" : "rounded-lg",
                      sel === m.id ? "z-10 border-[#e8a317] ring-4 ring-[#e8a317]/40" : "border-tiza-3",
                      numerosRepetidos.has(m.numero) && "border-[#e5484d]",
                    )}
                    style={{
                      left: m.x * u,
                      top: m.y * u,
                      width: m.ancho * u,
                      height: m.alto * u,
                      transform: `rotate(${m.rotacion}deg)`,
                    }}
                  >
                    <span
                      className="pointer-events-none text-center leading-none"
                      style={{ transform: `rotate(${-m.rotacion}deg)` }}
                    >
                      <span className="num block font-bold" style={{ fontSize: Math.max(14, Math.min(m.ancho, m.alto) * u * 0.34) }}>
                        {m.numero}
                      </span>
                      <span className="font-mono text-xs text-tiza-2">
                        {m.capacidad}
                        {Math.min(m.ancho, m.alto) * u >= 64 ? " lug." : ""}
                      </span>
                    </span>
                    {sel === m.id && (
                      <span
                        onPointerDown={(e) => empezar(e, m, "tamano")}
                        className="absolute -bottom-2 -right-2 size-5 cursor-nwse-resize rounded-sm border-2 border-pizarra bg-[#e8a317]"
                        aria-hidden
                        title="Arrastrá para cambiar el tamaño"
                      />
                    )}
                  </div>
                ));
              }}
            </Plano>
          </div>
        </section>

        {/* inspector */}
        <aside className="overflow-y-auto rounded-xl border border-pizarra-4 bg-pizarra-2 p-4">
          {!mesa ? (
            <p className="text-tiza-2">
              Tocá una mesa para editarla, o agregá una nueva con “Agregar mesa”. Doble clic (o el lápiz) en una zona para renombrarla.
            </p>
          ) : (
            <div className="space-y-4">
              <h2 className="font-display text-3xl font-bold uppercase">Mesa {mesa.numero}</h2>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="Número" valor={mesa.numero} min={1} max={999} paso={1} onChange={(v) => editarMesa(mesa.id, { numero: v })} />
                <Campo label="Lugares" valor={mesa.capacidad} min={1} max={30} paso={1} onChange={(v) => editarMesa(mesa.id, { capacidad: v })} />
              </div>
              {numerosRepetidos.has(mesa.numero) && (
                <p className="rounded bg-[#3a1512] px-2 py-1 text-sm font-bold text-[#ffc9c2]">Ese número ya lo usa otra mesa.</p>
              )}
              <div>
                <span className="mb-1 block text-xs font-bold uppercase tracking-widest text-tiza-2">Forma</span>
                <div className="grid grid-cols-3 gap-1 rounded-lg bg-pizarra-3 p-1">
                  {(Object.keys(PLANTILLAS) as Forma[]).map((f) => {
                    const Icon = PLANTILLAS[f].icon;
                    return (
                      <button
                        key={f}
                        type="button"
                        aria-pressed={mesa.forma === f}
                        aria-label={PLANTILLAS[f].label}
                        onClick={() =>
                          editarMesa(mesa.id, f === "redonda" ? { forma: f, alto: mesa.ancho } : { forma: f })
                        }
                        className={clsx(
                          "grid h-10 place-items-center rounded-md",
                          mesa.forma === f ? "bg-tiza text-pizarra" : "text-tiza-2 hover:text-tiza",
                        )}
                      >
                        <Icon className="size-5" />
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Campo label="X" valor={mesa.x} min={0} max={PLANO_W} paso={PASO} onChange={(v) => editarMesa(mesa.id, { x: v })} />
                <Campo label="Y" valor={mesa.y} min={0} max={PLANO_H} paso={PASO} onChange={(v) => editarMesa(mesa.id, { y: v })} />
                <Campo
                  label="Ancho"
                  valor={mesa.ancho}
                  min={1.5}
                  max={16}
                  paso={PASO}
                  onChange={(v) => editarMesa(mesa.id, mesa.forma === "redonda" ? { ancho: v, alto: v } : { ancho: v })}
                />
                <Campo
                  label="Alto"
                  valor={mesa.alto}
                  min={1.5}
                  max={16}
                  paso={PASO}
                  onChange={(v) => editarMesa(mesa.id, mesa.forma === "redonda" ? { ancho: v, alto: v } : { alto: v })}
                />
              </div>
              <div>
                <span className="mb-1 block text-xs font-bold uppercase tracking-widest text-tiza-2">Rotación</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => editarMesa(mesa.id, { rotacion: (mesa.rotacion + 345) % 360 })}
                    className="grid size-11 place-items-center rounded-md border border-pizarra-4 hover:bg-pizarra-3"
                    aria-label="Rotar 15° a la izquierda"
                  >
                    <RotateCcw className="size-5" />
                  </button>
                  <Campo
                    label="Grados"
                    oculto
                    valor={mesa.rotacion}
                    min={0}
                    max={359}
                    paso={1}
                    onChange={(v) => editarMesa(mesa.id, { rotacion: ((Math.round(v) % 360) + 360) % 360 })}
                  />
                  <button
                    type="button"
                    onClick={() => editarMesa(mesa.id, { rotacion: (mesa.rotacion + 15) % 360 })}
                    className="grid size-11 place-items-center rounded-md border border-pizarra-4 hover:bg-pizarra-3"
                    aria-label="Rotar 15° a la derecha"
                  >
                    <RotateCw className="size-5" />
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={duplicar}
                  className="flex h-11 items-center justify-center gap-2 rounded-md border border-pizarra-4 font-bold hover:bg-pizarra-3"
                >
                  <Copy className="size-4" aria-hidden /> Duplicar
                </button>
                <button
                  type="button"
                  onClick={() => setBorrar(true)}
                  className="flex h-11 items-center justify-center gap-2 rounded-md border border-[#e5484d] font-bold text-[#ff9b90] hover:bg-[#3a1512]"
                >
                  <Trash2 className="size-4" aria-hidden /> Borrar
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      <Confirmar
        open={borrar}
        onOpenChange={setBorrar}
        oscuro
        titulo={`¿Borrar la mesa ${mesa?.numero ?? ""}?`}
        detalle={<p>Se quita del plano cuando guardes. Podés deshacerlo con Ctrl+Z.</p>}
        confirmar="Borrar"
        peligro
        onConfirmar={eliminar}
      />
      <Confirmar
        open={borrarZona}
        onOpenChange={setBorrarZona}
        oscuro
        titulo={`¿Borrar la zona ${zonaActual?.nombre ?? ""}?`}
        detalle={<p>También se borran sus {enZona.length} mesas cuando guardes.</p>}
        confirmar="Borrar zona"
        peligro
        onConfirmar={() => {
          if (!zonaActual) return;
          if (enZona.some((m) => mesasDB.find((x) => x.id === m.id)?.cuenta_id)) {
            avisar("Esa zona tiene mesas ocupadas.", "error");
            return;
          }
          aplicar((e) => ({
            zonas: e.zonas.filter((z) => z.id !== zonaActual.id),
            mesas: e.mesas.filter((m) => m.zona_id !== zonaActual.id),
          }));
          setZonaId(estado.zonas.find((z) => z.id !== zonaActual.id)?.id ?? null);
          setSel(null);
        }}
      />
    </div>
  );
}

/** Mantiene la mesa dentro del lienzo y con medidas válidas. */
function ajustar(m: Mesa): Mesa {
  const ancho = clamp(m.ancho, 1.5, 16);
  const alto = clamp(m.forma === "redonda" ? ancho : m.alto, 1.5, 16);
  return {
    ...m,
    numero: clamp(Math.round(m.numero) || 1, 1, 999),
    capacidad: clamp(Math.round(m.capacidad) || 1, 1, 30),
    ancho,
    alto,
    x: clamp(m.x, 0, PLANO_W - ancho),
    y: clamp(m.y, 0, PLANO_H - alto),
  };
}

function Campo({
  label,
  valor,
  onChange,
  min,
  max,
  paso,
  oculto,
}: {
  label: string;
  valor: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  paso: number;
  oculto?: boolean;
}) {
  const [txt, setTxt] = useState(String(valor));
  useEffect(() => setTxt(String(valor)), [valor]);
  return (
    <label className="block min-w-0 flex-1">
      <span className={clsx("mb-1 block text-xs font-bold uppercase tracking-widest text-tiza-2", oculto && "sr-only")}>{label}</span>
      <input
        type="number"
        inputMode="decimal"
        value={txt}
        min={min}
        max={max}
        step={paso}
        onChange={(e) => setTxt(e.target.value)}
        onBlur={() => {
          const v = Number(txt);
          if (Number.isFinite(v) && v !== valor) onChange(v);
          else setTxt(String(valor));
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter") (e.target as HTMLInputElement).blur();
        }}
        className="h-11 w-full rounded-md border-2 border-pizarra-4 bg-pizarra-3 px-2 font-mono text-lg font-bold text-tiza"
      />
    </label>
  );
}
