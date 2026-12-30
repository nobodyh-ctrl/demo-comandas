"use server";

import { z } from "zod";
import { claveDeMozo, emailDeMozo } from "@/lib/local";
import { adminClient } from "@/lib/supabase/admin";
import { requirePerfil } from "@/lib/supabase/server";

export type Resultado = { ok: true } | { ok: false; error: string };

const MozoSchema = z.object({
  nombre: z.string().trim().min(2, "Poné nombre y apellido").max(60),
  codigo: z.string().regex(/^\d{2,6}$/, "El código son 2 a 6 números"),
  pin: z.string().regex(/^\d{4,8}$/, "La contraseña son 4 a 8 números"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color inválido"),
});

export async function crearMozo(datos: z.input<typeof MozoSchema>): Promise<Resultado> {
  await requirePerfil(["admin"]); // autorización en el servidor, nunca confiar en la UI
  const p = MozoSchema.safeParse(datos);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const { nombre, codigo, pin, color } = p.data;

  const sb = adminClient();
  const { data: existe } = await sb.from("perfiles").select("id").eq("codigo_mozo", codigo).maybeSingle();
  if (existe) return { ok: false, error: `Ya hay un mozo con el código ${codigo}` };

  const { data, error } = await sb.auth.admin.createUser({
    email: emailDeMozo(codigo),
    password: claveDeMozo(pin),
    email_confirm: true,
    app_metadata: { rol: "mozo" },
  });
  if (error || !data.user) return { ok: false, error: "No se pudo crear el usuario" };

  const { error: e2 } = await sb.from("perfiles").insert({ id: data.user.id, nombre, codigo_mozo: codigo, rol: "mozo", color });
  if (e2) {
    await sb.auth.admin.deleteUser(data.user.id); // no dejar usuarios huérfanos
    return { ok: false, error: "No se pudo guardar el perfil" };
  }
  return { ok: true };
}

const PinSchema = z.object({ id: z.string().uuid(), pin: z.string().regex(/^\d{4,8}$/, "La contraseña son 4 a 8 números") });

export async function cambiarPin(datos: z.input<typeof PinSchema>): Promise<Resultado> {
  await requirePerfil(["admin"]);
  const p = PinSchema.safeParse(datos);
  if (!p.success) return { ok: false, error: p.error.issues[0]?.message ?? "Datos inválidos" };
  const sb = adminClient();
  const { data: perfil } = await sb.from("perfiles").select("rol").eq("id", p.data.id).maybeSingle();
  if (perfil?.rol !== "mozo") return { ok: false, error: "Solo se puede cambiar la contraseña de un mozo" };
  const { error } = await sb.auth.admin.updateUserById(p.data.id, { password: claveDeMozo(p.data.pin) });
  return error ? { ok: false, error: "No se pudo cambiar la contraseña" } : { ok: true };
}
