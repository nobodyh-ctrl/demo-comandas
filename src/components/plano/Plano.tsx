"use client";

import clsx from "clsx";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { PLANO_H, PLANO_W } from "@/lib/types";

/**
 * Lienzo del plano: mantiene la proporción 32x20 y expone el tamaño de una
 * unidad de grilla en px (u) para que las mesas escalen entre 1280 y 1920 px.
 */
export const Plano = forwardRef<
  HTMLDivElement,
  {
    children: (u: number) => React.ReactNode;
    className?: string;
    grilla?: boolean;
    onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  }
>(function Plano({ children, className, grilla = true, onPointerDown }, ref) {
  const caja = useRef<HTMLDivElement>(null);
  const [u, setU] = useState(0);
  useImperativeHandle(ref, () => caja.current!);

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setU(el.clientWidth / PLANO_W));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div
      ref={caja}
      onPointerDown={onPointerDown}
      className={clsx("relative w-full select-none overflow-hidden rounded-xl border border-pizarra-4 bg-pizarra-2", className)}
      style={{
        aspectRatio: `${PLANO_W} / ${PLANO_H}`,
        backgroundImage: grilla && u ? "radial-gradient(circle, rgba(239,236,226,0.13) 1px, transparent 1.2px)" : undefined,
        backgroundSize: u ? `${u}px ${u}px` : undefined,
        backgroundPosition: u ? `${-u / 2}px ${-u / 2}px` : undefined,
      }}
    >
      {u > 0 && children(u)}
    </div>
  );
});
