"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

export interface Linea {
  key: string;
  producto_id: string;
  cantidad: number;
  nota: string;
}

interface CarritoState {
  /** carritos por cuenta: si el celular se bloquea, el pedido a medio tomar sobrevive */
  porCuenta: Record<string, Linea[]>;
  agregar: (cuentaId: string, productoId: string, cantidad?: number, nota?: string) => void;
  cambiar: (cuentaId: string, key: string, delta: number) => void;
  setNota: (cuentaId: string, key: string, nota: string) => void;
  quitar: (cuentaId: string, key: string) => void;
  vaciar: (cuentaId: string) => void;
}

const keyDe = (productoId: string, nota: string) => `${productoId}::${nota.trim().toLowerCase()}`;

export const useCarrito = create<CarritoState>()(
  persist(
    (set) => ({
      porCuenta: {},
      agregar: (cuentaId, productoId, cantidad = 1, nota = "") =>
        set((s) => {
          const lineas = [...(s.porCuenta[cuentaId] ?? [])];
          const key = keyDe(productoId, nota);
          const i = lineas.findIndex((l) => l.key === key);
          if (i >= 0) {
            lineas[i] = { ...lineas[i]!, cantidad: Math.min(99, lineas[i]!.cantidad + cantidad) };
          } else {
            lineas.push({ key, producto_id: productoId, cantidad, nota: nota.trim() });
          }
          return { porCuenta: { ...s.porCuenta, [cuentaId]: lineas } };
        }),
      cambiar: (cuentaId, key, delta) =>
        set((s) => {
          const lineas = (s.porCuenta[cuentaId] ?? [])
            .map((l) => (l.key === key ? { ...l, cantidad: Math.min(99, l.cantidad + delta) } : l))
            .filter((l) => l.cantidad > 0);
          return { porCuenta: { ...s.porCuenta, [cuentaId]: lineas } };
        }),
      setNota: (cuentaId, key, nota) =>
        set((s) => ({
          porCuenta: {
            ...s.porCuenta,
            [cuentaId]: (s.porCuenta[cuentaId] ?? []).map((l) => (l.key === key ? { ...l, nota } : l)),
          },
        })),
      quitar: (cuentaId, key) =>
        set((s) => ({
          porCuenta: { ...s.porCuenta, [cuentaId]: (s.porCuenta[cuentaId] ?? []).filter((l) => l.key !== key) },
        })),
      vaciar: (cuentaId) =>
        set((s) => {
          const copia = { ...s.porCuenta };
          delete copia[cuentaId];
          return { porCuenta: copia };
        }),
    }),
    { name: "comandas-carrito", storage: createJSONStorage(() => localStorage) },
  ),
);
