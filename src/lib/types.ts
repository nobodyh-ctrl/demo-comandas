export type Rol = "mozo" | "cocina" | "admin";
export type Forma = "redonda" | "cuadrada" | "rectangular";
export type EstadoCuenta = "abierta" | "cuenta_pedida" | "cerrada";
export type EstadoPedido = "nuevo" | "en_preparacion" | "listo" | "entregado";
export type EstadoMesa = "libre" | "ocupada" | "en_cocina" | "pedido_listo" | "cuenta_pedida";
export type Destino = "cocina" | "barra";

export interface Perfil {
  id: string;
  nombre: string;
  codigo_mozo: string | null;
  rol: Rol;
  color: string;
  activo: boolean;
}

export interface Zona {
  id: string;
  nombre: string;
  orden: number;
}

export interface Mesa {
  id: string;
  zona_id: string;
  numero: number;
  forma: Forma;
  capacidad: number;
  x: number;
  y: number;
  ancho: number;
  alto: number;
  rotacion: number;
}

export interface MesaEstado extends Mesa {
  cuenta_id: string | null;
  mozo_id: string | null;
  comensales: number | null;
  cuenta_estado: EstadoCuenta | null;
  abierta_en: string | null;
  cuenta_nota: string | null;
  total: number;
  pedidos_listos: number;
  pedidos_en_cocina: number;
  estado: EstadoMesa;
}

export interface Categoria {
  id: string;
  nombre: string;
  orden: number;
  destino: Destino;
}

export interface Producto {
  id: string;
  slug: string;
  categoria_id: string;
  nombre: string;
  precio: number;
  foto_url: string | null;
  disponible: boolean;
  alias: string[];
  veces_pedido: number;
}

export interface PedidoItem {
  id: string;
  pedido_id: string;
  producto_id: string;
  cantidad: number;
  nota: string | null;
  precio_unitario: number;
}

export interface Pedido {
  id: string;
  client_id: string;
  cuenta_id: string;
  mozo_id: string;
  estado: EstadoPedido;
  creado_en: string;
  actualizado_en: string;
  nota: string | null;
  items: PedidoItem[];
}

export interface Turno {
  id: string;
  iniciado_en: string;
  iniciado_por: string | null;
  cerrado_en: string | null;
}

/** Dimensiones del plano en unidades de grilla. */
export const PLANO_W = 32;
export const PLANO_H = 20;
