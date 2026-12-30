"use client";

import clsx from "clsx";
import { ArrowLeft, Download, History, LoaderCircle, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { fechaLarga, hora, mensajeError, precio, tiempo } from "@/lib/format";
import { descargarPdfTurno } from "@/lib/pdfTurno";
import { useLocal } from "@/lib/store/local";
import { getSupabase } from "@/lib/supabase/client";
import { describirEvento, type EventoTurno, type ResumenTurno, type TipoEvento } from "@/lib/turnos";

const COLOR_EVENTO: Partial<Record<TipoEvento, string>> = {
  turno_iniciado: "bg-[#2fae5a]",
  turno_finalizado: "bg-[#e5484d]",
  mesa_abierta: "bg-[#5f9fd9]",
  pedido_enviado: "bg-[#f0a830]",
  pedido_listo: "bg-[#4fcf78]",
  cuenta_pedida: "bg-[#e47596]",
  mesa_cerrada: "bg-tiza",
};

export function ResumenTurnoVista({ id }: { id: string }) {
  const perfiles = useLocal((s) => s.perfiles);
  const [resumen, setResumen] = useState<ResumenTurno | null>(null);
  const [eventos, setEventos] = useState<EventoTurno[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [generando, setGenerando] = useState(false);

  useEffect(() => {
    const sb = getSupabase();
    (async () => {
      const { data: t, error: e1 } = await sb.from("turnos").select("cerrado_en, resumen").eq("id", id).maybeSingle();
      if (e1 || !t) return setError(e1 ? mensajeError(e1) : "Ese turno no existe.");
      // cerrado: el resumen quedó congelado al cierre; abierto: se calcula en vivo
      if (t.cerrado_en && t.resumen) setResumen(t.resumen as ResumenTurno);
      else {
        const { data, error } = await sb.rpc("resumen_turno", { p_turno: id });
        if (error) return setError(mensajeError(error));
        setResumen(data as ResumenTurno);
      }
      const { data: ev, error: e2 } = await sb
        .from("eventos_turno")
        .select("id, tipo, creado_en, actor_id, mozo_id, mesa_numero, monto, detalle")
        .eq("turno_id", id)
        .order("id")
        .limit(2000);
      if (e2) return setError(mensajeError(e2));
      setEventos((ev ?? []) as EventoTurno[]);
    })();
  }, [id]);

  const nombre = useMemo(() => (pid: string | null) => perfiles.find((p) => p.id === pid)?.nombre ?? "—", [perfiles]);

  if (error) {
    return (
      <main className="mx-auto max-w-3xl p-8">
        <p role="alert" className="rounded-lg bg-[#3a1512] p-4 font-bold text-[#ffc9c2]">
          {error}
        </p>
        <Link href="/pc" className="mt-4 inline-flex h-11 items-center gap-2 font-bold text-tiza-2 underline">
          <ArrowLeft className="size-4" aria-hidden /> Volver al salón
        </Link>
      </main>
    );
  }
  if (!resumen) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <LoaderCircle className="size-10 animate-spin text-tiza-3" aria-label="Cargando resumen" />
      </main>
    );
  }

  const t = resumen.turno;
  const tot = resumen.totales;
  const maxProd = Math.max(1, ...resumen.productos.map((p) => p.cantidad));

  return (
    <main className="mx-auto max-w-6xl px-3 pb-16 sm:px-6">
      <header className="flex flex-wrap items-center gap-4 py-4">
        <Link href="/pc" className="flex h-11 items-center gap-2 rounded-md px-2 font-bold text-tiza-2 hover:bg-pizarra-3 hover:text-tiza">
          <ArrowLeft className="size-5" aria-hidden /> Volver al salón
        </Link>
        <Link href="/pc/turnos" className="flex h-11 items-center gap-2 rounded-md px-2 font-bold text-tiza-2 hover:bg-pizarra-3 hover:text-tiza">
          <History className="size-5" aria-hidden /> Historial
        </Link>
        <button
          type="button"
          disabled={generando}
          onClick={async () => {
            setGenerando(true);
            try {
              await descargarPdfTurno(resumen, eventos, nombre);
            } finally {
              setGenerando(false);
            }
          }}
          className="ml-auto flex h-12 items-center gap-2 rounded-lg bg-rojo px-5 font-display text-xl font-bold uppercase tracking-wide text-white hover:bg-rojo-2 disabled:opacity-60"
        >
          {generando ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <Download className="size-5" aria-hidden />}
          Descargar PDF
        </button>
      </header>

      {/* ticket de cierre */}
      <section className="perforado rounded-b-xl bg-pizarra-2 px-6 pb-6 pt-8 [--perf:var(--color-pizarra)]">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.25em] text-[#f5b84a]">
          {t.cerrado_en ? "Cierre de turno" : "Turno en curso"}
        </p>
        <h1 className="mt-1 font-display text-3xl font-extrabold uppercase leading-none sm:text-5xl">{fechaLarga(t.iniciado_en)}</h1>
        <p className="mt-2 text-tiza-2">
          De <b className="text-tiza">{hora(t.iniciado_en)}</b>
          {t.iniciado_por ? ` (${t.iniciado_por})` : ""} a{" "}
          <b className="text-tiza">{t.cerrado_en ? hora(t.cerrado_en) : "ahora"}</b>
          {t.cerrado_por ? ` (${t.cerrado_por})` : ""} · {tiempo(t.duracion_min)}
        </p>

        <dl className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-5">
          <Kpi titulo="Facturado" valor={precio(tot.facturado)} grande />
          <Kpi titulo="Vendido" valor={precio(tot.vendido)} />
          <Kpi titulo="Ticket promedio" valor={precio(tot.ticket_promedio)} />
          <Kpi titulo="Mesas cerradas" valor={`${tot.mesas_cerradas} / ${tot.mesas_abiertas}`} />
          <Kpi titulo="Comensales" valor={String(tot.comensales)} />
          <Kpi titulo="Pedidos" valor={String(tot.pedidos)} />
          <Kpi titulo="Ítems" valor={String(tot.items)} />
          <Kpi titulo="Cuentas pedidas" valor={String(tot.cuentas_pedidas)} />
          <Kpi titulo="Cocina (promedio)" valor={`${tot.cocina_prom_min} min`} />
          <Kpi titulo="Pedidos listos" valor={String(tot.pedidos_listos)} />
        </dl>
        {resumen.abiertas_al_cierre > 0 && (
          <p className="mt-4 flex items-center gap-2 rounded-md bg-[#3d2b0c] px-3 py-2 font-bold text-[#ffd58a]">
            <TriangleAlert className="size-5" aria-hidden /> {resumen.abiertas_al_cierre} mesa(s) quedaron abiertas al cierre.
          </p>
        )}
        <p className="mt-3 text-xs text-tiza-3">
          Vendido = lo enviado a cocina en el turno. Facturado = lo cobrado al cerrar mesas en el turno.
        </p>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-pizarra-4 bg-pizarra-2 p-5">
          <h2 className="mb-3 font-display text-2xl font-bold uppercase">Por mozo</h2>
          {resumen.por_mozo.length === 0 && <p className="text-tiza-3">Sin ventas registradas en el turno.</p>}
          <div className="-mx-1 overflow-x-auto px-1">
          <table className={clsx("w-full min-w-[440px] text-left", resumen.por_mozo.length === 0 && "hidden")}>
            <thead className="text-xs uppercase tracking-widest text-tiza-2">
              <tr>
                <th className="py-1">Mozo</th>
                <th className="py-1 text-center">Pedidos</th>
                <th className="py-1 text-center">Mesas</th>
                <th className="py-1 text-right">Vendido</th>
                <th className="py-1 text-right">Facturado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-pizarra-4">
              {resumen.por_mozo.map((m) => (
                <tr key={m.mozo}>
                  <td className="py-2 font-bold">
                    <span className="mr-2 inline-block size-3 rounded-full align-middle" style={{ background: m.color }} aria-hidden />
                    {m.mozo}
                  </td>
                  <td className="py-2 text-center font-mono">{m.pedidos}</td>
                  <td className="py-2 text-center font-mono">{m.mesas_cerradas}</td>
                  <td className="py-2 text-right font-mono">{precio(m.vendido)}</td>
                  <td className="py-2 text-right font-mono font-bold">{precio(m.facturado)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </section>

        <section className="rounded-xl border border-pizarra-4 bg-pizarra-2 p-5">
          <h2 className="mb-3 font-display text-2xl font-bold uppercase">Lo más pedido</h2>
          {resumen.productos.length === 0 && <p className="text-tiza-3">Todavía no hay pedidos en el turno.</p>}
          <ol className="space-y-2">
            {resumen.productos.map((p) => (
              <li key={p.nombre}>
                <div className="flex justify-between gap-3 text-sm">
                  <span className="font-bold">{p.nombre}</span>
                  <span className="font-mono text-tiza-2">
                    {p.cantidad} · {precio(p.monto)}
                  </span>
                </div>
                <div className="mt-1 h-2 rounded-full bg-pizarra-4">
                  <div className="h-2 rounded-full bg-[#f0a830]" style={{ width: `${(p.cantidad / maxProd) * 100}%` }} />
                </div>
              </li>
            ))}
          </ol>
        </section>
      </div>

      <section className="mt-6 rounded-xl border border-pizarra-4 bg-pizarra-2 p-5">
        <h2 className="mb-3 font-display text-2xl font-bold uppercase">
          Movimientos <span className="font-mono text-base text-tiza-3">({eventos.length})</span>
        </h2>
        <ol className="max-h-[480px] space-y-1 overflow-y-auto pr-2">
          {eventos.map((e) => (
            <li key={e.id} className="flex items-center gap-3 border-b border-pizarra-3 py-1.5 last:border-0">
              <span className="w-12 shrink-0 font-mono text-sm text-tiza-2">{hora(e.creado_en)}</span>
              <span className={clsx("size-2.5 shrink-0 rounded-full", COLOR_EVENTO[e.tipo] ?? "bg-tiza-3")} aria-hidden />
              <span>{describirEvento(e, nombre)}</span>
            </li>
          ))}
        </ol>
      </section>
    </main>
  );
}

function Kpi({ titulo, valor, grande }: { titulo: string; valor: string; grande?: boolean }) {
  return (
    <div className={clsx("rounded-lg bg-pizarra-3 px-3 py-3", grande && "ring-2 ring-[#f0a830]")}>
      <dt className="text-xs font-bold uppercase tracking-widest text-tiza-2">{titulo}</dt>
      <dd className={clsx("mt-1 font-mono font-bold", grande ? "text-2xl text-[#f5b84a]" : "text-xl")}>{valor}</dd>
    </div>
  );
}
