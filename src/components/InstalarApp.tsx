"use client";

import { Download, Share, SquarePlus, X } from "lucide-react";
import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function esStandalone() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

/**
 * Onboarding de instalación. En iOS la PWA instalada NO comparte sesión con Safari,
 * por eso pedimos instalar primero y loguearse adentro de la app.
 */
export function InstalarApp() {
  const [plataforma, setPlataforma] = useState<"ios" | "android" | null>(null);
  const [evento, setEvento] = useState<BeforeInstallPromptEvent | null>(null);
  const [cerrado, setCerrado] = useState(false);

  useEffect(() => {
    if (esStandalone()) return;
    try {
      if (localStorage.getItem("comandas-instalar-cerrado") === "1") setCerrado(true);
    } catch {}
    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/i.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
    if (ios) setPlataforma("ios");
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvento(e as BeforeInstallPromptEvent);
      setPlataforma("android");
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (!plataforma || cerrado) return null;

  const cerrar = () => {
    setCerrado(true);
    try {
      localStorage.setItem("comandas-instalar-cerrado", "1");
    } catch {}
  };

  return (
    <aside className="relative rounded-lg border-2 border-dashed border-tinta-3 bg-papel-2 p-4 pr-12 text-[15px] leading-snug">
      <button
        type="button"
        onClick={cerrar}
        className="absolute right-1 top-1 grid size-11 place-items-center rounded text-tinta-2"
        aria-label="Cerrar aviso"
      >
        <X className="size-5" />
      </button>
      <p className="font-display text-lg font-bold uppercase tracking-wide">Primero instalá la app</p>
      {plataforma === "ios" ? (
        <ol className="mt-1 space-y-1 text-tinta-2">
          <li>
            1. Tocá <Share className="inline size-4 align-[-2px]" aria-label="Compartir" /> <b>Compartir</b> abajo en Safari.
          </li>
          <li>
            2. Elegí <SquarePlus className="inline size-4 align-[-2px]" aria-hidden /> <b>Agregar a inicio</b>.
          </li>
          <li>3. Abrí la app desde el ícono e iniciá sesión <b>adentro de ella</b>.</li>
        </ol>
      ) : (
        <div className="mt-2">
          <p className="text-tinta-2">Así queda en tu pantalla y no se cierra nunca la sesión.</p>
          <button
            type="button"
            onClick={async () => {
              await evento?.prompt();
              setEvento(null);
              setPlataforma(null);
            }}
            className="mt-3 inline-flex h-12 items-center gap-2 rounded-md bg-tinta px-4 font-bold text-papel"
          >
            <Download className="size-5" aria-hidden /> Instalar app
          </button>
        </div>
      )}
    </aside>
  );
}
