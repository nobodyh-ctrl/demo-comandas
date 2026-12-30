import { chromium, expect, test } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { createECDH, randomBytes } from "node:crypto";

/**
 * Web Push de punta a punta: el mozo activa las notificaciones, la cocina marca "Listo",
 * el servidor envía el push (FCM) y el service worker muestra la notificación del sistema.
 * Requiere internet (servicio de push de Google). En iPhone se prueba a mano (app instalada).
 */
config({ path: ".env.local", quiet: true });
const CLAVE_PC = process.env.DEMO_PC_PASSWORD ?? "demo1234";
const BASE = process.env.E2E_URL ?? "http://localhost:3100";

async function admin() {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const { error } = await sb.auth.signInWithPassword({ email: "admin@demo.local", password: CLAVE_PC });
  if (error) throw error;
  return sb;
}

/**
 * Nota: Chrome automatizado (Playwright) no se conecta al servicio de push de Google, así que
 * la suscripción real se prueba a mano en el celular. Acá se prueba cada tramo por separado:
 *  1) el service worker muestra la notificación cuando llega un push (DevTools deliverPushMessage)
 *  2) el servidor autoriza, encuentra los dispositivos del mozo y envía (suscripción sintética)
 */
test("push: el service worker muestra la notificación del sistema al recibir un push", async () => {
  const navegador = await chromium.launch({ channel: "chrome" });
  try {
    const ctx = await navegador.newContext({ baseURL: BASE, permissions: ["notifications"] });
    const p = await ctx.newPage();
    await p.goto("/login");
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.reload();

    const cdp = await ctx.newCDPSession(p);
    const registro = new Promise<string>((ok) =>
      cdp.on("ServiceWorker.workerRegistrationUpdated", (e) => {
        const r = e.registrations.find((x) => x.scopeURL.startsWith(BASE) && !x.isDeleted);
        if (r) ok(r.registrationId);
      }),
    );
    await cdp.send("ServiceWorker.enable");
    const registrationId = await registro;

    // el SW avisa a la pestaña cada vez que muestra una notificación (Chrome headless no las
    // conserva en getNotifications, así que se verifica por este mensaje)
    await p.evaluate(() => {
      const w = window as unknown as { __push: string[] };
      w.__push = [];
      navigator.serviceWorker.addEventListener("message", (e) => {
        if (e.data?.tipo === "push-mostrado") w.__push.push(e.data.titulo);
      });
    });

    // reintenta la entrega hasta que el worker esté activo y muestre la notificación
    await expect
      .poll(
        async () => {
          await cdp
            .send("ServiceWorker.deliverPushMessage", {
              origin: new URL(BASE).origin,
              registrationId,
              data: JSON.stringify({ titulo: "Pedido listo — Mesa 9", cuerpo: "2× Flan mixto", url: "/mozo", tag: "listo-e2e" }),
            })
            .catch(() => undefined);
          await p.waitForTimeout(300);
          return p.evaluate(() => (window as unknown as { __push: string[] }).__push);
        },
        { timeout: 15_000 },
      )
      .toContain("Pedido listo — Mesa 9");
  } finally {
    await navegador.close();
  }
});

test("push: al marcar listo, el servidor envía a los celulares del mozo", async () => {
  test.setTimeout(120_000);
  await (await admin()).rpc("reiniciar_demo");
  const navegador = await chromium.launch({ channel: "chrome" });

  // celular sintético del mozo 101: claves P-256 válidas, endpoint de FCM inexistente
  const mozoSb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  await mozoSb.auth.signInWithPassword({ email: "mozo-101@comandas.local", password: "cmd-1234" });
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-${randomBytes(8).toString("hex")}`;
  const { error } = await mozoSb.rpc("registrar_push", {
    p_endpoint: endpoint,
    p_p256dh: ecdh.getPublicKey().toString("base64url"),
    p_auth: randomBytes(16).toString("base64url"),
    p_user_agent: "e2e",
  });
  expect(error).toBeNull();

  try {
    // ---- la cocina marca "listo" el pedido en preparación de la mesa 3 (Carla, mozo 101)
    const pc = await navegador.newContext({ baseURL: BASE, viewport: { width: 1440, height: 900 } });
    const c = await pc.newPage();
    await c.goto("/login/pc");
    await c.getByLabel("Email").fill("cocina@demo.local");
    await c.getByLabel("Contraseña").fill(CLAVE_PC);
    await c.getByRole("button", { name: "Entrar" }).click();
    await c.waitForURL("**/pc");
    await c.getByRole("dialog").getByRole("button", { name: "Iniciar turno" }).click();
    await c.getByRole("tab", { name: /Cocina/ }).click();

    const respuesta = c.waitForResponse((r) => r.url().includes("/api/push/listo"));
    await c.getByRole("article", { name: /^Mesa 3,/ }).getByRole("button", { name: "Listo" }).click();
    const r = await respuesta;
    expect(r.status()).toBe(200);
    const json = (await r.json()) as { enviados: number; dispositivos: number };
    // encontró el celular del mozo e intentó el envío (FCM rechaza el endpoint inventado)
    expect(json.dispositivos).toBeGreaterThan(0);
  } finally {
    await mozoSb.from("push_suscripciones").delete().eq("endpoint", endpoint);
    await navegador.close();
    await (await admin()).rpc("reiniciar_demo");
  }
});

test("push: la API rechaza a quien no es cocina", async () => {
  const navegador = await chromium.launch({ channel: "chrome" });
  try {
    const ctx = await navegador.newContext({ baseURL: BASE });
    const p = await ctx.newPage();
    // sin sesión: el middleware lo manda al login, nunca llega a enviar
    const anon = await ctx.request.post("/api/push/listo", {
      data: { pedidoId: "00000000-0000-4000-8000-000000000000" },
      maxRedirects: 0,
    });
    expect([307, 401]).toContain(anon.status());

    await p.goto("/login");
    await p.getByLabel("Código de mozo").fill("102");
    await p.getByLabel("Contraseña", { exact: true }).fill("1234");
    await p.getByRole("button", { name: "Entrar" }).click();
    await p.waitForURL("**/mozo");
    const mozo = await ctx.request.post("/api/push/listo", { data: { pedidoId: "00000000-0000-4000-8000-000000000000" } });
    expect(mozo.status()).toBe(403);
  } finally {
    await navegador.close();
  }
});

test("popup de notificaciones: aparece al entrar y con 'Ahora no' queda el botón (no insiste)", async () => {
  const navegador = await chromium.launch({ channel: "chrome" });
  try {
    const ctx = await navegador.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 } });
    const p = await ctx.newPage();
    await p.goto("/login");
    await p.getByLabel("Código de mozo").fill("103");
    await p.getByLabel("Contraseña", { exact: true }).fill("1234");
    await p.getByRole("button", { name: "Entrar" }).click();
    await p.waitForURL("**/mozo");

    const popup = p.getByRole("alertdialog", { name: "¿Activar notificaciones?" });
    await expect(popup).toBeVisible({ timeout: 10_000 });
    await expect(popup.getByRole("button", { name: "Sí, activar" })).toBeVisible();
    await popup.getByRole("button", { name: "Ahora no" }).click();
    await expect(popup).toBeHidden();
    await expect(p.getByRole("button", { name: /Activar notificaciones/ })).toBeVisible();

    await p.reload(); // dentro de las 8 horas no vuelve a preguntar
    await expect(p.getByRole("button", { name: /Activar notificaciones/ })).toBeVisible({ timeout: 10_000 });
    await expect(popup).toHaveCount(0);
  } finally {
    await navegador.close();
  }
});

test("las notificaciones siguen activas al salir y volver a entrar (no se pide de nuevo)", async () => {
  const endpoint = `https://fcm.googleapis.com/fcm/send/e2e-${randomBytes(8).toString("hex")}`;
  const navegador = await chromium.launch({ channel: "chrome" });
  const mateo = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  await mateo.auth.signInWithPassword({ email: "mozo-102@comandas.local", password: "cmd-1234" });
  const registrado = async () =>
    ((await mateo.from("push_suscripciones").select("id").eq("endpoint", endpoint)).data ?? []).length > 0;

  try {
    const ctx = await navegador.newContext({ baseURL: BASE, viewport: { width: 390, height: 844 }, permissions: ["notifications"] });
    // PushManager simulado: el servicio de push real no funciona en Chrome automatizado
    await ctx.addInitScript((ep: string) => {
      const sub = {
        endpoint: ep,
        expirationTime: null,
        toJSON: () => ({ endpoint: ep, keys: { p256dh: "B".repeat(87), auth: "A".repeat(22) } }),
        unsubscribe: async () => {
          localStorage.setItem("__desuscripto", "1");
          localStorage.removeItem("__sub");
          return true;
        },
      };
      PushManager.prototype.getSubscription = async () => (localStorage.getItem("__sub") ? (sub as unknown as PushSubscription) : null);
      PushManager.prototype.subscribe = async () => {
        localStorage.setItem("__sub", "1");
        return sub as unknown as PushSubscription;
      };
    }, endpoint);
    const p = await ctx.newPage();

    const entrar = async () => {
      await p.goto("/login");
      await p.getByLabel("Código de mozo").fill("102");
      await p.getByLabel("Contraseña", { exact: true }).fill("1234");
      await p.getByRole("button", { name: "Entrar" }).click();
      await p.waitForURL("**/mozo");
      await expect(p.getByRole("heading", { name: "Mesas" })).toBeVisible();
    };

    await entrar();
    await expect.poll(registrado, { timeout: 15_000 }).toBe(true); // queda activo para Mateo
    await expect(p.getByRole("alertdialog", { name: "¿Activar notificaciones?" })).toHaveCount(0);

    // cerrar sesión: el servidor deja de avisarle a este celular, pero NO se desuscribe
    await p.getByRole("button", { name: /Menú de Mateo/ }).click();
    await p.getByRole("button", { name: "Cerrar sesión" }).click();
    await p.getByRole("alertdialog").getByRole("button", { name: "Cerrar sesión" }).click();
    await p.waitForURL("**/login");
    await expect.poll(registrado, { timeout: 10_000 }).toBe(false);
    expect(await p.evaluate(() => localStorage.getItem("__desuscripto"))).toBeNull();

    // vuelve a entrar: activo otra vez sin preguntar nada
    await entrar();
    await expect.poll(registrado, { timeout: 15_000 }).toBe(true);
    await expect(p.getByRole("alertdialog", { name: "¿Activar notificaciones?" })).toHaveCount(0);
    await expect(p.getByRole("button", { name: /Activar notificaciones/ })).toHaveCount(0);
  } finally {
    await mateo.from("push_suscripciones").delete().eq("endpoint", endpoint);
    await navegador.close();
  }
});
