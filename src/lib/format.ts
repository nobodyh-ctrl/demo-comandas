const pesos = new Intl.NumberFormat("es-AR", {
  style: "currency",
  currency: "ARS",
  maximumFractionDigits: 0,
});

export function precio(n: number): string {
  // Intl usa espacio duro; lo normalizamos para tests y lectura
  return pesos.format(n).replace(/ /g, " ");
}

export function minutosDesde(iso: string | null | undefined, ahora: number): number {
  if (!iso) return 0;
  return Math.max(0, Math.floor((ahora - new Date(iso).getTime()) / 60000));
}

export function tiempo(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m}` : `${h} h`;
}

export function hora(iso: string): string {
  return new Date(iso).toLocaleTimeString("es-AR", { hour: "2-digit", minute: "2-digit", hour12: false });
}

/** "lun 30/12" */
export function fechaCorta(iso: string): string {
  const d = new Date(iso);
  const dia = d.toLocaleDateString("es-AR", { weekday: "short" }).replace(".", "");
  return `${dia} ${d.toLocaleDateString("es-AR", { day: "2-digit", month: "2-digit" })}`;
}

/** "lunes 30 de diciembre de 2026" */
export function fechaLarga(iso: string): string {
  return new Date(iso).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

export function iniciales(nombre: string): string {
  return nombre
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]!.toUpperCase())
    .join("");
}

/** Minúsculas y sin tildes: "Café" -> "cafe", "Ñoquis" -> "noquis". */
export function normalizar(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function plural(n: number, uno: string, muchos: string) {
  return `${n} ${n === 1 ? uno : muchos}`;
}

/** Traduce errores técnicos a algo que entienda un mozo. */
export function mensajeError(e: unknown): string {
  const msg =
    typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  const code = typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : "";
  if (/Failed to fetch|NetworkError|network|fetch failed|Load failed/i.test(msg)) {
    return "No hay conexión. Revisá el wifi o los datos.";
  }
  if (code === "23505" && /cuentas_una_viva_por_mesa/.test(msg)) {
    return "Esa mesa la acaba de abrir otro mozo.";
  }
  if (code === "23505" && /mesas_numero_key/.test(msg)) {
    return "Hay dos mesas con el mismo número.";
  }
  if (code === "42501" || /row-level security/i.test(msg)) {
    return /[a-záéíóú]/.test(msg) && !/row-level/i.test(msg) ? msg : "No tenés permiso para hacer eso.";
  }
  if (code.startsWith("P0") || code === "22023") return msg;
  return "Algo salió mal. Probá de nuevo.";
}
