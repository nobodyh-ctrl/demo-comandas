import "server-only";

import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE_OPTIONS, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";
import type { Perfil, Rol } from "@/lib/types";

export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(toSet) {
        try {
          toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options));
        } catch {
          // Llamado desde un Server Component: el middleware ya refresca la sesión.
        }
      },
    },
  });
}

export function homeDe(rol: Rol): string {
  return rol === "mozo" ? "/mozo" : "/pc";
}

/** Exige sesión y perfil activo; opcionalmente uno de los roles indicados. */
export async function requirePerfil(roles?: Rol[]): Promise<Perfil> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) redirect("/login");

  const { data: perfil } = await supabase
    .from("perfiles")
    .select("id, nombre, codigo_mozo, rol, color, activo")
    .eq("id", uid)
    .maybeSingle<Perfil>();

  if (!perfil || !perfil.activo) redirect("/salir?motivo=inactivo");
  if (roles && !roles.includes(perfil.rol)) redirect(homeDe(perfil.rol));
  return perfil;
}
