"use client";

import * as Dialog from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import clsx from "clsx";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  titulo: React.ReactNode;
  /** texto accesible si el título es visual */
  tituloSr?: string;
  children: React.ReactNode;
  pie?: React.ReactNode;
  lado?: "abajo" | "derecha";
  oscuro?: boolean;
  className?: string;
}

/** Hoja inferior (celular) o panel lateral (PC), accesible con teclado (Radix). */
export function Sheet({ open, onOpenChange, titulo, tituloSr, children, pie, lado = "abajo", oscuro, className }: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-[#0d0b08]/55" />
        <Dialog.Content
          aria-describedby={undefined}
          // en el celular no robar el foco (evita el anillo de foco en táctil); en PC sí, para teclado
          onOpenAutoFocus={lado === "abajo" ? (e) => e.preventDefault() : undefined}
          className={clsx(
            "fixed z-50 flex flex-col outline-none",
            oscuro ? "oscuro bg-pizarra-2 text-tiza" : "bg-papel text-tinta",
            lado === "abajo"
              ? "inset-x-0 bottom-0 max-h-[92dvh] animate-subir rounded-t-2xl"
              : "inset-y-0 right-0 w-full max-w-[460px] animate-subir border-l border-pizarra-4 shadow-2xl",
            className,
          )}
        >
          <div className={clsx("flex items-start gap-3 px-5 pb-3 pt-4", lado === "abajo" && "pt-3")}>
            {lado === "abajo" && (
              <span className="absolute left-1/2 top-2 h-1.5 w-12 -translate-x-1/2 rounded-full bg-papel-3" aria-hidden />
            )}
            <Dialog.Title className="min-w-0 flex-1 pt-2">
              {tituloSr ? <span className="sr-only">{tituloSr}</span> : null}
              {titulo}
            </Dialog.Title>
            <Dialog.Close
              className={clsx(
                "-mr-2 grid size-12 shrink-0 place-items-center rounded-full",
                oscuro ? "text-tiza-2 hover:bg-pizarra-3" : "text-tinta-2 hover:bg-papel-2",
              )}
              aria-label="Cerrar"
            >
              <X className="size-6" />
            </Dialog.Close>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5">{children}</div>
          {pie && <div className="pb-seguro border-t border-current/10 px-5 pt-3">{pie}</div>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
