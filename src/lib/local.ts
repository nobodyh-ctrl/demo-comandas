/** Identidad del local de demo (ficticio). */
export const LOCAL = {
  nombre: "Ferreyra & Hijos",
  bajada: "Bodegón · desde 1962",
  barrio: "Boedo",
} as const;

/** El mozo nunca ve esto: su código se mapea a un email interno para Supabase Auth. */
export const emailDeMozo = (codigo: string) => `mozo-${codigo}@comandas.local`;

/**
 * Supabase Auth exige >= 6 caracteres; el mozo usa un PIN corto (ej. 1234).
 * Transformación determinística aplicada en el login y en el alta de mozos.
 * No agrega ni quita seguridad respecto del PIN: el rate limit de Auth es la defensa.
 */
export const claveDeMozo = (pin: string) => `cmd-${pin}`;
