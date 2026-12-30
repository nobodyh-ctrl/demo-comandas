import "server-only";

import { sendNotification, type PushSubscription, type WebPushError } from "web-push";
import { adminClient } from "@/lib/supabase/admin";

export interface PayloadPush {
  titulo: string;
  cuerpo: string;
  url: string;
  tag: string;
}

function vapid() {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
  const privateKey = process.env.VAPID_PRIVATE_KEY ?? "";
  if (!publicKey || !privateKey) return null;
  return { subject: process.env.VAPID_SUBJECT ?? "mailto:demo@comandas.local", publicKey, privateKey };
}

export const pushConfigurado = () => vapid() !== null;

/**
 * Envía un push a los celulares de los perfiles indicados y limpia las suscripciones vencidas.
 * Solo se llama desde rutas que ya verificaron quién pide el envío.
 */
export async function enviarPush(perfiles: string[], payload: PayloadPush): Promise<{ enviados: number; dispositivos: number }> {
  const v = vapid();
  if (!v || perfiles.length === 0) return { enviados: 0, dispositivos: 0 };
  const admin = adminClient();
  const { data: subs } = await admin.from("push_suscripciones").select("id, endpoint, p256dh, auth").in("perfil_id", perfiles);

  let enviados = 0;
  const vencidas: string[] = [];
  const cuerpo = JSON.stringify(payload);
  await Promise.all(
    (subs ?? []).map(async (s) => {
      const sub: PushSubscription = { endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } };
      try {
        await sendNotification(sub, cuerpo, { vapidDetails: v, TTL: 600, urgency: "high" });
        enviados++;
      } catch (e) {
        const code = (e as WebPushError).statusCode;
        if (code === 404 || code === 410) vencidas.push(s.id); // el celular desinstaló o revocó
      }
    }),
  );
  if (vencidas.length) await admin.from("push_suscripciones").delete().in("id", vencidas);
  return { enviados, dispositivos: subs?.length ?? 0 };
}
