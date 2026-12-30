"use client";

/* Sonidos sintetizados con Web Audio: sin archivos, sin latencia de red. */

let ctx: AudioContext | null = null;

function audio(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  return ctx;
}

/** Llamar dentro de un gesto del usuario (click / touch). */
export async function desbloquearAudio(): Promise<boolean> {
  const c = audio();
  if (!c) return false;
  if (c.state === "suspended") {
    // tope de 1 s: nunca bloquear la UI esperando al audio
    await Promise.race([c.resume().catch(() => undefined), new Promise((r) => setTimeout(r, 1000))]);
  }
  // un "silencio" para terminar de desbloquear iOS
  const o = c.createOscillator();
  const g = c.createGain();
  g.gain.value = 0;
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + 0.01);
  return c.state === "running";
}

export function audioListo(): boolean {
  return ctx?.state === "running";
}

function tono(freq: number, inicio: number, dur: number, vol = 0.22, tipo: OscillatorType = "sine") {
  const c = audio();
  if (!c || c.state !== "running") return;
  const t = c.currentTime + inicio;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

/** Campanita de "pedido nuevo": tres notas ascendentes, clara pero no estridente. */
export function sonarNuevo() {
  tono(784, 0, 0.35); // sol
  tono(1046.5, 0.16, 0.4); // do
  tono(1318.5, 0.32, 0.6, 0.18); // mi
}

/** "Pidieron la cuenta": ding-dong descendente, distinto del pedido nuevo. */
export function sonarCuenta() {
  tono(1174.7, 0, 0.45, 0.22, "triangle"); // re
  tono(880, 0.3, 0.7, 0.2, "triangle"); // la
}

/** Aviso corto de "pedido listo" en el celular. */
export function sonarListo() {
  tono(1318.5, 0, 0.18, 0.25, "triangle");
  tono(1760, 0.14, 0.32, 0.22, "triangle");
}

export function vibrar(patron: number | number[] = [180, 80, 180]) {
  try {
    navigator.vibrate?.(patron);
  } catch {
    /* iOS no soporta vibrate */
  }
}

/* ---------------------------- Notificaciones ---------------------------- */

export async function pedirPermisoNotificaciones(): Promise<NotificationPermission | "no-soportado"> {
  if (typeof Notification === "undefined") return "no-soportado";
  if (Notification.permission !== "default") return Notification.permission;
  try {
    return await Notification.requestPermission();
  } catch {
    return "denied";
  }
}

export async function notificar(titulo: string, cuerpo: string, tag?: string) {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;
  const opciones: NotificationOptions = { body: cuerpo, tag, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png" };
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(titulo, opciones);
      return;
    }
    new Notification(titulo, opciones);
  } catch {
    /* en Android `new Notification` falla sin SW; ignoramos */
  }
}

/* ------------------------------ Wake Lock ------------------------------ */

let lock: WakeLockSentinel | null = null;
let quiereLock = false;

export async function mantenerPantallaPrendida(): Promise<boolean> {
  quiereLock = true;
  try {
    if (!("wakeLock" in navigator)) return false;
    lock = await navigator.wakeLock.request("screen");
    return true;
  } catch {
    return false;
  }
}

if (typeof document !== "undefined") {
  document.addEventListener("visibilitychange", () => {
    if (quiereLock && document.visibilityState === "visible" && (!lock || lock.released)) {
      void mantenerPantallaPrendida();
    }
  });
}

/* ------------------------- Título que parpadea ------------------------- */

let tituloBase = "";
let parpadeo: ReturnType<typeof setInterval> | null = null;

export function parpadearTitulo(mensaje: string | null) {
  if (typeof document === "undefined") return;
  if (!tituloBase) tituloBase = document.title;
  if (parpadeo) {
    clearInterval(parpadeo);
    parpadeo = null;
  }
  if (!mensaje) {
    document.title = tituloBase;
    return;
  }
  let on = true;
  document.title = mensaje;
  parpadeo = setInterval(() => {
    on = !on;
    document.title = on ? mensaje : tituloBase;
  }, 1000);
}
