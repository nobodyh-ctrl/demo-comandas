/**
 * pnpm seed — deja la demo lista para mostrar.
 * 1) crea/actualiza usuarios (mozos 101-103, cocina y admin) con su perfil
 * 2) sube las fotos de productos a Storage (assets/productos/*.webp)
 * 3) ejecuta seed_demo(): carta, plano y mesas ocupadas con pedidos
 *
 * Requiere en .env.local: NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SECRET_KEY (nunca se commitea).
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { claveDeMozo, emailDeMozo } from "../src/lib/local";

config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
if (!url || !secret) {
  console.error("Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SECRET_KEY en .env.local");
  process.exit(1);
}

const sb = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });

type Rol = "mozo" | "cocina" | "admin";
interface Usuario {
  email: string;
  password: string;
  nombre: string;
  rol: Rol;
  color: string;
  codigo_mozo: string | null;
}

const CLAVE_PC = process.env.DEMO_PC_PASSWORD ?? "demo1234";

const USUARIOS: Usuario[] = [
  { email: emailDeMozo("101"), password: claveDeMozo("1234"), nombre: "Carla Benítez", rol: "mozo", color: "#C2410C", codigo_mozo: "101" },
  { email: emailDeMozo("102"), password: claveDeMozo("1234"), nombre: "Mateo Ruiz", rol: "mozo", color: "#1D4ED8", codigo_mozo: "102" },
  { email: emailDeMozo("103"), password: claveDeMozo("1234"), nombre: "Lucía Sosa", rol: "mozo", color: "#0F766E", codigo_mozo: "103" },
  { email: "cocina@demo.local", password: CLAVE_PC, nombre: "Cocina", rol: "cocina", color: "#57534E", codigo_mozo: null },
  { email: "admin@demo.local", password: CLAVE_PC, nombre: "Guille Ferreyra", rol: "admin", color: "#B3261E", codigo_mozo: null },
];

async function usuarios() {
  const { data, error } = await sb.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (error) throw error;
  for (const u of USUARIOS) {
    const existente = data.users.find((x) => x.email === u.email);
    let id = existente?.id;
    if (existente) {
      const { error } = await sb.auth.admin.updateUserById(existente.id, {
        password: u.password,
        app_metadata: { rol: u.rol },
        email_confirm: true,
      });
      if (error) throw error;
    } else {
      const { data: creado, error } = await sb.auth.admin.createUser({
        email: u.email,
        password: u.password,
        email_confirm: true,
        app_metadata: { rol: u.rol },
      });
      if (error) throw new Error(`${u.email}: ${error.message}`);
      id = creado.user.id;
    }
    const { error: e2 } = await sb
      .from("perfiles")
      .upsert({ id, nombre: u.nombre, rol: u.rol, color: u.color, codigo_mozo: u.codigo_mozo, activo: true });
    if (e2) throw e2;
    console.log(`  ✓ ${u.rol.padEnd(6)} ${u.codigo_mozo ?? u.email}  (${u.nombre})`);
  }
}

async function fotos(): Promise<string[]> {
  const dir = join(process.cwd(), "assets", "productos");
  if (!existsSync(dir)) {
    console.log("  (sin assets/productos, salteo fotos)");
    return [];
  }
  const archivos = readdirSync(dir).filter((f) => f.endsWith(".webp"));
  for (const f of archivos) {
    const { error } = await sb.storage
      .from("productos")
      .upload(f, readFileSync(join(dir, f)), { contentType: "image/webp", upsert: true, cacheControl: "604800" });
    if (error) throw new Error(`${f}: ${error.message}`);
  }
  console.log(`  ✓ ${archivos.length} fotos subidas`);
  return archivos;
}

async function main() {
  console.log("→ Usuarios");
  await usuarios();
  console.log("→ Fotos");
  const subidas = await fotos();
  console.log("→ Carta, plano y mesas");
  // reiniciar_demo = limpiar turnos/movimientos + seed_demo (permitido a service_role)
  const { error } = await sb.rpc("reiniciar_demo");
  if (error) throw error;
  for (const f of subidas) {
    await sb.from("productos").update({ foto_url: f }).eq("slug", f.replace(/\.webp$/, ""));
  }
  console.log("✓ Demo lista");
}

main().catch((e) => {
  console.error("✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
