"use client";

import * as Dialog from "@radix-ui/react-dialog";
import clsx from "clsx";

interface Props {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  titulo: string;
  detalle?: React.ReactNode;
  confirmar: string;
  onConfirmar: () => void;
  peligro?: boolean;
  oscuro?: boolean;
  /** texto del botón secundario (por defecto "Cancelar") */
  cancelar?: string;
  onCancelar?: () => void;
}

export function Confirmar({
  open,
  onOpenChange,
  titulo,
  detalle,
  confirmar,
  onConfirmar,
  peligro,
  oscuro,
  cancelar = "Cancelar",
  onCancelar,
}: Props) {
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[60] bg-[#0d0b08]/60" />
        <Dialog.Content
          role="alertdialog"
          className={clsx(
            "fixed left-1/2 top-1/2 z-[61] w-[min(92vw,420px)] -translate-x-1/2 -translate-y-1/2 animate-pop rounded-xl p-6 shadow-2xl outline-none",
            oscuro ? "oscuro bg-pizarra-3 text-tiza" : "bg-papel text-tinta",
          )}
        >
          <Dialog.Title className="font-display text-3xl font-bold uppercase leading-none tracking-wide">{titulo}</Dialog.Title>
          {detalle ? (
            <Dialog.Description asChild>
              <div className={clsx("mt-3 text-base", oscuro ? "text-tiza-2" : "text-tinta-2")}>{detalle}</div>
            </Dialog.Description>
          ) : (
            <Dialog.Description className="sr-only">{titulo}</Dialog.Description>
          )}
          <div className="mt-6 grid grid-cols-2 gap-3">
            <Dialog.Close
              onClick={onCancelar}
              className={clsx(
                "h-14 rounded-md border-2 font-bold",
                oscuro ? "border-pizarra-4 text-tiza hover:bg-pizarra-4" : "border-tinta text-tinta",
              )}
            >
              {cancelar}
            </Dialog.Close>
            <button
              type="button"
              autoFocus
              onClick={() => {
                onOpenChange(false);
                onConfirmar();
              }}
              className={clsx("h-14 rounded-md font-bold text-white", peligro ? "bg-rojo hover:bg-rojo-2" : "bg-tinta")}
            >
              {confirmar}
            </button>
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
