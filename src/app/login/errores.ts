import type { AuthError } from "@supabase/supabase-js";

export function errorDeLogin(error: AuthError, credenciales: string): string {
  if (error.status === 429) return "Demasiados intentos. Esperá un minuto y probá de nuevo.";
  if (error.status === 400 || /invalid login|invalid credentials/i.test(error.message)) return credenciales;
  if (/fetch|network|load failed/i.test(error.message) || error.status === 0) {
    return "No hay conexión. Revisá el wifi o los datos.";
  }
  return "No pudimos entrar. Probá de nuevo en un ratito.";
}
