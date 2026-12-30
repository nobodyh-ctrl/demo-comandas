"use client";

import clsx from "clsx";
import { ArrowLeft, ImageUp, KeyRound, LoaderCircle, RotateCcw, Search, UserPlus } from "lucide-react";
import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import { Confirmar } from "@/components/Confirmar";
import { AvatarMozo } from "@/components/MenuPerfil";
import { fotoUrl } from "@/lib/env";
import { mensajeError, normalizar } from "@/lib/format";
import { avisar } from "@/lib/store/avisos";
import { sincronizar, useLocal } from "@/lib/store/local";
import { getSupabase } from "@/lib/supabase/client";
import type { Perfil, Producto } from "@/lib/types";
import { cambiarPin, crearMozo } from "./actions";

type Tab = "carta" | "mozos" | "demo";

export function Administracion() {
  const [tab, setTab] = useState<Tab>("carta");
  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-3 pb-12 sm:px-6">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-1 py-4">
        <Link href="/pc" className="flex h-11 items-center gap-2 rounded-md px-2 font-bold text-tiza-2 hover:bg-pizarra-3 hover:text-tiza">
          <ArrowLeft className="size-5" aria-hidden /> Volver
        </Link>
        <h1 className="font-display text-3xl font-extrabold uppercase tracking-wide sm:text-4xl">Administración</h1>
      </header>
      <div role="tablist" className="mb-6 flex gap-1 border-b border-pizarra-4">
        {(
          [
            ["carta", "Carta"],
            ["mozos", "Mozos"],
            ["demo", "Demo"],
          ] as const
        ).map(([v, l]) => (
          <button
            key={v}
            role="tab"
            aria-selected={tab === v}
            onClick={() => setTab(v)}
            className={clsx(
              "h-12 border-b-4 px-5 font-display text-xl font-bold uppercase tracking-wide",
              tab === v ? "border-[#e8a317] text-tiza" : "border-transparent text-tiza-3 hover:text-tiza",
            )}
          >
            {l}
          </button>
        ))}
      </div>
      {tab === "carta" && <Carta />}
      {tab === "mozos" && <Mozos />}
      {tab === "demo" && <Demo />}
    </div>
  );
}

/* -------------------------------- Carta -------------------------------- */

function Carta() {
  const { productos, categorias } = useLocal();
  const [q, setQ] = useState("");
  const filtrados = useMemo(
    () => productos.filter((p) => !q || normalizar(p.nombre).includes(normalizar(q))),
    [productos, q],
  );

  return (
    <section className="space-y-6">
      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-5 -translate-y-1/2 text-tiza-3" aria-hidden />
        <input
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Buscar producto…"
          aria-label="Buscar producto"
          className="h-12 w-full rounded-lg border-2 border-pizarra-4 bg-pizarra-2 pl-10 pr-3 text-tiza"
        />
      </div>
      {categorias.map((c) => {
        const ps = filtrados.filter((p) => p.categoria_id === c.id);
        if (!ps.length) return null;
        return (
          <div key={c.id}>
            <h2 className="mb-2 flex items-center gap-2 font-display text-2xl font-bold uppercase tracking-wide">
              {c.nombre}
              <span className="rounded bg-pizarra-3 px-2 py-0.5 font-mono text-xs uppercase text-tiza-2">{c.destino}</span>
            </h2>
            <ul className="divide-y divide-pizarra-4 rounded-xl border border-pizarra-4 bg-pizarra-2">
              {ps.map((p) => (
                <FilaProducto key={p.id} p={p} />
              ))}
            </ul>
          </div>
        );
      })}
      <p className="text-xs text-tiza-3">Fotos: Freepik · Magnific</p>
    </section>
  );
}

function FilaProducto({ p }: { p: Producto }) {
  const [precioTxt, setPrecioTxt] = useState(String(p.precio));
  const [subiendo, setSubiendo] = useState(false);
  const foto = fotoUrl(p.foto_url);

  const actualizar = async (cambios: Partial<Producto>) => {
    const { error } = await getSupabase().from("productos").update(cambios).eq("id", p.id);
    if (error) avisar(mensajeError(error), "error");
    else avisar("Guardado", "ok");
    void sincronizar().catch(() => undefined);
  };

  const subirFoto = async (f: File) => {
    if (!/^image\/(webp|jpeg|png)$/.test(f.type)) return avisar("La foto tiene que ser WebP, JPG o PNG.", "error");
    if (f.size > 2 * 1024 * 1024) return avisar("La foto pesa más de 2 MB.", "error");
    setSubiendo(true);
    const ext = f.type === "image/webp" ? "webp" : f.type === "image/png" ? "png" : "jpg";
    const path = `${p.slug}-${Date.now()}.${ext}`;
    const { error } = await getSupabase().storage.from("productos").upload(path, f, { contentType: f.type, cacheControl: "604800" });
    setSubiendo(false);
    if (error) return avisar(mensajeError(error), "error");
    await actualizar({ foto_url: path });
  };

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-3 py-2 sm:px-4">
      <label className="relative grid size-14 shrink-0 cursor-pointer place-items-center overflow-hidden rounded-lg bg-pizarra-3" title="Cambiar foto">
        {foto ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={foto} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <ImageUp className="size-5 text-tiza-3" aria-hidden />
        )}
        {subiendo && (
          <span className="absolute inset-0 grid place-items-center bg-pizarra/70">
            <LoaderCircle className="size-5 animate-spin" aria-hidden />
          </span>
        )}
        <input
          type="file"
          accept="image/webp,image/jpeg,image/png"
          className="sr-only"
          aria-label={`Foto de ${p.nombre}`}
          onChange={(e) => e.target.files?.[0] && subirFoto(e.target.files[0])}
        />
      </label>
      <div className="min-w-0 flex-1">
        <p className={clsx("font-bold", !p.disponible && "text-tiza-3 line-through")}>{p.nombre}</p>
        <p className="truncate text-sm text-tiza-3">{p.alias.join(", ")}</p>
      </div>
      <label className="flex items-center gap-2">
        <span className="sr-only">Precio de {p.nombre}</span>
        <span className="font-mono text-tiza-2">$</span>
        <input
          type="number"
          min={0}
          step={100}
          value={precioTxt}
          onChange={(e) => setPrecioTxt(e.target.value)}
          onBlur={() => {
            const v = Number(precioTxt);
            if (!Number.isFinite(v) || v < 0) return setPrecioTxt(String(p.precio));
            if (v !== p.precio) void actualizar({ precio: v });
          }}
          className="h-11 w-28 rounded-md border-2 border-pizarra-4 bg-pizarra-3 px-2 text-right font-mono font-bold text-tiza"
        />
      </label>
      <button
        type="button"
        role="switch"
        aria-checked={p.disponible}
        aria-label={`${p.nombre} disponible`}
        onClick={() => actualizar({ disponible: !p.disponible })}
        className={clsx(
          "flex h-11 w-36 items-center justify-center gap-2 rounded-md text-sm font-bold",
          p.disponible ? "bg-[#0f3a1f] text-[#cff7da]" : "bg-[#3a1512] text-[#ffc9c2]",
        )}
      >
        <span className={clsx("size-2.5 rounded-full", p.disponible ? "bg-[#4fcf78]" : "bg-[#e5484d]")} aria-hidden />
        {p.disponible ? "Disponible" : "Sin stock"}
      </button>
    </li>
  );
}

/* -------------------------------- Mozos -------------------------------- */

const COLORES = ["#C2410C", "#1D4ED8", "#0F766E", "#A16207", "#BE185D", "#4D7C0F", "#0E7490", "#57534E"];

function Mozos() {
  const perfiles = useLocal((s) => s.perfiles);
  const mozos = perfiles.filter((p) => p.rol === "mozo");
  const [form, setForm] = useState({ nombre: "", codigo: "", pin: "", color: COLORES[3]! });
  const [error, setError] = useState<string | null>(null);
  const [pendiente, start] = useTransition();

  const crear = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    start(async () => {
      const r = await crearMozo(form);
      if (!r.ok) return setError(r.error);
      avisar(`Mozo ${form.codigo} creado`, "ok");
      setForm({ nombre: "", codigo: "", pin: "", color: COLORES[(mozos.length + 1) % COLORES.length]! });
      await sincronizar().catch(() => undefined);
    });
  };

  return (
    <section className="grid gap-8 lg:grid-cols-[1fr_380px]">
      <ul className="divide-y divide-pizarra-4 rounded-xl border border-pizarra-4 bg-pizarra-2">
        {mozos.map((m) => (
          <FilaMozo key={m.id} m={m} />
        ))}
      </ul>

      <form onSubmit={crear} className="space-y-4 rounded-xl border border-pizarra-4 bg-pizarra-2 p-5">
        <h2 className="font-display text-2xl font-bold uppercase">Nuevo mozo</h2>
        <Input label="Nombre y apellido" value={form.nombre} onChange={(v) => setForm({ ...form, nombre: v })} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Código" numeric value={form.codigo} onChange={(v) => setForm({ ...form, codigo: v.replace(/\D/g, "") })} />
          <Input label="Contraseña (números)" numeric value={form.pin} onChange={(v) => setForm({ ...form, pin: v.replace(/\D/g, "") })} />
        </div>
        <fieldset>
          <legend className="mb-1.5 text-xs font-bold uppercase tracking-widest text-tiza-2">Color en el plano</legend>
          <div className="flex flex-wrap gap-2">
            {COLORES.map((c) => (
              <button
                key={c}
                type="button"
                aria-pressed={form.color === c}
                aria-label={`Color ${c}`}
                onClick={() => setForm({ ...form, color: c })}
                className={clsx("size-10 rounded-full ring-offset-2 ring-offset-pizarra-2", form.color === c && "ring-4 ring-tiza")}
                style={{ background: c }}
              />
            ))}
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="rounded bg-[#3a1512] px-3 py-2 font-bold text-[#ffc9c2]">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={pendiente}
          className="flex h-12 w-full items-center justify-center gap-2 rounded-md bg-rojo font-bold text-white hover:bg-rojo-2 disabled:opacity-50"
        >
          {pendiente ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <UserPlus className="size-5" aria-hidden />}
          Crear mozo
        </button>
      </form>
    </section>
  );
}

function FilaMozo({ m }: { m: Perfil }) {
  const [pin, setPin] = useState("");
  const [editandoPin, setEditandoPin] = useState(false);
  const [pendiente, start] = useTransition();

  const toggleActivo = async () => {
    const { error } = await getSupabase().from("perfiles").update({ activo: !m.activo }).eq("id", m.id);
    if (error) avisar(mensajeError(error), "error");
    void sincronizar().catch(() => undefined);
  };

  return (
    <li className="flex flex-wrap items-center gap-4 px-4 py-3">
      <AvatarMozo perfil={m} />
      <div className="min-w-0 flex-1">
        <p className={clsx("font-bold", !m.activo && "text-tiza-3 line-through")}>{m.nombre}</p>
        <p className="font-mono text-sm text-tiza-2">Código {m.codigo_mozo}</p>
      </div>
      {editandoPin ? (
        <form
          className="flex items-center gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            start(async () => {
              const r = await cambiarPin({ id: m.id, pin });
              if (!r.ok) return avisar(r.error, "error");
              avisar("Contraseña cambiada", "ok");
              setPin("");
              setEditandoPin(false);
            });
          }}
        >
          <input
            autoFocus
            inputMode="numeric"
            value={pin}
            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 8))}
            aria-label={`Nueva contraseña de ${m.nombre}`}
            className="h-10 w-28 rounded-md border-2 border-pizarra-4 bg-pizarra-3 px-2 font-mono text-tiza"
          />
          <button type="submit" disabled={pendiente} className="h-10 rounded-md bg-tiza px-3 font-bold text-pizarra">
            Guardar
          </button>
        </form>
      ) : (
        <button
          type="button"
          onClick={() => setEditandoPin(true)}
          className="flex h-10 items-center gap-2 rounded-md border border-pizarra-4 px-3 text-sm font-bold hover:bg-pizarra-3"
        >
          <KeyRound className="size-4" aria-hidden /> Contraseña
        </button>
      )}
      <button
        type="button"
        role="switch"
        aria-checked={m.activo}
        aria-label={`${m.nombre} activo`}
        onClick={toggleActivo}
        className={clsx(
          "h-10 w-28 rounded-md text-sm font-bold",
          m.activo ? "bg-[#0f3a1f] text-[#cff7da]" : "bg-pizarra-4 text-tiza-2",
        )}
      >
        {m.activo ? "Activo" : "Inactivo"}
      </button>
    </li>
  );
}

function Input({ label, value, onChange, numeric }: { label: string; value: string; onChange: (v: string) => void; numeric?: boolean }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-xs font-bold uppercase tracking-widest text-tiza-2">{label}</span>
      <input
        value={value}
        inputMode={numeric ? "numeric" : undefined}
        onChange={(e) => onChange(e.target.value)}
        className="h-12 w-full rounded-md border-2 border-pizarra-4 bg-pizarra-3 px-3 text-tiza"
      />
    </label>
  );
}

/* --------------------------------- Demo -------------------------------- */

function Demo() {
  const [confirmar, setConfirmar] = useState(false);
  const [cargando, setCargando] = useState(false);
  return (
    <section className="max-w-xl space-y-4">
      <h2 className="font-display text-2xl font-bold uppercase">Reiniciar demo</h2>
      <p className="text-tiza-2">
        Vuelve todo al estado inicial: plano original, carta con precios y stock de fábrica, y las mesas de ejemplo con pedidos en
        distintos estados. Los usuarios no se tocan.
      </p>
      <button
        type="button"
        disabled={cargando}
        onClick={() => setConfirmar(true)}
        className="flex h-14 items-center gap-2 rounded-lg bg-rojo px-6 font-display text-xl font-bold uppercase tracking-wide text-white hover:bg-rojo-2 disabled:opacity-50"
      >
        {cargando ? <LoaderCircle className="size-5 animate-spin" aria-hidden /> : <RotateCcw className="size-5" aria-hidden />}
        Reiniciar demo
      </button>
      <Confirmar
        open={confirmar}
        onOpenChange={setConfirmar}
        oscuro
        titulo="¿Reiniciar la demo?"
        detalle={<p>Se borran todas las mesas abiertas y los pedidos de hoy. No se puede deshacer.</p>}
        confirmar="Reiniciar"
        peligro
        onConfirmar={async () => {
          setCargando(true);
          const { error } = await getSupabase().rpc("reiniciar_demo");
          setCargando(false);
          if (error) return avisar(mensajeError(error), "error");
          avisar("Demo reiniciada: todo listo para mostrar", "ok");
          void sincronizar().catch(() => undefined);
        }}
      />
    </section>
  );
}
