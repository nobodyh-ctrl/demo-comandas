// Variables públicas: Next las inlinea en el bundle del cliente.
// La clave secreta (SUPABASE_SECRET_KEY) NUNCA se importa desde acá.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
export const SUPABASE_PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";

/** Cookies de sesión de larga duración: el mozo no vuelve a loguearse nunca. */
export const COOKIE_OPTIONS = {
  path: "/",
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  maxAge: 60 * 60 * 24 * 400, // 400 días (máximo que aceptan los navegadores)
};

export function fotoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http")) return path;
  return `${SUPABASE_URL}/storage/v1/object/public/productos/${path}`;
}
