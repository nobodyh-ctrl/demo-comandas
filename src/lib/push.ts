"use client";

import { getSupabase } from "@/lib/supabase/client";

/**
 * Web Push: notificaciones del sistema aunque la app esté cerrada o el celular bloqueado.
 * - Android (Chrome): funciona instalada o en el navegador.
 * - iPhone (iOS 16.4+): SOLO con la app instalada en la pantalla de inicio.
 */

export type EstadoPush =
  | "no-soportado" // navegador sin Push API
  | "ios-instalar" // iPhone en Safari: hay que instalar la app primero
  | "bloqueado" // el usuario negó el permiso
  | "pendiente" // se puede activar (falta el toque)
  | "activo"; // suscripto y registrado

const VAPID = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";

export function esIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/i.test(ua) || (ua.includes("Mac") && "ontouchend" in document);
}

export function esStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function soportaPush(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window && !!VAPID;
}

function claveBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const pad = "=".repeat((4 - (base64url.length % 4)) % 4);
  const b64 = (base64url + pad).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

async function registro(): Promise<ServiceWorkerRegistration | null> {
  if (!("serviceWorker" in navigator)) return null;
  const existente = await navigator.serviceWorker.getRegistration();
  if (existente) return existente;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

export async function estadoPush(): Promise<EstadoPush> {
  if (esIOS() && !esStandalone()) return "ios-instalar";
  if (!soportaPush()) return "no-soportado";
  if (Notification.permission === "denied") return "bloqueado";
  if (Notification.permission !== "granted") return "pendiente";
  const reg = await registro();
  const sub = await reg?.pushManager.getSubscription();
  return sub ? "activo" : "pendiente";
}

async function guardar(sub: PushSubscription) {
  const json = sub.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  if (!json.endpoint || !json.keys?.p256dh || !json.keys.auth) throw new Error("Suscripción incompleta");
  const { error } = await getSupabase().rpc("registrar_push", {
    p_endpoint: json.endpoint,
    p_p256dh: json.keys.p256dh,
    p_auth: json.keys.auth,
    p_user_agent: navigator.userAgent,
  });
  if (error) throw error;
}

/** Nunca dejar la UI girando: si el servicio de push no responde en 15 s, se informa. */
function conTope<T>(p: Promise<T>, ms = 15_000): Promise<T> {
  return Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error("push-timeout")), ms))]);
}

async function suscribir(): Promise<PushSubscription | null> {
  const reg = await registro();
  if (!reg) return null;
  await conTope(navigator.serviceWorker.ready);
  return (
    (await reg.pushManager.getSubscription()) ??
    (await conTope(reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: claveBytes(VAPID) })))
  );
}

/**
 * Llamar DENTRO de un toque del usuario (iOS lo exige para pedir el permiso).
 * El permiso se pide antes de cualquier await para no perder el gesto.
 */
export async function activarPush(): Promise<EstadoPush> {
  if (esIOS() && !esStandalone()) return "ios-instalar";
  if (!soportaPush()) return "no-soportado";
  if (Notification.permission === "denied") return "bloqueado";

  const permiso = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
  if (permiso !== "granted") return permiso === "denied" ? "bloqueado" : "pendiente";

  const sub = await suscribir();
  if (!sub) return "no-soportado";
  await guardar(sub);
  return "activo";
}

/** Si ya había permiso, asegura que la suscripción esté registrada para este usuario (sin pedir nada). */
export async function sincronizarPush(): Promise<void> {
  try {
    if (!soportaPush() || Notification.permission !== "granted") return;
    if (esIOS() && !esStandalone()) return;
    const sub = await suscribir();
    if (sub) await guardar(sub);
  } catch {
    /* sin push la app sigue avisando adentro (banner + sonido) */
  }
}

/**
 * Al cerrar sesión: el servidor deja de mandarle avisos a este celular (se borra el registro),
 * pero la suscripción y el permiso del navegador se CONSERVAN. Al volver a entrar,
 * sincronizarPush() lo re-registra solo, sin volver a preguntar.
 */
export async function desactivarPush(): Promise<void> {
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    const sub = await reg?.pushManager.getSubscription();
    if (!sub) return;
    await getSupabase().from("push_suscripciones").delete().eq("endpoint", sub.endpoint);
  } catch {
    /* no bloquear el cierre de sesión */
  }
}

/** Tras cerrar una mesa: el servidor avisa por push a los demás mozos (aunque tengan la app cerrada). */
export function avisarMesaCerrada(cuentaId: string): void {
  void fetch("/api/push/mesa-cerrada", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ cuentaId }),
    keepalive: true,
  }).catch(() => undefined); // si falla, los mozos con la app abierta igual lo ven en vivo
}
