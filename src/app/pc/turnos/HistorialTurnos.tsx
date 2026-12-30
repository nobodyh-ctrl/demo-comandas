"use client";

import { ArrowLeft, ChevronRight, LoaderCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { fechaCorta, hora, mensajeError, precio, tiempo } from "@/lib/format";
import { getSupabase } from "@/lib/supabase/client";
import type { ResumenTurno } from "@/lib/turnos";

interface Fila {
  id: string;
  iniciado_en: string;
  cerrado_en: string | null;
  resumen: ResumenTurno | null;
}

export function HistorialTurnos() {
  const [filas, setFilas] = useState<Fila[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void getSupabase()
      .from("turnos")
      .select("id, iniciado_en, cerrado_en, resumen")
      .order("iniciado_en", { ascending: false })
      .limit(60)
      .then(({ data, error }) => (error ? setError(mensajeError(error)) : setFilas((data ?? []) as Fila[])));
  }, []);

  return (
    <main className="mx-auto max-w-4xl px-3 pb-16 sm:px-6">
      <header className="flex items-center gap-4 py-4">
        <Link href="/pc" className="flex h-11 items-center gap-2 rounded-md px-2 font-bold text-tiza-2 hover:bg-pizarra-3 hover:text-tiza">
          <ArrowLeft className="size-5" aria-hidden /> Volver al salón
        </Link>
        <h1 className="font-display text-4xl font-extrabold uppercase tracking-wide">Turnos</h1>
      </header>

      {error && (
        <p role="alert" className="rounded-lg bg-[#3a1512] p-4 font-bold text-[#ffc9c2]">
          {error}
        </p>
      )}
      {!filas && !error && <LoaderCircle className="mx-auto mt-10 size-8 animate-spin text-tiza-3" aria-label="Cargando" />}
      {filas?.length === 0 && <p className="text-tiza-2">Todavía no hay turnos. Se crean con “Iniciar turno” en el salón.</p>}

      <ul className="divide-y divide-pizarra-4 rounded-xl border border-pizarra-4 bg-pizarra-2">
        {filas?.map((f) => (
          <li key={f.id}>
            <Link href={`/pc/turnos/${f.id}`} className="flex items-center gap-4 px-5 py-4 hover:bg-pizarra-3">
              <span className={`size-3 shrink-0 rounded-full ${f.cerrado_en ? "bg-tiza-3" : "bg-[#2fae5a]"}`} aria-hidden />
              <div className="min-w-0 flex-1">
                <p className="font-bold capitalize">{fechaCorta(f.iniciado_en)}</p>
                <p className="text-sm text-tiza-2">
                  {hora(f.iniciado_en)} a {f.cerrado_en ? hora(f.cerrado_en) : "ahora"}
                  {f.resumen ? ` · ${tiempo(f.resumen.turno.duracion_min)} · ${f.resumen.totales.mesas_cerradas} mesas` : ""}
                </p>
              </div>
              <span className="font-mono text-lg font-bold">
                {f.cerrado_en ? (f.resumen ? precio(f.resumen.totales.facturado) : "") : <span className="text-[#6fe095]">En curso</span>}
              </span>
              <ChevronRight className="size-5 text-tiza-3" aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
