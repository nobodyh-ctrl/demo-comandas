"use client";

import { AlertCircle, LoaderCircle, Smartphone } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Marca } from "@/components/Marca";
import { PieApp } from "@/components/PieApp";
import { getSupabase } from "@/lib/supabase/client";
import { errorDeLogin } from "../errores";

export function LoginPC() {
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [cargando, setCargando] = useState(false);
  const [hidratado, setHidratado] = useState(false);
  useEffect(() => setHidratado(true), []);
  const [error, setError] = useState<string | null>(null);

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (cargando) return;
    setCargando(true);
    setError(null);
    const { error } = await getSupabase().auth.signInWithPassword({ email: email.trim().toLowerCase(), password: clave });
    if (error) {
      setError(errorDeLogin(error, "Email o contraseña incorrectos."));
      setCargando(false);
      return;
    }
    window.location.replace("/pc");
  }

  return (
    <main className="oscuro grid min-h-dvh bg-pizarra text-tiza lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden overflow-hidden border-r border-pizarra-4 lg:flex lg:flex-col lg:justify-between lg:p-14">
        <div
          className="pointer-events-none absolute inset-0 bg-[url('/img/login-pc.webp')] bg-cover bg-center opacity-40"
          aria-hidden
        />
        <div className="pointer-events-none absolute inset-0 bg-pizarra/50" aria-hidden />
        <div className="relative">
          <Marca tono="oscuro" />
        </div>
        <ul className="relative max-w-md space-y-3 font-display text-2xl font-semibold uppercase tracking-wide text-tiza-2">
          <li>Pedidos al instante, con aviso sonoro.</li>
          <li>El plano del salón, en vivo.</li>
          <li>El mozo se entera cuando está listo.</li>
        </ul>
        <p className="relative text-xs text-tiza-3">Fotos: Freepik · Magnific</p>
      </section>

      <section className="relative flex items-center justify-center p-6 pb-14">
        {/* method=post: si se enviara antes de hidratar, la contraseña nunca va en la URL */}
        <form method="post" onSubmit={entrar} className="w-full max-w-sm space-y-5" noValidate>
          <div className="lg:hidden">
            <Marca tono="oscuro" compacta />
          </div>
          <h1 className="font-display text-4xl font-bold uppercase tracking-wide">Cocina y salón</h1>

          <div>
            <label htmlFor="email" className="mb-1.5 block text-sm font-bold uppercase tracking-widest text-tiza-2">
              Email
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="cocina@demo.local"
              className="h-14 w-full rounded-md border-2 border-pizarra-4 bg-pizarra-2 px-4 text-lg text-tiza placeholder:text-tiza-3/60 focus:border-[#e8a317] focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="clave" className="mb-1.5 block text-sm font-bold uppercase tracking-widest text-tiza-2">
              Contraseña
            </label>
            <input
              id="clave"
              type="password"
              autoComplete="current-password"
              value={clave}
              onChange={(e) => setClave(e.target.value)}
              className="h-14 w-full rounded-md border-2 border-pizarra-4 bg-pizarra-2 px-4 text-lg text-tiza focus:border-[#e8a317] focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-md border-l-4 border-[#ff6b5e] bg-[#3a1512] px-3 py-3 font-bold text-[#ffc9c2]">
              <AlertCircle className="mt-0.5 size-5 shrink-0" aria-hidden />
              {error}
            </p>
          )}

          <button
            type="submit"
            disabled={cargando || !hidratado}
            className="flex h-14 w-full items-center justify-center gap-2 rounded-md bg-rojo font-display text-xl font-bold uppercase tracking-wider text-white transition hover:bg-rojo-2 disabled:opacity-70"
          >
            {cargando && <LoaderCircle className="size-5 animate-spin" aria-hidden />}
            {cargando ? "Entrando…" : "Entrar"}
          </button>

          <Link href="/login" className="inline-flex min-h-11 items-center gap-2 text-tiza-2 underline underline-offset-4">
            <Smartphone className="size-4" aria-hidden /> Soy mozo
          </Link>
        </form>
        <PieApp tono="oscuro" className="absolute inset-x-0 bottom-2" />
      </section>
    </main>
  );
}
