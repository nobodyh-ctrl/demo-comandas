"use client";

import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import clsx from "clsx";
import { useMemo, useState } from "react";
import { useAhora } from "@/lib/hooks";
import { useLocal } from "@/lib/store/local";
import type { EstadoPedido, Pedido } from "@/lib/types";
import { moverPedido } from "./acciones";
import { TicketCocina } from "./TicketCocina";

const COLUMNAS: { estado: EstadoPedido; titulo: string; color: string }[] = [
  { estado: "nuevo", titulo: "Nuevos", color: "#f5b84a" },
  { estado: "en_preparacion", titulo: "En preparación", color: "#8fc0ec" },
  { estado: "listo", titulo: "Listos", color: "#6fe095" },
];

export function TableroCocina({ recientes, compacto }: { recientes: Set<string>; compacto: boolean }) {
  const pedidos = useLocal((s) => s.pedidos);
  const cargado = useLocal((s) => s.cargado);
  const ahora = useAhora(10_000);
  const [arrastrando, setArrastrando] = useState<string | null>(null);

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(KeyboardSensor),
  );

  const porColumna = useMemo(() => {
    const m: Record<string, Pedido[]> = { nuevo: [], en_preparacion: [], listo: [] };
    for (const p of pedidos) m[p.estado]?.push(p);
    m.listo!.sort((a, b) => a.actualizado_en.localeCompare(b.actualizado_en));
    return m;
  }, [pedidos]);

  const vacio = cargado && COLUMNAS.every((c) => !porColumna[c.estado]!.length);

  const alSoltar = (e: DragEndEvent) => {
    setArrastrando(null);
    const destino = e.over?.id as EstadoPedido | undefined;
    const p = pedidos.find((x) => x.id === e.active.id);
    if (p && destino && destino !== p.estado) void moverPedido(p.id, destino);
  };

  return (
    <section aria-label="Pedidos de cocina" className="relative flex min-h-0 flex-col">
      <DndContext
        sensors={sensores}
        onDragStart={(e) => setArrastrando(String(e.active.id))}
        onDragCancel={() => setArrastrando(null)}
        onDragEnd={alSoltar}
      >
        <div className={clsx("grid min-h-0 flex-1 grid-cols-1 gap-3 md:grid-cols-3", compacto ? "md:gap-2" : "md:gap-4")}>
          {COLUMNAS.map((c) => (
            <Columna
              key={c.estado}
              estado={c.estado}
              titulo={compacto && c.estado === "en_preparacion" ? "Preparando" : c.titulo}
              color={c.color}
              cantidad={porColumna[c.estado]!.length}
            >
              {porColumna[c.estado]!.map((p) => (
                <Arrastrable key={p.id} id={p.id}>
                  <TicketCocina pedido={p} ahora={ahora} nuevo={recientes.has(p.id)} compacto={compacto} levantado={arrastrando === p.id} />
                </Arrastrable>
              ))}
            </Columna>
          ))}
        </div>
      </DndContext>

      {vacio && <EstadoVacio />}
    </section>
  );
}

function Columna({
  estado,
  titulo,
  color,
  cantidad,
  children,
}: {
  estado: EstadoPedido;
  titulo: string;
  color: string;
  cantidad: number;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: estado });
  return (
    <div
      ref={setNodeRef}
      className={clsx(
        "flex min-h-0 flex-col rounded-xl border-2 bg-pizarra-2 transition-colors",
        isOver ? "border-[#e8a317] bg-pizarra-3" : "border-pizarra-3",
      )}
    >
      <h2 className="flex items-center gap-2 whitespace-nowrap border-b border-pizarra-4 px-3 py-2.5 font-display text-2xl font-bold uppercase tracking-wide">
        <span className="size-3 rounded-full" style={{ background: color }} aria-hidden />
        {titulo}
        <span className="num ml-auto rounded-md bg-pizarra-4 px-2 text-2xl" aria-label={`${cantidad} pedidos`}>
          {cantidad}
        </span>
      </h2>
      <div className="space-y-4 p-2 pt-4 md:min-h-0 md:flex-1 md:overflow-y-auto">{children}</div>
    </div>
  );
}

function Arrastrable({ id, children }: { id: string; children: React.ReactNode }) {
  const { setNodeRef, listeners, attributes, transform, isDragging } = useDraggable({ id });
  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      role="group"
      aria-roledescription="pedido arrastrable"
      className={clsx("touch-none", isDragging && "relative z-50")}
      style={transform ? { transform: `translate3d(${transform.x}px, ${transform.y}px, 0)` } : undefined}
    >
      {children}
    </div>
  );
}

function EstadoVacio() {
  const [img, setImg] = useState(true);
  return (
    <div className="pointer-events-none relative grid place-items-center p-6 md:absolute md:inset-0 md:top-14">
      <div className="max-w-sm text-center">
        {img && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src="/img/vacio-mate.webp"
            alt=""
            width={260}
            height={260}
            onError={() => setImg(false)}
            className="mx-auto mb-4 size-56 rounded-full object-cover opacity-90"
          />
        )}
        <p className="font-display text-3xl font-bold uppercase leading-tight text-tiza">No hay pedidos pendientes</p>
        <p className="mt-1 text-lg text-tiza-2">Buen momento para un mate.</p>
      </div>
    </div>
  );
}
