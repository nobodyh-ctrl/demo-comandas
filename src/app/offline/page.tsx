import { CloudOff } from "lucide-react";
import { Marca } from "@/components/Marca";

export const dynamic = "force-static";

export default function Offline() {
  return (
    <main className="papel-rayado flex min-h-dvh flex-col items-start justify-center gap-6 px-6">
      <Marca compacta />
      <CloudOff className="size-14 text-tinta-2" aria-hidden />
      <h1 className="font-display text-5xl font-extrabold uppercase leading-none">Sin conexión</h1>
      <p className="max-w-sm text-lg text-tinta-2">
        No hay internet en este momento. Los pedidos que ya tomaste quedan guardados y se envían solos cuando vuelva la red.
      </p>
      {/* recarga completa a propósito: reintenta la red, no una navegación de cliente */}
      {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
      <a href="/" className="inline-flex h-14 items-center rounded-md bg-tinta px-6 font-bold text-papel">
        Reintentar
      </a>
    </main>
  );
}
