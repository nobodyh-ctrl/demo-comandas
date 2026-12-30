import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_OPTIONS, SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "@/lib/env";

const PUBLICAS = ["/login", "/salir", "/offline"];

function esPublica(path: string) {
  return PUBLICAS.some((p) => path === p || path.startsWith(`${p}/`));
}

/**
 * Refresca la sesión (rota el refresh token y reescribe cookies de 400 días)
 * y aplica el ruteo por rol. El rol viaja en app_metadata (no editable por el usuario);
 * la verificación fuerte contra `perfiles` se hace en los layouts y en RLS.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: COOKIE_OPTIONS,
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(toSet) {
        toSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
      },
    },
  });

  // No meter lógica entre createServerClient y getClaims (recomendación de @supabase/ssr)
  const { data } = await supabase.auth.getClaims();
  const claims = data?.claims;
  const path = request.nextUrl.pathname;

  const redirigir = (destino: string) => {
    const url = request.nextUrl.clone();
    url.pathname = destino;
    url.search = "";
    const r = NextResponse.redirect(url);
    // conservar las cookies refrescadas
    response.cookies.getAll().forEach((c) => r.cookies.set(c));
    return r;
  };

  if (!claims) {
    if (esPublica(path)) return response;
    return redirigir(path.startsWith("/pc") ? "/login/pc" : "/login");
  }

  const rol = (claims.app_metadata as { rol?: string } | undefined)?.rol ?? "mozo";
  const home = rol === "mozo" ? "/mozo" : "/pc";

  if (path === "/" || path.startsWith("/login")) return redirigir(home);
  if (path.startsWith("/pc") && rol === "mozo") return redirigir("/mozo");
  if ((path.startsWith("/pc/admin") || path.startsWith("/pc/plano")) && rol !== "admin") {
    return redirigir("/pc");
  }
  if (path.startsWith("/mozo") && rol === "cocina") return redirigir("/pc");

  return response;
}
