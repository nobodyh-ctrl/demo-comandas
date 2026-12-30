"use client";

import { AlertCircle, Eye, EyeOff, LoaderCircle, Monitor } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { InstalarApp } from "@/components/InstalarApp";
import { Marca } from "@/components/Marca";
import { PieApp } from "@/components/PieApp";
import { claveDeMozo, emailDeMozo } from "@/lib/local";
import { getSupabase } from "@/lib/supabase/client";
import { errorDeLogin } from "./errores";

export function LoginMozo() {
  const [codigo, setCodigo] = useState("");
  const [clave, setClave] = useState("");
  const [ver, setVer] = useState(false);
  const [cargando, setCargando] = useState(false);
  const [hidratado, setHidratado] = useState(false);
  useEffect(() => setHidratado(true), []);
  const [error, setError] = useState<string | null>(null);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (cargando) return;
    const cod = codigo.trim();
    if (!/^\d{2,6}$/.test(cod)) {
      setError("El código son solo números, por ejemplo 104.");
      return;
    }
    if (!clave) {
      setError("Falta la contraseña.");
      return;
    }
    setCargando(true);
    setError(null);
    const { error } = await getSupabase().auth.signInWithPassword({ email: emailDeMozo(cod), password: claveDeMozo(clave) });
    if (error) {
      setError(errorDeLogin(error, "Código o contraseña incorrectos."));
      setCargando(false);
      return;
    }
    // navegación completa: el middleware ve las cookies nuevas
    window.location.replace("/mozo");
  }

  return (
    <main className="papel-rayado flex min-h-dvh flex-col">
      <div className="mx-auto flex w-full max-w-md flex-1 flex-col gap-8 px-5 pb-8 pt-[max(2.5rem,env(safe-area-inset-top))]">
        <Marca />

        {/* method=post: si se enviara antes de hidratar, la contraseña nunca va en la URL */}
        <form method="post" onSubmit={entrar} className="flex flex-col gap-5" noValidate>
          <div>
            <label htmlFor="codigo" className="mb-1.5 block font-display text-xl font-bold uppercase tracking-wide">
              Código de mozo
            </label>
            <input
              id="codigo"
              name="codigo"
              inputMode="numeric"
              pattern="[0-9]*"
              autoComplete="username"
              maxLength={6}
              placeholder="104"
              value={codigo}
              onChange={(e) => setCodigo(e.target.value.replace(/\D/g, ""))}
              className="h-16 w-full rounded-md border-2 border-tinta bg-white px-4 font-mono text-3xl font-bold tracking-[0.3em] placeholder:text-papel-3 focus:border-rojo focus:outline-none"
              aria-invalid={!!error}
              aria-describedby={error ? "error-login" : undefined}
            />
          </div>

          <div>
            <label htmlFor="clave" className="mb-1.5 block font-display text-xl font-bold uppercase tracking-wide">
              Contraseña
            </label>
            <div className="relative">
              <input
                id="clave"
                name="clave"
                type={ver ? "text" : "password"}
                autoComplete="current-password"
                value={clave}
                onChange={(e) => setClave(e.target.value)}
                className="h-16 w-full rounded-md border-2 border-tinta bg-white px-4 pr-16 text-2xl focus:border-rojo focus:outline-none"
                aria-invalid={!!error}
                aria-describedby={error ? "error-login" : undefined}
              />
              <button
                type="button"
                onClick={() => setVer((v) => !v)}
                className="absolute right-1 top-1 grid size-14 place-items-center text-tinta-2"
                aria-label={ver ? "Ocultar contraseña" : "Mostrar contraseña"}
              >
                {ver ? <EyeOff className="size-6" /> : <Eye className="size-6" />}
              </button>
            </div>
          </div>

          {error && (
            <p
              id="error-login"
              role="alert"
              className="flex items-start gap-2 rounded-md border-l-4 border-rojo bg-rojo-claro px-3 py-3 font-bold text-rojo-2"
            >
              <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={cargando || !hidratado}
            className="flex h-16 items-center justify-center gap-2 rounded-md bg-rojo font-display text-2xl font-bold uppercase tracking-wider text-white shadow-[0_4px_0_var(--color-rojo-2)] transition active:translate-y-1 active:shadow-none disabled:opacity-70"
          >
            {cargando ? <LoaderCircle className="size-6 animate-spin" aria-hidden /> : null}
            {cargando ? "Entrando…" : "Entrar"}
          </button>
        </form>

        <InstalarApp />

        <Link
          href="/login/pc"
          className="mt-auto inline-flex min-h-12 items-center gap-2 self-center font-bold text-tinta-2 underline decoration-2 underline-offset-4"
        >
          <Monitor className="size-5" aria-hidden /> Entrar desde la PC
        </Link>
      </div>
      <PieApp className="pb-seguro" />
    </main>
  );
}
