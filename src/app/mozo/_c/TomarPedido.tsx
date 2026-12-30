"use client";

import clsx from "clsx";
import { Flame, Plus, Search, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { crearBuscador } from "@/lib/buscador";
import { precio } from "@/lib/format";
import { useCarrito } from "@/lib/store/carrito";
import { useLocal } from "@/lib/store/local";
import type { MesaEstado, Producto } from "@/lib/types";
import { BarraCarrito } from "./Carrito";
import { EstadoEnvios } from "./EstadoEnvios";
import { ProductoSheet } from "./ProductoSheet";

const MAS_PEDIDOS = "__mas__";
const PREF_FOCO = "comandas-foco-auto";

export function TomarPedido({ mesa }: { mesa: MesaEstado }) {
  const cuentaId = mesa.cuenta_id!;
  const productos = useLocal((s) => s.productos);
  const categorias = useLocal((s) => s.categorias);
  const lineas = useCarrito((s) => s.porCuenta[cuentaId]);
  const agregar = useCarrito((s) => s.agregar);

  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>(MAS_PEDIDOS);
  const [detalle, setDetalle] = useState<Producto | null>(null);
  const [recien, setRecien] = useState<string | null>(null);
  const [focoAuto, setFocoAuto] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    try {
      const v = localStorage.getItem(PREF_FOCO) === "1";
      setFocoAuto(v);
      if (v) input.current?.focus();
    } catch {}
  }, []);

  const buscar = useMemo(() => crearBuscador(productos), [productos]);

  const lista = useMemo(() => {
    if (q.trim()) return buscar(q);
    if (cat === MAS_PEDIDOS) {
      return [...productos]
        .filter((p) => p.disponible)
        .sort((a, b) => b.veces_pedido - a.veces_pedido)
        .slice(0, 10);
    }
    return productos.filter((p) => p.categoria_id === cat).sort((a, b) => Number(b.disponible) - Number(a.disponible));
  }, [q, cat, productos, buscar]);

  const cantidadEnCarrito = (id: string) => (lineas ?? []).filter((l) => l.producto_id === id).reduce((n, l) => n + l.cantidad, 0);

  const sumar = (p: Producto) => {
    if (!p.disponible) return;
    agregar(cuentaId, p.id);
    try {
      navigator.vibrate?.(12);
    } catch {}
    setRecien(p.id);
    setTimeout(() => setRecien((r) => (r === p.id ? null : r)), 450);
  };

  return (
    <>
      <div className="sticky top-[var(--alto-header,0px)] z-10 space-y-2 border-b border-linea bg-papel px-4 pb-2 pt-3">
        <EstadoEnvios cuentaId={cuentaId} />
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-6 -translate-y-1/2 text-tinta-3" aria-hidden />
          <input
            ref={input}
            type="search"
            inputMode="search"
            enterKeyHint="search"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="Buscar: mila, muzza, coca…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-14 w-full rounded-lg border-2 border-tinta bg-white pl-11 pr-12 text-xl placeholder:text-tinta-3 focus:border-rojo focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            aria-label="Buscar producto"
          />
          {q && (
            <button
              type="button"
              onClick={() => {
                setQ("");
                input.current?.focus();
              }}
              className="absolute right-1 top-1 grid size-12 place-items-center text-tinta-2"
              aria-label="Borrar búsqueda"
            >
              <X className="size-6" />
            </button>
          )}
        </div>

        <div className="sin-barra -mx-4 flex gap-2 overflow-x-auto px-4 pb-1" role="tablist" aria-label="Categorías">
          <Chip activo={!q && cat === MAS_PEDIDOS} onClick={() => { setQ(""); setCat(MAS_PEDIDOS); }}>
            <Flame className="size-4" aria-hidden /> Más pedidos
          </Chip>
          {categorias.map((c) => (
            <Chip key={c.id} activo={!q && cat === c.id} onClick={() => { setQ(""); setCat(c.id); }}>
              {c.nombre}
            </Chip>
          ))}
        </div>
      </div>

      <main className="flex-1 px-4 pb-32">
        {q && lista.length === 0 && (
          <p className="py-10 text-center text-lg text-tinta-2">
            No encontramos <b>“{q}”</b>. Probá con otra palabra o elegí una categoría.
          </p>
        )}
        <ul className="divide-y divide-linea">
          {lista.map((p) => {
            const n = cantidadEnCarrito(p.id);
            return (
              <li key={p.id} className={clsx("flex items-center gap-2 py-1.5", !p.disponible && "opacity-45")}>
                <button
                  type="button"
                  onClick={() => p.disponible && setDetalle(p)}
                  disabled={!p.disponible}
                  className="flex min-h-14 min-w-0 flex-1 flex-col justify-center py-1 text-left"
                >
                  <span className="text-[17px] font-bold leading-tight">{p.nombre}</span>
                  <span className="font-mono text-[15px] font-bold text-tinta-2">
                    {p.disponible ? precio(p.precio) : "Sin stock"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => sumar(p)}
                  disabled={!p.disponible}
                  className={clsx(
                    "relative grid size-14 shrink-0 place-items-center rounded-lg text-white transition active:scale-90",
                    p.disponible ? "bg-tinta" : "bg-tinta-3",
                    recien === p.id && "animate-pop",
                  )}
                  aria-label={p.disponible ? `Agregar ${p.nombre}` : `${p.nombre}, sin stock`}
                >
                  <Plus className="size-7" strokeWidth={3} aria-hidden />
                  {n > 0 && (
                    <span className="num absolute -right-1.5 -top-1.5 grid min-w-7 place-items-center rounded-full border-2 border-papel bg-rojo px-1 text-base font-bold leading-6">
                      {n}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>

        <label className="mt-6 flex min-h-12 items-center gap-3 text-sm text-tinta-2">
          <input
            type="checkbox"
            checked={focoAuto}
            onChange={(e) => {
              setFocoAuto(e.target.checked);
              try {
                localStorage.setItem(PREF_FOCO, e.target.checked ? "1" : "0");
              } catch {}
            }}
            className="size-5 accent-[var(--color-rojo)]"
          />
          Abrir el teclado del buscador al entrar a una mesa
        </label>
      </main>

      <BarraCarrito mesa={mesa} />
      <ProductoSheet producto={detalle} cuentaId={cuentaId} onClose={() => setDetalle(null)} />
    </>
  );
}

function Chip({ activo, onClick, children }: { activo: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={activo}
      onClick={onClick}
      className={clsx(
        "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border-2 px-4 font-bold",
        activo ? "border-tinta bg-tinta text-papel" : "border-linea bg-white text-tinta",
      )}
    >
      {children}
    </button>
  );
}
