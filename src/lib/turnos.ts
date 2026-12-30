import { precio, tiempo } from "@/lib/format";

export interface ResumenTurno {
  turno: {
    id: string;
    iniciado_en: string;
    cerrado_en: string | null;
    iniciado_por: string | null;
    cerrado_por: string | null;
    duracion_min: number;
  };
  totales: {
    mesas_abiertas: number;
    mesas_cerradas: number;
    comensales: number;
    pedidos: number;
    items: number;
    vendido: number;
    facturado: number;
    ticket_promedio: number;
    cuentas_pedidas: number;
    pedidos_listos: number;
    cocina_prom_min: number;
  };
  por_mozo: { mozo: string; color: string; mesas_cerradas: number; pedidos: number; vendido: number; facturado: number }[];
  productos: { nombre: string; cantidad: number; monto: number }[];
  abiertas_al_cierre: number;
}

export type TipoEvento =
  | "turno_iniciado"
  | "turno_finalizado"
  | "mesa_abierta"
  | "pedido_enviado"
  | "pedido_en_preparacion"
  | "pedido_listo"
  | "pedido_entregado"
  | "cuenta_pedida"
  | "mesa_cerrada";

export interface EventoTurno {
  id: number;
  tipo: TipoEvento;
  creado_en: string;
  actor_id: string | null;
  mozo_id: string | null;
  mesa_numero: number | null;
  monto: number | null;
  detalle: { comensales?: number; minutos?: number; items?: { nombre: string; cantidad: number }[] };
}

/** Texto legible de un movimiento, para la pantalla y el PDF. */
export function describirEvento(e: EventoTurno, nombre: (id: string | null) => string): string {
  const mesa = e.mesa_numero ? `Mesa ${e.mesa_numero}` : "";
  const monto = e.monto != null ? precio(Number(e.monto)) : "";
  switch (e.tipo) {
    case "turno_iniciado":
      return `Turno iniciado por ${nombre(e.actor_id)}`;
    case "turno_finalizado":
      return `Turno finalizado por ${nombre(e.actor_id)}`;
    case "mesa_abierta":
      return `${mesa} abierta · ${e.detalle.comensales ?? "?"} comensales · ${nombre(e.mozo_id)}`;
    case "pedido_enviado": {
      const n = (e.detalle.items ?? []).reduce((s, i) => s + i.cantidad, 0);
      return `${mesa} · pedido enviado (${n} ítems) · ${monto}`;
    }
    case "pedido_en_preparacion":
      return `${mesa} · pedido en preparación`;
    case "pedido_listo":
      return `${mesa} · pedido listo (${tiempo(e.detalle.minutos ?? 0)})`;
    case "pedido_entregado":
      return `${mesa} · pedido entregado`;
    case "cuenta_pedida":
      return `${mesa} pidió la cuenta · ${monto}`;
    case "mesa_cerrada":
      return `${mesa} cerrada · ${monto} · ${tiempo(e.detalle.minutos ?? 0)} de mesa`;
  }
}
