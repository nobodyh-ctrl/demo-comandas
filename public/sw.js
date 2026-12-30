/* Service worker mínimo de Comandas.
 * - Interfaz (JS/CSS/fuentes/íconos): cache-first (archivos con hash, inmutables).
 * - Páginas: network-first con copia en caché, para abrir la app sin red.
 * - Supabase (datos/realtime) NUNCA se cachea: los pedidos sin red van a la cola local.
 */
const VERSION = "v1";
const ESTATICOS = `comandas-estaticos-${VERSION}`;
const PAGINAS = `comandas-paginas-${VERSION}`;
const PRECACHE = ["/offline", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(ESTATICOS)
      .then((c) => c.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => ![ESTATICOS, PAGINAS].includes(k)).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function esEstatico(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/img/") ||
    /\.(?:woff2?|png|webp|svg|ico)$/.test(url.pathname)
  );
}

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase y demás: directo a la red
  if (url.pathname.startsWith("/salir")) return;

  if (esEstatico(url)) {
    event.respondWith(
      caches.open(ESTATICOS).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        const res = await fetch(req);
        if (res.ok) c.put(req, res.clone());
        return res;
      }),
    );
    return;
  }

  if (req.mode === "navigate") {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok && !res.redirected && res.type === "basic") {
            const c = await caches.open(PAGINAS);
            c.put(url.pathname, res.clone()); // sin query: /mozo?mesa=x usa la misma página
          }
          return res;
        } catch {
          const c = await caches.open(PAGINAS);
          return (await c.match(url.pathname)) || (await caches.match("/offline")) || Response.error();
        }
      })(),
    );
  }
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((ws) => {
      const w = ws.find((x) => "focus" in x);
      return w ? w.focus() : self.clients.openWindow("/");
    }),
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "limpiar-paginas") event.waitUntil(caches.delete(PAGINAS));
});
