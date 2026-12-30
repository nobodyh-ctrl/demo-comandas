import { defineConfig } from "@playwright/test";

/**
 * E2E contra la app real (Supabase real). Por defecto usa el build de producción local:
 *   pnpm build && pnpm test:e2e
 * Para probar el deploy: E2E_URL=https://... pnpm test:e2e
 */
const externo = !!process.env.E2E_URL;
const baseURL = process.env.E2E_URL ?? "http://localhost:3100";

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  fullyParallel: false,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL,
    channel: "chrome", // usa el Chrome instalado, sin descargar navegadores
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: externo
    ? undefined
    : { command: "pnpm start --port 3100", url: "http://localhost:3100/login", reuseExistingServer: true, timeout: 60_000 },
});
