/**
 * pnpm verificar:turnos — prueba turnos, registro de movimientos y resumen contra la base real.
 * Usa solo la clave pública (como los navegadores). Reinicia la demo al empezar y al terminar.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { randomUUID } from "node:crypto";
import { claveDeMozo, emailDeMozo } from "../src/lib/local";

config({ path: ".env.local", quiet: true });
const CLAVE_PC = process.env.DEMO_PC_PASSWORD ?? "demo1234";
const mk = () =>
  createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });

let fallos = 0;
const ok = (c: boolean, m: string) => {
  console.log(`${c ? "  ✓" : "  ✗"} ${m}`);
  if (!c) fallos++;
};

async function main() {
  const adm = mk();
  await adm.auth.signInWithPassword({ email: "admin@demo.local", password: CLAVE_PC });
  const coc = mk();
  await coc.auth.signInWithPassword({ email: "cocina@demo.local", password: CLAVE_PC });
  const moz = mk();
  await moz.auth.signInWithPassword({ email: emailDeMozo("101"), password: claveDeMozo("1234") });

  await adm.rpc("reiniciar_demo");
  ok(!!(await moz.rpc("iniciar_turno")).error, "el mozo NO puede iniciar turno");
  const t1 = await coc.rpc("iniciar_turno");
  const t2 = await adm.rpc("iniciar_turno");
  ok(!t1.error && t1.data === t2.data, "iniciar turno es idempotente (un solo turno abierto)");
  const { data: tv } = await moz.from("turnos").select("id").is("cerrado_en", null).maybeSingle();
  ok(tv?.id === t1.data, "el mozo ve el turno activo");
  ok(((await moz.from("eventos_turno").select("id")).data ?? []).length === 0, "el mozo NO ve los movimientos");

  const { data: me } = await moz.auth.getUser();
  const { data: mesa } = await moz.from("v_mesas_estado").select("id").eq("estado", "libre").order("numero").limit(1).single();
  const { data: cta } = await moz
    .from("cuentas")
    .insert({ mesa_id: mesa!.id, mozo_id: me.user!.id, comensales: 3 })
    .select()
    .single();
  const { data: prods } = await moz.from("productos").select("id, precio").in("slug", ["milanesa-napolitana", "quilmes"]);
  const ped = await moz.rpc("enviar_pedido", {
    p_client_id: randomUUID(),
    p_cuenta_id: cta!.id,
    p_items: prods!.map((p) => ({ producto_id: p.id, cantidad: 2 })),
  });
  await coc.from("pedidos").update({ estado: "en_preparacion" }).eq("id", ped.data);
  await coc.from("pedidos").update({ estado: "listo" }).eq("id", ped.data);
  await moz.from("pedidos").update({ estado: "entregado" }).eq("id", ped.data);
  await moz.from("cuentas").update({ estado: "cuenta_pedida" }).eq("id", cta!.id);
  await moz.from("cuentas").update({ estado: "cerrada" }).eq("id", cta!.id);

  const { data: ev } = await coc.from("eventos_turno").select("tipo").eq("turno_id", t1.data).order("id");
  const tipos = (ev ?? []).map((e) => e.tipo);
  console.log(`    eventos: ${tipos.join(" → ")}`);
  ok(
    JSON.stringify(tipos) ===
      JSON.stringify([
        "turno_iniciado",
        "mesa_abierta",
        "pedido_enviado",
        "pedido_en_preparacion",
        "pedido_listo",
        "pedido_entregado",
        "cuenta_pedida",
        "mesa_cerrada",
      ]),
    "se registran todos los movimientos en orden",
  );

  const esperado = prods!.reduce((s, p) => s + Number(p.precio) * 2, 0);
  const r = await coc.rpc("resumen_turno", { p_turno: t1.data });
  const tot = r.data?.totales;
  ok(
    !r.error && Number(tot.facturado) === esperado && tot.comensales === 3 && tot.items === 4 && tot.cuentas_pedidas === 1,
    `resumen: facturado ${tot?.facturado} (esperado ${esperado}), 3 comensales, 4 ítems, 1 cuenta pedida`,
  );
  ok(r.data?.por_mozo?.[0]?.mozo === "Carla Benítez" && r.data?.productos?.length === 2, "resumen por mozo y productos");
  ok(!!(await moz.rpc("resumen_turno", { p_turno: t1.data })).error, "el mozo NO ve el resumen");
  ok(!!(await moz.rpc("finalizar_turno")).error, "el mozo NO puede finalizar turno");

  const f = await coc.rpc("finalizar_turno");
  const { data: tc } = await coc.from("turnos").select("cerrado_en, resumen").eq("id", t1.data).single();
  ok(!f.error && !!tc?.cerrado_en && Number(tc?.resumen?.totales?.facturado) === esperado, "finalizar guarda el resumen");
  ok(!!(await coc.rpc("finalizar_turno")).error, "no se puede finalizar dos veces");

  await adm.rpc("reiniciar_demo");
  console.log(fallos ? `\n✗ ${fallos} fallos` : "\n✓ Todo OK");
  process.exit(fallos ? 1 : 0);
}

main().catch((e) => {
  console.error("✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
