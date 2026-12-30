"use client";

import clsx from "clsx";
import { Minus, Plus } from "lucide-react";
import { useEffect, useState } from "react";
import { Sheet } from "@/components/Sheet";
import { fotoUrl } from "@/lib/env";
import { precio } from "@/lib/format";
import { useCarrito } from "@/lib/store/carrito";
import { useLocal } from "@/lib/store/local";
import type { Producto } from "@/lib/types";
import { NOTAS_RAPIDAS } from "./notas";

export function ProductoSheet({ producto, cuentaId, onClose }: { producto: Producto | null; cuentaId: string; onClose: () => void }) {
  const agregar = useCarrito((s) => s.agregar);
  const categoria = useLocal((s) => s.categorias.find((c) => c.id === producto?.categoria_id));
  const [cant, setCant] = useState(1);
  const [notas, setNotas] = useState<string[]>([]);
  const [libre, setLibre] = useState("");
  const [fotoOk, setFotoOk] = useState(true);

  useEffect(() => {
    setCant(1);
    setNotas([]);
    setLibre("");
    setFotoOk(true);
  }, [producto?.id]);

  if (!producto) return null;
  const foto = fotoUrl(producto.foto_url);
  const nota = [...notas, libre.trim()].filter(Boolean).join(", ");

  return (
    <Sheet
      open={!!producto}
      onOpenChange={(v) => !v && onClose()}
      titulo={
        <span className="block">
          <span className="block text-2xl font-bold leading-tight">{producto.nombre}</span>
          <span className="font-mono text-lg font-bold text-tinta-2">{precio(producto.precio)}</span>
        </span>
      }
      pie={
        <button
          type="button"
          onClick={() => {
            agregar(cuentaId, producto.id, cant, nota);
            onClose();
          }}
          className="flex h-16 w-full items-center justify-between rounded-lg bg-rojo px-5 font-display text-2xl font-bold uppercase tracking-wide text-white"
        >
          <span>Agregar {cant}</span>
          <span className="font-mono text-xl">{precio(producto.precio * cant)}</span>
        </button>
      }
    >
      {foto && fotoOk && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={foto}
          alt=""
          onError={() => setFotoOk(false)}
          className="mb-4 aspect-[16/9] w-full rounded-lg object-cover"
          loading="lazy"
        />
      )}

      <div className="flex items-center justify-center gap-6 py-2">
        <button
          type="button"
          onClick={() => setCant((c) => Math.max(1, c - 1))}
          className="grid size-16 place-items-center rounded-full border-2 border-tinta bg-white"
          aria-label="Uno menos"
        >
          <Minus className="size-7" />
        </button>
        <span className="num w-20 text-center text-6xl font-bold" aria-live="polite">
          {cant}
        </span>
        <button
          type="button"
          onClick={() => setCant((c) => Math.min(99, c + 1))}
          className="grid size-16 place-items-center rounded-full border-2 border-tinta bg-tinta text-white"
          aria-label="Uno más"
        >
          <Plus className="size-7" />
        </button>
      </div>

      <p className="mb-2 mt-4 font-display text-lg font-bold uppercase tracking-wide">Nota para cocina</p>
      <div className="flex flex-wrap gap-2">
        {NOTAS_RAPIDAS[categoria?.destino ?? "cocina"].map((n) => {
          const on = notas.includes(n);
          return (
            <button
              key={n}
              type="button"
              aria-pressed={on}
              onClick={() => setNotas((xs) => (on ? xs.filter((x) => x !== n) : [...xs, n]))}
              className={clsx(
                "h-11 rounded-full border-2 px-4 font-bold",
                on ? "border-[#8a6d00] bg-resaltador text-tinta" : "border-linea bg-white",
              )}
            >
              {n}
            </button>
          );
        })}
      </div>
      <input
        value={libre}
        onChange={(e) => setLibre(e.target.value.slice(0, 120))}
        placeholder="Otra aclaración…"
        className="mb-4 mt-3 h-14 w-full rounded-lg border-2 border-linea bg-white px-4 text-lg focus:border-tinta focus:outline-none"
        aria-label="Otra aclaración"
      />
    </Sheet>
  );
}
