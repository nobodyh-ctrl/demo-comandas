"use client";

import clsx from "clsx";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { PLANO_H, PLANO_W } from "@/lib/types";

/**
 * Lienzo del plano. Las mesas usan unidades de grilla (32x20) y `u` = px por unidad.
 * - modo normal: el lienzo mantiene la proporción 32x20 (su alto sale del ancho)
 * - modo `llenar`: el lienzo ocupa todo el espacio del contenedor y las mesas se
 *   escalan al máximo que entra, centradas, sin deformarse
 */
export const Plano = forwardRef<
  HTMLDivElement,
  {
    children: (u: number) => React.ReactNode;
    className?: string;
    grilla?: boolean;
    llenar?: boolean;
    onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  }
>(function Plano({ children, className, grilla = true, llenar = false, onPointerDown }, ref) {
  const caja = useRef<HTMLDivElement>(null);
  const [med, setMed] = useState({ u: 0, ox: 0, oy: 0 });
  useImperativeHandle(ref, () => caja.current!);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (!llenar || h === 0) {
        setMed({ u: w / PLANO_W, ox: 0, oy: 0 });
        return;
      }
      const u = Math.min(w / PLANO_W, h / PLANO_H);
      setMed({ u, ox: (w - PLANO_W * u) / 2, oy: (h - PLANO_H * u) / 2 });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [llenar]);

  const { u, ox, oy } = med;
  return (
    <div
      ref={caja}
      onPointerDown={onPointerDown}
      className={clsx("relative w-full select-none overflow-hidden rounded-xl border border-pizarra-4 bg-pizarra-2", className)}
      style={{
        aspectRatio: llenar ? undefined : `${PLANO_W} / ${PLANO_H}`,
        backgroundImage: grilla && u ? "radial-gradient(circle, rgba(239,236,226,0.13) 1px, transparent 1.2px)" : undefined,
        backgroundSize: u ? `${u}px ${u}px` : undefined,
        backgroundPosition: u ? `${ox - u / 2}px ${oy - u / 2}px` : undefined,
      }}
    >
      {u > 0 && (
        <div className="absolute" style={{ left: ox, top: oy, width: PLANO_W * u, height: PLANO_H * u }}>
          {children(u)}
        </div>
      )}
    </div>
  );
});
