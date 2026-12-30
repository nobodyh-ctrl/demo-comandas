import { Bell, ChefHat, CircleDashed, Receipt, UtensilsCrossed, type LucideIcon } from "lucide-react";
import type { EstadoMesa, EstadoPedido } from "@/lib/types";

export interface InfoEstado {
  label: string;
  corto: string;
  icon: LucideIcon;
  /** clase utilitaria definida en globals.css (.est-libre, .est-ocupada, ...) */
  clase: string;
}

export const ESTADO_MESA: Record<EstadoMesa, InfoEstado> = {
  libre: { label: "Libre", corto: "Libre", icon: CircleDashed, clase: "est-libre" },
  ocupada: { label: "Ocupada", corto: "Ocupada", icon: UtensilsCrossed, clase: "est-ocupada" },
  en_cocina: { label: "Pedido en cocina", corto: "En cocina", icon: ChefHat, clase: "est-cocina" },
  pedido_listo: { label: "Pedido listo para llevar", corto: "¡Listo!", icon: Bell, clase: "est-listo" },
  cuenta_pedida: { label: "Pidió la cuenta", corto: "Cuenta", icon: Receipt, clase: "est-cuenta" },
};

export const ORDEN_ESTADOS: EstadoMesa[] = ["libre", "ocupada", "en_cocina", "pedido_listo", "cuenta_pedida"];

export const ESTADO_PEDIDO: Record<EstadoPedido, string> = {
  nuevo: "Nuevo",
  en_preparacion: "En preparación",
  listo: "Listo",
  entregado: "Entregado",
};

export const SIGUIENTE: Partial<Record<EstadoPedido, EstadoPedido>> = {
  nuevo: "en_preparacion",
  en_preparacion: "listo",
  listo: "entregado",
};

/** Umbrales de demora de cocina (minutos) */
export const DEMORA_AMBAR = 15;
export const DEMORA_ROJO = 25;
