import "server-only";

import { NextResponse } from "next/server";
import { z } from "zod";
import { precio } from "@/lib/format";
import { enviarPush, pushConfigurado } from "@/lib/push-servidor";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ cuentaId: z.string().uuid() });

interface CuentaCerrada {
  id: string;
  estado: string;
  cerrada_en: string | null;
  mozo_id: string;
  mesas: { numero: number } | null;
  pedidos: { pedido_items: { cantidad: number; precio_unitario: number }[] }[];
}

/**
 * POST /api/push/mesa-cerrada { cuentaId }
 * Quien cierra la mesa avisa a los demás mozos que quedó libre (aunque tengan la app cerrada).
 * Solo el mozo de la mesa o cocina/admin, y solo si se cerró hace menos de 2 minutos.
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Cuenta inválida" }, { status: 400 });
  if (!pushConfigurado()) return NextResponse.json({ error: "Push no configurado" }, { status: 503 });

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { data: perfil } = await supabase.from("perfiles").select("rol, activo").eq("id", uid).maybeSingle();
  if (!perfil?.activo) return NextResponse.json({ error: "No autorizado" }, { status: 403 });

  const { data: cuenta } = await supabase
    .from("cuentas")
    .select("id, estado, cerrada_en, mozo_id, mesas(numero), pedidos(pedido_items(cantidad, precio_unitario))")
    .eq("id", parsed.data.cuentaId)
    .maybeSingle<CuentaCerrada>();
  if (!cuenta) return NextResponse.json({ error: "No existe la cuenta" }, { status: 404 });
  if (perfil.rol === "mozo" && cuenta.mozo_id !== uid) {
    return NextResponse.json({ error: "Esa mesa la atiende otro mozo" }, { status: 403 });
  }
  if (cuenta.estado !== "cerrada" || !cuenta.cerrada_en) {
    return NextResponse.json({ error: "La mesa no está cerrada" }, { status: 409 });
  }
  if (Date.now() - new Date(cuenta.cerrada_en).getTime() > 2 * 60_000) {
    return NextResponse.json({ error: "Aviso vencido" }, { status: 409 });
  }

  const admin = adminClient();
  const [{ data: mozos }, { data: quien }] = await Promise.all([
    admin.from("perfiles").select("id").eq("rol", "mozo").eq("activo", true),
    admin.from("perfiles").select("nombre").eq("id", cuenta.mozo_id).maybeSingle(),
  ]);
  const destinatarios = (mozos ?? []).map((m) => m.id).filter((id) => id !== uid); // a todos menos a quien la cerró
  const total = cuenta.pedidos.flatMap((p) => p.pedido_items).reduce((s, i) => s + i.cantidad * Number(i.precio_unitario), 0);

  const resultado = await enviarPush(destinatarios, {
    titulo: `Mesa ${cuenta.mesas?.numero ?? "?"} quedó libre`,
    cuerpo: `Atendió ${quien?.nombre ?? "el salón"} · ${precio(total)}`,
    url: "/mozo",
    tag: `cerrada-${cuenta.id}`,
  });
  return NextResponse.json(resultado);
}
