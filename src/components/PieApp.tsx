import clsx from "clsx";

const VERSION = process.env.NEXT_PUBLIC_APP_VERSION ?? "1.0.0";
const BUILD = process.env.NEXT_PUBLIC_APP_BUILD ?? "local";
const FECHA = process.env.NEXT_PUBLIC_APP_BUILD_FECHA ?? "";

/** Pie de página: derechos, versión/build y autor. */
export function PieApp({ tono = "claro", className }: { tono?: "claro" | "oscuro"; className?: string }) {
  return (
    <footer
      className={clsx(
        "flex flex-wrap items-center justify-center gap-x-2 gap-y-0.5 px-4 py-2 text-center text-xs",
        tono === "claro" ? "text-tinta-3" : "text-tiza-3",
        className,
      )}
    >
      <span>© 2026 · Todos los derechos reservados</span>
      <span aria-hidden>·</span>
      <span className="font-mono" title={FECHA ? `Compilado el ${FECHA}` : undefined}>
        v{VERSION} · build {BUILD}
      </span>
      <span aria-hidden>·</span>
      <span>
        Desarrollado por{" "}
        <a
          href="https://nobodyh-ctrl.github.io/servicios"
          target="_blank"
          rel="noopener noreferrer"
          className={clsx(
            "font-bold underline decoration-1 underline-offset-2",
            tono === "claro" ? "text-tinta-2 hover:text-rojo" : "text-tiza-2 hover:text-tiza",
          )}
        >
          Facundo Diaz
        </a>
      </span>
    </footer>
  );
}
