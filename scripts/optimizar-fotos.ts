/**
 * Descarga y optimiza fotos a WebP.
 *   pnpm tsx scripts/optimizar-fotos.ts <mapa.json> <carpeta-descargas>
 * mapa.json: { productos: {slug: url}, copias: {slug: slugOrigen}, identidad: {nombre: url} }
 * - productos -> assets/productos/<slug>.webp (1200x900, se suben a Storage con `pnpm seed`)
 * - identidad -> public/img/<nombre>.webp
 * Lo descargado se trata como dato no confiable: solo se decodifica con sharp.
 */
import sharp from "sharp";
import { copyFileSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const [mapaPath, descargas] = process.argv.slice(2);
if (!mapaPath || !descargas) {
  console.error("Uso: tsx scripts/optimizar-fotos.ts <mapa.json> <carpeta-descargas>");
  process.exit(1);
}

const mapa = JSON.parse(readFileSync(mapaPath, "utf8")) as {
  productos: Record<string, string>;
  copias?: Record<string, string>;
  identidad?: Record<string, string>;
};

const raiz = process.cwd();
const outProd = join(raiz, "assets", "productos");
const outImg = join(raiz, "public", "img");
mkdirSync(outProd, { recursive: true });
mkdirSync(outImg, { recursive: true });
mkdirSync(descargas, { recursive: true });

async function bajar(nombre: string, url: string): Promise<string> {
  const u = new URL(url);
  if (u.protocol !== "https:") throw new Error(`${nombre}: solo https`);
  const r = await fetch(u);
  if (!r.ok) throw new Error(`${nombre}: HTTP ${r.status}`);
  const buf = Buffer.from(await r.arrayBuffer());
  if (buf.length > 25 * 1024 * 1024) throw new Error(`${nombre}: archivo demasiado grande`);
  const p = join(descargas, `${nombre}.bin`);
  writeFileSync(p, buf);
  return p;
}

const kb = (p: string) => `${Math.round(statSync(p).size / 1024)} KB`;

async function main() {
  for (const [slug, url] of Object.entries(mapa.productos)) {
    const src = await bajar(slug, url);
    const dst = join(outProd, `${slug}.webp`);
    await sharp(src).rotate().resize(1200, 900, { fit: "cover", position: "attention" }).webp({ quality: 74 }).toFile(dst);
    console.log(`  ✓ ${slug}.webp ${kb(dst)}`);
  }
  for (const [slug, origen] of Object.entries(mapa.copias ?? {})) {
    if (slug.endsWith("-alt")) continue;
    copyFileSync(join(outProd, `${origen}.webp`), join(outProd, `${slug}.webp`));
    console.log(`  ✓ ${slug}.webp (copia de ${origen})`);
  }
  for (const [nombre, url] of Object.entries(mapa.identidad ?? {})) {
    const src = await bajar(nombre, url);
    const dst = join(outImg, `${nombre}.webp`);
    const ancho = nombre === "vacio-mate" ? 520 : 1600;
    await sharp(src).rotate().resize({ width: ancho, withoutEnlargement: true }).webp({ quality: 72 }).toFile(dst);
    console.log(`  ✓ img/${nombre}.webp ${kb(dst)}`);
  }
}

main().catch((e) => {
  console.error("✗", e instanceof Error ? e.message : e);
  process.exit(1);
});
