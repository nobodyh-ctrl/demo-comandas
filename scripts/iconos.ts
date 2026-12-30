/**
 * Genera los íconos de la PWA desde un SVG propio (comanda de papel sobre rojo).
 * pnpm tsx scripts/iconos.ts  [ruta-a-imagen-base-opcional]
 */
import sharp from "sharp";
import { mkdirSync } from "node:fs";
import { join } from "node:path";

const out = join(process.cwd(), "public", "icons");
mkdirSync(out, { recursive: true });

/** Rectángulo 136..376 x 72..400 con borde inferior dentado (10 dientes). */
function ticket() {
  const x0 = 136, x1 = 376, y0 = 72, y1 = 400, dientes = 10, alto = 18;
  const paso = (x1 - x0) / dientes;
  let d = `M${x0} ${y0}H${x1}V${y1}`;
  for (let i = 1; i <= dientes; i++) {
    d += `L${x1 - paso * (i - 0.5)} ${y1 - alto}L${x1 - paso * i} ${y1}`;
  }
  return `${d}Z`;
}

// comanda con borde dentado, renglones y un tilde de "enviado"
const comanda = (pad: number) => `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#b3261e"/>
  <g transform="translate(${pad} ${pad}) scale(${(512 - pad * 2) / 512})">
    <path d="${ticket()}" fill="#f6f1e7"/>
    <rect x="168" y="112" width="120" height="22" rx="4" fill="#1e1b16"/>
    <rect x="168" y="160" width="176" height="12" rx="6" fill="#1e1b16" opacity=".55"/>
    <rect x="168" y="192" width="140" height="12" rx="6" fill="#1e1b16" opacity=".55"/>
    <path d="M200 290l40 40 76-76" fill="none" stroke="#b3261e" stroke-width="30" stroke-linecap="round" stroke-linejoin="round"/>
  </g>
</svg>`;

async function main() {
  const normal = Buffer.from(comanda(24));
  const maskable = Buffer.from(comanda(96)); // zona segura del 80%
  await sharp(normal).resize(192).png().toFile(join(out, "icon-192.png"));
  await sharp(normal).resize(512).png().toFile(join(out, "icon-512.png"));
  await sharp(maskable).resize(512).png().toFile(join(out, "icon-maskable-512.png"));
  await sharp(maskable).resize(180).png().toFile(join(out, "apple-touch-icon.png"));
  await sharp(normal).resize(48).png().toFile(join(out, "favicon-48.png"));
  console.log("✓ íconos en public/icons");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
