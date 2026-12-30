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
  await expect(page.getByRole("heading", { name: "Mesas" })).toBeVisible();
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
    await cocina.getByRole("button", { name: "Iniciar turno" }).click();
    await cocina.getByRole("tab", { name: /Cocina/ }).click();
    await expect(cocina.getByRole("status").filter({ hasText: "En vivo" })).toBeVisible({ timeout: 15_000 });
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
