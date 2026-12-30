"use client";

import { create } from "zustand";

export interface Aviso {
  id: number;
  texto: string;
  tipo: "error" | "ok" | "info";
}

interface AvisosState {
  avisos: Aviso[];
  mostrar: (texto: string, tipo?: Aviso["tipo"]) => void;
  cerrar: (id: number) => void;
}

let n = 0;

export const useAvisos = create<AvisosState>((set, get) => ({
  avisos: [],
  mostrar: (texto, tipo = "info") => {
    const id = ++n;
    set((s) => ({ avisos: [...s.avisos.slice(-2), { id, texto, tipo }] }));
    setTimeout(() => get().cerrar(id), tipo === "error" ? 6000 : 3000);
  },
  cerrar: (id) => set((s) => ({ avisos: s.avisos.filter((a) => a.id !== id) })),
}));

export const avisar = (texto: string, tipo?: Aviso["tipo"]) => useAvisos.getState().mostrar(texto, tipo);
