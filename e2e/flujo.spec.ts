import { chromium, expect, test, type Browser, type Page } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

config({ path: ".env.local", quiet: true });
const CLAVE_PC = process.env.DEMO_PC_PASSWORD ?? "demo1234";
const BASE = process.env.E2E_URL ?? "http://localhost:3100";

/** Deja la demo en su estado inicial (como el botón "Reiniciar demo"). */
async function reiniciarDemo() {
  const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
    auth: { persistSession: false },
  });
  const { error: e1 } = await sb.auth.signInWithPassword({ email: "admin@demo.local", password: CLAVE_PC });
  if (e1) throw e1;
  const { error } = await sb.rpc("reiniciar_demo");
  if (error) throw error;
}

async function loginMozo(page: Page, codigo = "101", clave = "1234") {
  await page.goto("/login");
  await page.getByLabel("Código de mozo").fill(codigo);
  await page.getByLabel("Contraseña", { exact: true }).fill(clave);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL("**/mozo");
  await responderPopupNotificaciones(page, "Ahora no");
  await expect(page.getByRole("heading", { name: "Mesas" })).toBeVisible();
}

/** El popup "¿Activar notificaciones?" aparece al entrar si todavía no están activadas. */
async function responderPopupNotificaciones(page: Page, respuesta: "Ahora no" | "Sí, activar") {
  const popup = page.getByRole("alertdialog", { name: "¿Activar notificaciones?" });
  await popup.waitFor({ state: "visible", timeout: 5_000 }).catch(() => undefined);
  if (await popup.isVisible()) await popup.getByRole("button", { name: respuesta }).click();
}

test.describe.serial("flujo completo mozo → cocina → mozo", () => {
  let browser: Browser;
  let mozo: Page;
  let cocina: Page;

  test.beforeAll(async () => {
    await reiniciarDemo();
    browser = await chromium.launch({ channel: "chrome" });
    const ctxMozo = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, baseURL: BASE });
    const ctxPC = await browser.newContext({ viewport: { width: 1440, height: 900 }, baseURL: BASE });
    mozo = await ctxMozo.newPage();
    cocina = await ctxPC.newPage();
  });

  test.afterAll(async () => {
    await browser?.close();
    await reiniciarDemo();
  });

  test("login: errores en criollo y entrada del mozo", async () => {
    await mozo.goto("/login");
    await mozo.getByLabel("Código de mozo").fill("101");
    await mozo.getByLabel("Contraseña", { exact: true }).fill("0000");
    await mozo.getByRole("button", { name: "Entrar" }).click();
    await expect(mozo.getByRole("alert").filter({ hasText: "Código o contraseña incorrectos" })).toBeVisible();
    await loginMozo(mozo);
  });

  test("la cocina inicia turno", async () => {
    await cocina.goto("/login/pc");
    await cocina.getByLabel("Email").fill("cocina@demo.local");
    await cocina.getByLabel("Contraseña").fill(CLAVE_PC);
    await cocina.getByRole("button", { name: "Entrar" }).click();
    await cocina.waitForURL("**/pc");
    await cocina.getByRole("dialog").getByRole("button", { name: "Iniciar turno" }).click();
    await expect(cocina.getByRole("dialog")).toBeHidden();
    await cocina.getByRole("tab", { name: /Cocina/ }).click();
    await expect(cocina.getByRole("status").filter({ hasText: "En vivo" })).toBeVisible({ timeout: 15_000 });
    await expect(cocina.getByRole("status", { name: /Turno activo/ })).toBeVisible();
  });

  test("el turno sigue abierto al navegar: no vuelve a pedir 'Iniciar turno'", async () => {
    await cocina.getByRole("link", { name: "Turnos" }).click();
    await cocina.waitForURL("**/pc/turnos");
    await cocina.getByRole("link", { name: "Volver al salón" }).click();
    await cocina.waitForURL("**/pc");
    await expect(cocina.getByText(/Turno activo ·/).first()).toBeVisible();
    await expect(cocina.getByRole("dialog")).toHaveCount(0);
    await cocina.getByRole("tab", { name: /Cocina/ }).click();
  });

  test("el mozo ve el turno activo", async () => {
    await expect(mozo.getByRole("status", { name: /Turno activo/ })).toBeVisible({ timeout: 10_000 });
  });

  test("el mozo abre la mesa 4 y toma un pedido de 4 productos en menos de 20 s", async () => {
    const inicio = Date.now();
    await mozo.getByRole("button", { name: /^Mesa 4, Libre/ }).click();
    await mozo.getByRole("button", { name: "4 comensales" }).click();

    const buscar = mozo.getByLabel("Buscar producto");
    await expect(buscar).toBeVisible();
    for (const [q, nombre] of [
      ["mila", "Milanesa napolitana"],
      ["muzza", "Pizza muzzarella"],
      ["cafe", "Café"],
    ] as const) {
      await buscar.fill(q);
      await mozo.getByRole("button", { name: `Agregar ${nombre}`, exact: true }).click();
    }
    await buscar.fill("");
    await mozo.getByRole("tab", { name: "Bebidas" }).click();
    await mozo.getByRole("button", { name: "Agregar Coca-Cola 500 ml", exact: true }).click();

    await mozo.getByRole("button", { name: /Revisar/ }).click();
    // doble toque a propósito: no debe duplicar
    await mozo.getByRole("button", { name: "Enviar a cocina" }).dblclick();
    await expect(mozo.getByText("Enviado a cocina ✓")).toBeVisible({ timeout: 10_000 });
    expect(Date.now() - inicio).toBeLessThan(20_000);
  });

  test("la cocina lo recibe en menos de 2 s, una sola vez, y lo marca listo", async () => {
    const card = cocina.getByRole("article", { name: /^Mesa 4,/ });
    await expect(card).toBeVisible({ timeout: 2_000 });
    await expect(card).toHaveCount(1);
    await card.getByRole("button", { name: "Empezar" }).click();
    await card.getByRole("button", { name: "Listo" }).click();
  });

  test("el mozo recibe el aviso de pedido listo", async () => {
    await expect(mozo.getByRole("region", { name: "Pedidos listos" }).getByText(/Listo — Mesa 4/i)).toBeVisible({ timeout: 5_000 });
  });

  test("la PC avisa cuando una mesa pide la cuenta", async () => {
    await mozo.getByRole("tab", { name: "Cuenta" }).click();
    await mozo.getByRole("button", { name: "Pidió la cuenta" }).click();
    const franja = cocina.getByRole("region", { name: "Cuentas pedidas" });
    await expect(franja.getByText(/Mesa 4 ·/)).toBeVisible({ timeout: 5_000 });
    await expect(cocina.getByText(/Mesa 4 pidió la cuenta/)).toBeVisible(); // aviso en la app
  });

  test("al finalizar el turno se ve el resumen y se descarga el PDF", async () => {
    await mozo.getByRole("button", { name: "Cerrar mesa" }).click();
    const avisoPush = mozo.waitForResponse((r) => r.url().includes("/api/push/mesa-cerrada"));
    await mozo.getByRole("alertdialog").getByRole("button", { name: "Cerrar mesa" }).click();
    // aviso de mesa cerrada: confirmación al mozo, aviso en la PC y push a los demás mozos
    await expect(mozo.getByText(/Cerraste la mesa 4/)).toBeVisible({ timeout: 5_000 });
    await expect(cocina.getByText(/Mesa 4 cerrada/)).toBeVisible({ timeout: 5_000 });
    expect((await avisoPush).status()).toBe(200);
    await expect(cocina.getByRole("region", { name: "Cuentas pedidas" }).getByText(/Mesa 4 ·/)).toBeHidden({ timeout: 5_000 });

    await cocina.getByRole("button", { name: "Finalizar turno" }).click();
    await cocina.getByRole("alertdialog").getByRole("button", { name: "Finalizar turno" }).click();
    await cocina.waitForURL("**/pc/turnos/**");
    await expect(cocina.getByText("Cierre de turno")).toBeVisible();
    await expect(cocina.getByText(/Mesa 4 cerrada/)).toBeVisible();
    await expect(cocina.getByText(/Milanesa napolitana/).first()).toBeVisible();

    const descarga = cocina.waitForEvent("download");
    await cocina.getByRole("button", { name: "Descargar PDF" }).click();
    const archivo = await descarga;
    expect(archivo.suggestedFilename()).toMatch(/^turno-\d{4}-\d{2}-\d{2}-\d{4}\.pdf$/);
    const ruta = await archivo.path();
    expect((await import("node:fs")).readFileSync(ruta).subarray(0, 4).toString()).toBe("%PDF");
  });
});

test("la sesión sobrevive a cerrar y reabrir el navegador", async () => {
  const dir = mkdtempSync(join(tmpdir(), "comandas-sesion-"));
  try {
    const ctx1 = await chromium.launchPersistentContext(dir, { channel: "chrome", baseURL: BASE });
    await loginMozo(await ctx1.newPage(), "102");
    await ctx1.close(); // "cierra el navegador"

    const ctx2 = await chromium.launchPersistentContext(dir, { channel: "chrome", baseURL: BASE });
    const p = await ctx2.newPage();
    await p.goto("/");
    await p.waitForURL("**/mozo");
    await expect(p.getByRole("heading", { name: "Mesas" })).toBeVisible();
    await ctx2.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
