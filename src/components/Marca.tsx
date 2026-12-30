import { LOCAL } from "@/lib/local";

/** Cartel del local, estilo letrero de bodegón. */
export function Marca({ tono = "claro", compacta = false }: { tono?: "claro" | "oscuro"; compacta?: boolean }) {
  const color = tono === "claro" ? "text-tinta" : "text-tiza";
  return (
    <div className={`select-none ${color}`}>
      <div className="flex items-center gap-2">
        <span className="h-[3px] w-6 bg-rojo" aria-hidden />
        <span className="font-mono text-[11px] font-bold uppercase tracking-[0.25em] text-rojo">Comandas</span>
      </div>
      <p
        className={`font-display font-extrabold uppercase leading-[0.85] tracking-tight ${
          compacta ? "text-2xl" : "text-5xl"
        }`}
      >
        {LOCAL.nombre}
      </p>
      {!compacta && (
        <p className={`mt-1 font-display text-lg font-semibold uppercase tracking-widest ${tono === "claro" ? "text-tinta-2" : "text-tiza-2"}`}>
          {LOCAL.bajada}
        </p>
      )}
    </div>
  );
}
