import "server-only";

import { NextResponse } from "next/server";
import { sendNotification, type PushSubscription, type WebPushError } from "web-push";
import { z } from "zod";
import { adminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ pedidoId: z.string().uuid() });

interface PedidoListo {
  id: string;
  estado: string;
  mozo_id: string;
  cuentas: { mozo_id: string; mesa_id: string; mesas: { numero: number } | null } | null;
  items: { cantidad: number; productos: { nombre: string } | null }[];
}

/**
 * POST /api/push/listo { pedidoId }
 * La cocina avisa que un pedido está listo → push al/los celulares del mozo.
 * Autorización en el servidor: solo cocina/admin, y solo si el pedido está realmente "listo".
 */
export async function POST(req: Request) {
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Pedido inválido" }, { status: 400 });

  const vapid = {
    subject: process.env.VAPID_SUBJECT ?? "mailto:demo@comandas.local",
    publicKey: process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "",
    privateKey: process.env.VAPID_PRIVATE_KEY ?? "",
  };
  if (!vapid.publicKey || !vapid.privateKey) {
    return NextResponse.json({ error: "Push no configurado" }, { status: 503 });
  }

  // quién llama (con su sesión y RLS)
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const uid = claims?.claims?.sub;
  if (!uid) return NextResponse.json({ error: "No autenticado" }, { status: 401 });
  const { data: perfil } = await supabase.from("perfiles").select("rol, activo").eq("id", uid).maybeSingle();
  if (!perfil?.activo || (perfil.rol !== "cocina" && perfil.rol !== "admin")) {
    return NextResponse.json({ error: "Solo la cocina avisa pedidos listos" }, { status: 403 });
  }

  const { data: pedido } = await supabase
    .from("pedidos")
    .select("id, estado, mozo_id, cuentas(mozo_id, mesa_id, mesas(numero)), items:pedido_items(cantidad, productos(nombre))")
    .eq("id", parsed.data.pedidoId)
    .maybeSingle<PedidoListo>();
  if (!pedido) return NextResponse.json({ error: "No existe el pedido" }, { status: 404 });
  if (pedido.estado !== "listo") return NextResponse.json({ error: "El pedido no está listo" }, { status: 409 });

  const destinatarios = [...new Set([pedido.mozo_id, pedido.cuentas?.mozo_id].filter(Boolean))] as string[];
  const admin = adminClient();
  const { data: subs } = await admin
    .from("push_suscripciones")
    .select("id, endpoint, p256dh, auth")
    .in("perfil_id", destinatarios);

  const mesa = pedido.cuentas?.mesas?.numero;
  const resumen = pedido.items
    .map((i) => `${i.cantidad}× ${i.productos?.nombre ?? ""}`)
    .join(" · ")
    .slice(0, 140);
  const payload = JSON.stringify({
    titulo: `Pedido listo — Mesa ${mesa ?? "?"}`,
    cuerpo: resumen || "Pasá a buscarlo por la cocina.",
    url: pedido.cuentas?.mesa_id ? `/mozo?mesa=${pedido.cuentas.mesa_id}` : "/mozo",
    tag: `listo-${pedido.id}`,
  });

  let enviados = 0;
  const vencidas: string[] = [];
  await Promise.all(
    (subs ?? []).map(async (s) => {
      const sub: PushSubscription = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
      try {
        await sendNotification(sub, payload, { vapidDetails: vapid, TTL: 600, urgency: "high" });
        enviados++;
      } catch (e) {
        const code = (e as WebPushError).statusCode;
        if (code === 404 || code === 410) vencidas.push(s.id); // el celular desinstaló o revocó
      }
    }),
  );
  if (vencidas.length) await admin.from("push_suscripciones").delete().in("id", vencidas);

  return NextResponse.json({ enviados, dispositivos: subs?.length ?? 0 });
}
