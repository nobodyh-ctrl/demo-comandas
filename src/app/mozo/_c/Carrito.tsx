"use client";

import clsx from "clsx";
import { ChefHat, Clock, Minus, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { precio } from "@/lib/format";
import { useCarrito } from "@/lib/store/carrito";
import { procesarCola, useCola } from "@/lib/store/cola";
import { useLocal } from "@/lib/store/local";
import type { MesaEstado } from "@/lib/types";
import { uuid } from "@/lib/uuid";
import { NOTAS_RAPIDAS } from "./notas";

export function BarraCarrito({ mesa }: { mesa: MesaEstado }) {
  const cuentaId = mesa.cuenta_id!;
  const lineas = useCarrito((s) => s.porCuenta[cuentaId]) ?? [];
  const { cambiar, setNota, quitar, vaciar } = useCarrito();
  const encolar = useCola((s) => s.encolar);
  const productos = useLocal((s) => s.productos);
  const turno = useLocal((s) => s.turno);
  const categorias = useLocal((s) => s.categorias);
  const [abierto, setAbierto] = useState(false);
  const [escudo, setEscudo] = useState(false);
  const enviando = useRef(false);

  const prod = (id: string) => productos.find((p) => p.id === id);
  const items = lineas.reduce((n, l) => n + l.cantidad, 0);
  const total = lineas.reduce((t, l) => t + (prod(l.producto_id)?.precio ?? 0) * l.cantidad, 0);

  const enviar = () => {
    // anti doble toque: un solo envío por carrito; además el client_id hace idempotente al servidor
    if (enviando.current || !lineas.length || !turno) return; // sin turno activo no se envía (la base también lo bloquea)
    enviando.current = true;
    encolar({
      client_id: uuid(),
      cuenta_id: cuentaId,
      mesa_numero: mesa.numero,
      items: lineas.map((l) => ({ producto_id: l.producto_id, cantidad: l.cantidad, nota: l.nota })),
    });
    vaciar(cuentaId);
    setAbierto(false);
    // el segundo toque de un doble toque no debe caer en la lista que queda debajo
    setEscudo(true);
    setTimeout(() => setEscudo(false), 700);
    try {
      navigator.vibrate?.(30);
    } catch {}
    void procesarCola();
    setTimeout(() => (enviando.current = false), 800);
  };

  if (!items) return escudo ? <div className="fixed inset-0 z-[80]" aria-hidden /> : null;

  return (
    <>
      <div className="pb-seguro fixed inset-x-0 bottom-0 z-30 border-t-2 border-tinta bg-papel px-3 pt-3">
        <button
          type="button"
          onClick={() => setAbierto(true)}
          className="flex h-16 w-full animate-subir items-center gap-3 rounded-lg bg-tinta px-4 text-papel"
        >
          <span className="num grid size-10 place-items-center rounded-full bg-rojo text-2xl font-bold">{items}</span>
          <span className="text-left font-bold leading-tight">
            {items === 1 ? "ítem" : "ítems"}
            <span className="block font-mono text-lg">{precio(total)}</span>
          </span>
          <span className="ml-auto font-display text-2xl font-bold uppercase tracking-wide">Revisar</span>
        </button>
      </div>

      <Sheet
        open={abierto}
        onOpenChange={setAbierto}
        titulo={
          <span className="font-display text-3xl font-extrabold uppercase leading-none">
            Mesa {mesa.numero} <span className="text-tinta-3">· pedido</span>
          </span>
        }
        pie={
          <div className="space-y-3">
            <div className="flex items-baseline justify-between">
              <span className="font-display text-xl font-bold uppercase">Total</span>
              <span className="font-mono text-2xl font-bold">{precio(total)}</span>
            </div>
            {!turno && (
              <p role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-[#c27a00] bg-[#fbe3b5] px-3 py-2 font-bold text-[#6b3d00]">
                <Clock className="mt-0.5 size-5 shrink-0" aria-hidden />
                No hay un turno activo. Pedile a cocina que inicie el turno para poder enviar.
              </p>
            )}
            <button
              type="button"
              onClick={enviar}
              disabled={!turno}
              className="flex h-16 w-full items-center justify-center gap-3 rounded-lg bg-rojo font-display text-2xl font-bold uppercase tracking-wide text-white shadow-[0_4px_0_var(--color-rojo-2)] active:translate-y-1 active:shadow-none disabled:bg-tinta-3 disabled:shadow-none"
            >
              <ChefHat className="size-7" aria-hidden /> Enviar a cocina
            </button>
          </div>
        }
      >
        <ul className="divide-y divide-dashed divide-linea pb-2">
          {lineas.map((l) => {
            const p = prod(l.producto_id);
            const destino = categorias.find((c) => c.id === p?.categoria_id)?.destino ?? "cocina";
            return (
              <li key={l.key} className="py-3">
                <div className="flex items-center gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="font-bold leading-tight">{p?.nombre ?? "Producto"}</p>
                    <p className="font-mono text-sm text-tinta-2">{precio((p?.precio ?? 0) * l.cantidad)}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => cambiar(cuentaId, l.key, -1)}
                    className="grid size-12 place-items-center rounded-full border-2 border-tinta bg-white"
                    aria-label={l.cantidad === 1 ? `Quitar ${p?.nombre}` : `Uno menos de ${p?.nombre}`}
                  >
                    {l.cantidad === 1 ? <Trash2 className="size-5 text-rojo" /> : <Minus className="size-5" />}
                  </button>
                  <span className="num w-9 text-center text-3xl font-bold">{l.cantidad}</span>
                  <button
                    type="button"
                    onClick={() => cambiar(cuentaId, l.key, 1)}
                    className="grid size-12 place-items-center rounded-full bg-tinta text-white"
                    aria-label={`Uno más de ${p?.nombre}`}
                  >
                    <Plus className="size-5" />
                  </button>
                </div>
                <div className="sin-barra mt-2 flex gap-1.5 overflow-x-auto">
                  {NOTAS_RAPIDAS[destino].slice(0, 4).map((n) => {
                    const actual = l.nota.split(",").map((x) => x.trim()).filter(Boolean);
                    const on = actual.includes(n);
                    return (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={on}
                        onClick={() =>
                          setNota(cuentaId, l.key, (on ? actual.filter((x) => x !== n) : [...actual, n]).join(", "))
                        }
                        className={clsx(
                          "h-9 shrink-0 rounded-full border px-3 text-sm font-bold",
                          on ? "border-[#8a6d00] bg-resaltador" : "border-linea bg-white text-tinta-2",
                        )}
                      >
                        {n}
                      </button>
                    );
                  })}
                </div>
                {l.nota && (
                  <p className="mt-1.5 inline-block bg-resaltador px-1.5 font-bold">
                    Nota: {l.nota}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          onClick={() => {
            lineas.forEach((l) => quitar(cuentaId, l.key));
            setAbierto(false);
          }}
          className="mb-4 h-12 text-sm font-bold text-tinta-2 underline underline-offset-4"
        >
          Vaciar pedido
        </button>
      </Sheet>
    </>
  );
}
