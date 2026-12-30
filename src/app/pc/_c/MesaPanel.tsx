"use client";

import clsx from "clsx";
import { Check, DoorOpen, Minus, Plus, Receipt, Users } from "lucide-react";
import { useEffect, useState } from "react";
import { Confirmar } from "@/components/Confirmar";
import { AvatarMozo } from "@/components/MenuPerfil";
import { Sheet } from "@/components/Sheet";
import { ESTADO_MESA, ESTADO_PEDIDO } from "@/lib/estados";
import { hora, minutosDesde, precio, tiempo } from "@/lib/format";
import { useAhora } from "@/lib/hooks";
import { useLocal } from "@/lib/store/local";
import type { EstadoPedido } from "@/lib/types";
import { abrirMesa, actualizarCuenta, moverPedido } from "./acciones";

const COLOR_PEDIDO: Record<EstadoPedido, string> = {
  nuevo: "bg-[#3d2b0c] text-[#ffe3ad]",
  en_preparacion: "bg-[#3d2b0c] text-[#ffe3ad]",
  listo: "bg-[#0f3a1f] text-[#cff7da]",
  entregado: "bg-pizarra-4 text-tiza-2",
};

/** Panel lateral con el detalle de la mesa: abrir/cerrar, comensales, reasignar mozo, pedidos. */
export function MesaPanel({ mesaId, onClose }: { mesaId: string | null; onClose: () => void }) {
  const mesa = useLocal((s) => s.mesas.find((m) => m.id === mesaId));
  const perfiles = useLocal((s) => s.perfiles);
  const productos = useLocal((s) => s.productos);
  const pedidos = useLocal((s) => s.pedidos);
  const ahora = useAhora();
  const mozos = perfiles.filter((p) => p.rol === "mozo" && p.activo);

  const [mozoNuevo, setMozoNuevo] = useState<string>("");
  const [comensales, setComensales] = useState(2);
  const [cerrar, setCerrar] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    setMozoNuevo(mozos[0]?.id ?? "");
    setComensales(2);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mesaId]);

  if (!mesa) return null;
  const info = ESTADO_MESA[mesa.estado];
  const Icon = info.icon;
  const mozo = perfiles.find((p) => p.id === mesa.mozo_id);
  const susPedidos = pedidos.filter((p) => p.cuenta_id === mesa.cuenta_id);
  const pendientes = susPedidos.filter((p) => p.estado !== "entregado").length;
  const nombre = (id: string) => productos.find((p) => p.id === id)?.nombre ?? "Producto";

  const correr = async (fn: () => Promise<unknown>) => {
    setOcupado(true);
    await fn();
    setOcupado(false);
  };

  return (
    <Sheet
      open={!!mesaId}
      onOpenChange={(v) => !v && onClose()}
      lado="derecha"
      oscuro
      tituloSr={`Mesa ${mesa.numero}`}
      titulo={
        <span className="flex items-center gap-3" aria-hidden>
          <span className="font-display text-xl font-bold uppercase text-tiza-2">Mesa</span>
          <span className="num text-6xl font-bold leading-none">{mesa.numero}</span>
          <span
            className={clsx(info.clase, "inline-flex h-9 items-center gap-1.5 rounded-full border-2 px-3 text-sm font-bold")}
            style={{ background: "var(--fondo)", borderColor: "var(--borde)", color: "var(--texto)" }}
          >
            <Icon className="size-4" aria-hidden /> {info.corto}
          </span>
        </span>
      }
    >
      {!mesa.cuenta_id ? (
        <div className="space-y-5 pb-6">
          <p className="text-tiza-2">
            Mesa {mesa.forma} para {mesa.capacidad}. Abrila a nombre de un mozo:
          </p>
          <fieldset>
            <legend className="mb-2 text-sm font-bold uppercase tracking-widest text-tiza-2">Mozo</legend>
            <div className="grid gap-2">
              {mozos.map((m) => (
                <label
                  key={m.id}
                  className={clsx(
                    "flex h-14 cursor-pointer items-center gap-3 rounded-lg border-2 px-3 font-bold",
                    mozoNuevo === m.id ? "border-[#e8a317] bg-pizarra-3" : "border-pizarra-4",
                  )}
                >
                  <input
                    type="radio"
                    name="mozo"
                    value={m.id}
                    checked={mozoNuevo === m.id}
                    onChange={() => setMozoNuevo(m.id)}
                    className="sr-only"
                  />
                  <AvatarMozo perfil={m} />
                  {m.nombre} <span className="ml-auto font-mono text-sm text-tiza-3">{m.codigo_mozo}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <Stepper label="Comensales" valor={comensales} onChange={setComensales} />
          <button
            type="button"
            disabled={!mozoNuevo || ocupado}
            onClick={() =>
              correr(async () => {
                await abrirMesa(mesa.id, mozoNuevo, comensales);
              })
            }
            className="h-14 w-full rounded-lg bg-rojo font-display text-xl font-bold uppercase tracking-wide text-white hover:bg-rojo-2 disabled:opacity-50"
          >
            Abrir mesa
          </button>
        </div>
      ) : (
        <div className="space-y-5 pb-6">
          <dl className="grid grid-cols-3 gap-2 text-center">
            <Dato titulo="Abierta">{tiempo(minutosDesde(mesa.abierta_en, ahora))}</Dato>
            <Dato titulo="Comensales">
              <Users className="mr-1 inline size-5 align-[-3px]" aria-hidden />
              {mesa.comensales}
            </Dato>
            <Dato titulo="Total">{precio(mesa.total)}</Dato>
          </dl>

          <div>
            <label htmlFor="reasignar" className="mb-1.5 block text-sm font-bold uppercase tracking-widest text-tiza-2">
              Mozo asignado
            </label>
            <div className="flex items-center gap-2">
              {mozo && <AvatarMozo perfil={mozo} />}
              <select
                id="reasignar"
                value={mesa.mozo_id ?? ""}
                disabled={ocupado}
                onChange={(e) => correr(() => actualizarCuenta(mesa.cuenta_id!, { mozo_id: e.target.value }))}
                className="h-12 flex-1 rounded-lg border-2 border-pizarra-4 bg-pizarra-3 px-3 font-bold text-tiza"
              >
                {perfiles
                  .filter((p) => p.rol === "mozo" && (p.activo || p.id === mesa.mozo_id))
                  .map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nombre} ({p.codigo_mozo})
                    </option>
                  ))}
              </select>
            </div>
          </div>

          <Stepper
            label="Comensales"
            valor={mesa.comensales ?? 1}
            onChange={(n) => correr(() => actualizarCuenta(mesa.cuenta_id!, { comensales: n }))}
            disabled={ocupado}
          />

          <section>
            <h3 className="mb-2 text-sm font-bold uppercase tracking-widest text-tiza-2">Pedidos</h3>
            {susPedidos.length === 0 && <p className="text-tiza-3">Sin pedidos todavía.</p>}
            <ol className="space-y-3">
              {susPedidos.map((p, i) => (
                <li key={p.id} className="rounded-lg border border-pizarra-4 bg-pizarra p-3">
                  <div className="mb-2 flex items-center justify-between font-mono text-sm text-tiza-2">
                    <span>
                      #{i + 1} · {hora(p.creado_en)}
                    </span>
                    <span className={clsx("rounded-full px-2.5 py-0.5 font-sans text-xs font-bold", COLOR_PEDIDO[p.estado])}>
                      {ESTADO_PEDIDO[p.estado]}
                    </span>
                  </div>
                  <ul className="space-y-1">
                    {p.items.map((it) => (
                      <li key={it.id} className="flex gap-2">
                        <span className="num w-6 text-lg font-bold">{it.cantidad}</span>
                        <span className="flex-1">
                          {nombre(it.producto_id)}
                          {it.nota && <span className="ml-1.5 bg-resaltador px-1 text-sm font-bold text-tinta">{it.nota}</span>}
                        </span>
                        <span className="font-mono text-sm text-tiza-2">{precio(it.cantidad * it.precio_unitario)}</span>
                      </li>
                    ))}
                  </ul>
                  {p.estado === "listo" && (
                    <button
                      type="button"
                      onClick={() => moverPedido(p.id, "entregado")}
                      className="mt-2 flex h-11 w-full items-center justify-center gap-2 rounded-md border-2 border-[#4fcf78] font-bold text-[#cff7da]"
                    >
                      <Check className="size-5" aria-hidden /> Marcar entregado
                    </button>
                  )}
                </li>
              ))}
            </ol>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={ocupado || mesa.cuenta_estado === "cuenta_pedida"}
              onClick={() => correr(() => actualizarCuenta(mesa.cuenta_id!, { estado: "cuenta_pedida" }))}
              className="flex h-14 items-center justify-center gap-2 rounded-lg border-2 border-[#e47596] font-bold text-[#fbd7e2] disabled:opacity-40"
            >
              <Receipt className="size-5" aria-hidden />
              {mesa.cuenta_estado === "cuenta_pedida" ? "Cuenta pedida" : "Pidió la cuenta"}
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => setCerrar(true)}
              className="flex h-14 items-center justify-center gap-2 rounded-lg bg-tiza font-bold text-pizarra"
            >
              <DoorOpen className="size-5" aria-hidden /> Cerrar mesa
            </button>
          </div>

          <Confirmar
            open={cerrar}
            onOpenChange={setCerrar}
            oscuro
            titulo={`¿Cerrar la mesa ${mesa.numero}?`}
            detalle={
              <>
                <p>
                  Total: <b className="font-mono text-tiza">{precio(mesa.total)}</b>. La mesa queda libre.
                </p>
                {pendientes > 0 && (
                  <p className="mt-2 font-bold text-[#ffb4a8]">
                    Hay {pendientes} pedido{pendientes > 1 ? "s" : ""} sin entregar.
                  </p>
                )}
              </>
            }
            confirmar="Cerrar mesa"
            peligro
            onConfirmar={() =>
              correr(async () => {
                if (await actualizarCuenta(mesa.cuenta_id!, { estado: "cerrada" })) onClose();
              })
            }
          />
        </div>
      )}
    </Sheet>
  );
}

function Dato({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg bg-pizarra-3 px-2 py-3">
      <dt className="text-xs font-bold uppercase tracking-widest text-tiza-2">{titulo}</dt>
      <dd className="mt-1 font-mono text-xl font-bold">{children}</dd>
    </div>
  );
}

function Stepper({ label, valor, onChange, disabled }: { label: string; valor: number; onChange: (n: number) => void; disabled?: boolean }) {
  return (
    <div className="flex items-center justify-between rounded-lg border-2 border-pizarra-4 px-3 py-2">
      <span className="font-bold">{label}</span>
      <div className="flex items-center gap-2">
        <button
          type="button"
          disabled={disabled || valor <= 1}
          onClick={() => onChange(valor - 1)}
          className="grid size-11 place-items-center rounded-full border-2 border-pizarra-4 hover:bg-pizarra-3 disabled:opacity-40"
          aria-label={`${label}: uno menos`}
        >
          <Minus className="size-5" />
        </button>
        <span className="num w-10 text-center text-3xl font-bold" aria-live="polite">
          {valor}
        </span>
        <button
          type="button"
          disabled={disabled || valor >= 50}
          onClick={() => onChange(valor + 1)}
          className="grid size-11 place-items-center rounded-full border-2 border-pizarra-4 hover:bg-pizarra-3 disabled:opacity-40"
          aria-label={`${label}: uno más`}
        >
          <Plus className="size-5" />
        </button>
      </div>
    </div>
  );
}
