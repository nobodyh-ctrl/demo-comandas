import Fuse from "fuse.js";
import { normalizar } from "@/lib/format";
import type { Producto } from "@/lib/types";

interface Doc {
  p: Producto;
  n: string;
  a: string[];
}

/**
 * Buscador híbrido:
 * 1) coincidencia directa por subcadena en nombre/alias, sin tildes ni mayúsculas
 *    ("mila" -> Milanesa, "cafe" -> Café, "muzza" -> Pizza muzzarella)
 * 2) si hace falta, fuzzy (Fuse.js) para errores de tipeo ("milaneza", "fugaseta")
 */
export function crearBuscador(productos: Producto[]) {
  const docs: Doc[] = productos.map((p) => ({ p, n: normalizar(p.nombre), a: p.alias.map(normalizar) }));
  const fuse = new Fuse(docs, {
    keys: [
      { name: "n", weight: 2 },
      { name: "a", weight: 1 },
    ],
    threshold: 0.36,
    ignoreLocation: true,
    minMatchCharLength: 2,
  });

  return (q: string): Producto[] => {
    const nq = normalizar(q);
    if (!nq) return [];
    const palabras = nq.split(/\s+/).filter(Boolean);

    const directos = docs.filter((d) => palabras.every((w) => d.n.includes(w) || d.a.some((a) => a.includes(w))));
    const empieza = (d: Doc) =>
      d.n.startsWith(nq) || d.n.split(" ").some((w) => w.startsWith(palabras[0]!)) || d.a.some((a) => a.startsWith(palabras[0]!));
    directos.sort(
      (x, y) =>
        Number(y.p.disponible) - Number(x.p.disponible) ||
        Number(empieza(y)) - Number(empieza(x)) ||
        y.p.veces_pedido - x.p.veces_pedido,
    );

    // el difuso solo entra si no hubo coincidencias directas (errores de tipeo): evita ruido
    if (directos.length || nq.length < 3) return directos.map((d) => d.p);
    return fuse.search(nq, { limit: 6 }).map((r) => r.item.p);
  };
}
