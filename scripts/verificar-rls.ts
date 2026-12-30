/**
 * pnpm verificar:rls — prueba las reglas de seguridad contra la base real.
 * Usa SOLO la clave pública (como un navegador). Deja la demo como estaba (reinicia al final con admin).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { claveDeMozo, emailDeMozo } from "../src/lib/local";

config({ path: ".env.local", quiet: true });
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const KEY = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!;

let fallos = 0;
const ok = (cond: boolean, msg: string) => {
  console.log(`${cond ? "  ✓" : "  ✗"} ${msg}`);
  if (!cond) fallos++;
};

const cliente = () => createClient(URL, KEY, { auth: { persistSession: false } });

async function login(email: string, password: string): Promise<SupabaseClient> {
  const c = cliente();
  const { error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`login ${email}: ${error.message}`);
  return c;
}

async function main() {
  console.log("→ Anónimo");
  const anon = cliente();
  const a1 = await anon.from("productos").select("id");
  ok((a1.data ?? []).length === 0, "anon no ve la carta");
  const a2 = await anon.from("v_mesas_estado").select("id");
  ok((a2.data ?? []).length === 0, "anon no ve mesas");
  const a3 = await anon.rpc("enviar_pedido", { p_client_id: randomUUID(), p_cuenta_id: randomUUID(), p_items: [] });
  ok(!!a3.error, "anon no puede enviar pedidos");
  const a4 = await anon.auth.signUp({ email: `intruso-${Date.now()}@example.com`, password: "intruso123456" });
  ok(!!a4.error, `registro público deshabilitado${a4.error ? "" : " (¡apagá 'Allow new users to sign up'!)"}`);

  console.log("→ Login");
  const malo = await cliente().auth.signInWithPassword({ email: emailDeMozo("101"), password: claveDeMozo("9999") });
  ok(!!malo.error, "contraseña incorrecta rechazada");
  const m101 = await login(emailDeMozo("101"), claveDeMozo("1234"));
  const m102 = await login(emailDeMozo("102"), claveDeMozo("1234"));
  const admin = await login("admin@demo.local", process.env.DEMO_PC_PASSWORD ?? "demo1234");
  const cocina = await login("cocina@demo.local", process.env.DEMO_PC_PASSWORD ?? "demo1234");
  ok(true, "mozos, cocina y admin entran");

  console.log("→ Mozo 101");
  const { data: mesas } = await m101.from("v_mesas_estado").select("*").order("numero");
  const { count: totalMesas } = await admin.from("mesas").select("id", { count: "exact", head: true });
  ok((mesas ?? []).length > 0 && (mesas ?? []).length === totalMesas, `ve todas las mesas (${mesas?.length} de ${totalMesas})`);
  const estados = new Set((mesas ?? []).map((m) => m.estado));
  ok(["libre", "ocupada", "en_cocina", "pedido_listo", "cuenta_pedida"].every((e) => estados.has(e)), "estados derivados presentes");

  const { data: yo } = await m101.auth.getUser();
  const ajena = mesas!.find((m) => m.cuenta_id && m.mozo_id !== yo.user!.id)!;
  const libre = mesas!.find((m) => m.estado === "libre")!;

  const u1 = await m101.from("cuentas").update({ comensales: 9 }).eq("id", ajena.cuenta_id).select();
  ok((u1.data ?? []).length === 0, "no puede editar la cuenta de otro mozo");

  const { data: prods } = await m101.from("productos").select("id, precio").limit(2);
  const p1 = await m101.rpc("enviar_pedido", {
    p_client_id: randomUUID(),
    p_cuenta_id: ajena.cuenta_id,
    p_items: [{ producto_id: prods![0]!.id, cantidad: 1 }],
  });
  ok(!!p1.error, "no puede pedir en mesa ajena");

  const pr = await m101.from("productos").update({ precio: 1 }).eq("id", prods![0]!.id).select();
  ok((pr.data ?? []).length === 0, "no puede cambiar precios");

  const { data: cuenta, error: ce } = await m101
    .from("cuentas")
    .insert({ mesa_id: libre.id, mozo_id: yo.user!.id, comensales: 2 })
    .select()
    .single();
  ok(!ce && !!cuenta, `abre mesa libre ${libre.numero}`);
  const dup = await m102.from("cuentas").insert({ mesa_id: libre.id, mozo_id: (await m102.auth.getUser()).data.user!.id, comensales: 2 });
  ok(dup.error?.code === "23505", "otro mozo no puede abrir la misma mesa");

  // sin turno activo el mozo no puede enviar pedidos
  const sinTurno = await m101.rpc("enviar_pedido", {
    p_client_id: randomUUID(),
    p_cuenta_id: cuenta!.id,
    p_items: [{ producto_id: prods![0]!.id, cantidad: 1 }],
  });
  ok(!!sinTurno.error && /turno activo/i.test(sinTurno.error.message), "sin turno activo el mozo NO puede enviar pedidos");
  const turno = await cocina.rpc("iniciar_turno");
  ok(!turno.error, "cocina inicia el turno");

  const cid = randomUUID();
  const items = [{ producto_id: prods![0]!.id, cantidad: 2, nota: "sin sal", precio_unitario: 1 }];
  const e1 = await m101.rpc("enviar_pedido", { p_client_id: cid, p_cuenta_id: cuenta!.id, p_items: items });
  const e2 = await m101.rpc("enviar_pedido", { p_client_id: cid, p_cuenta_id: cuenta!.id, p_items: items });
  ok(!e1.error && e1.data === e2.data, "reenviar el mismo pedido no duplica (idempotente)");
  const { data: peds } = await m101.from("pedidos").select("id, items:pedido_items(precio_unitario)").eq("cuenta_id", cuenta!.id);
  ok(peds?.length === 1, "hay un solo pedido");
  ok(Number(peds?.[0]?.items?.[0]?.precio_unitario) === Number(prods![0]!.precio), "precio tomado de la carta, no del cliente");

  const lst = await m101.from("pedidos").update({ estado: "listo" }).eq("id", e1.data);
  ok(!!lst.error, "el mozo no puede marcar 'listo' (eso es de cocina)");

  console.log("→ Cocina");
  const c1 = await cocina.from("pedidos").update({ estado: "en_preparacion" }).eq("id", e1.data).select();
  ok((c1.data ?? []).length === 1, "cocina avanza el pedido");
  const c2 = await cocina.rpc("guardar_plano", { p_zonas: [], p_mesas: [] });
  ok(!!c2.error, "cocina no puede editar el plano");
  const c3 = await cocina.rpc("reiniciar_demo");
  ok(!!c3.error, "cocina no puede reiniciar la demo");

  console.log("→ Admin");
  const r = await admin.rpc("reiniciar_demo");
  ok(!r.error, "admin reinicia la demo");

  console.log(fallos ? `\n✗ ${fallos} fallos` : "\n✓ Todo OK");
  process.exit(fallos ? 1 : 0);
}

main().catch((e) => {
  console.error("✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
