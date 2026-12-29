// Deja abrir la app sin señal. Con señal siempre pide la última versión publicada
// (así un cambio en la rutina llega sin trucos) y guarda esa copia para la próxima.
// Tus registros y fotos no pasan por aquí: viven en localStorage e IndexedDB.
const CACHE = "nm-app-1";
const ESPERA = 4000; // con mala señal, a los 4 segundos se usa la copia guardada
const BASICO = [
  "./", "css/estilos.css", "data/ejercicios.js", "data/fotos.js", "data/referencia.js",
  "js/util.js", "js/sesiones.js", "js/mapa.js", "js/app.js", "js/plan.js", "js/diario.js", "js/fotos.js",
  "js/tecnica-motor.js", "js/tecnica-ejercicios.js", "js/tecnica-correcciones.js", "js/tecnica-comparar.js", "js/tecnica-lineas.js", "js/tecnica-pose.js", "js/tecnica.js",
  "img/iconos/logo.svg", "img/iconos/icono-32.png", "img/iconos/icono-192.png", "manifest.webmanifest",
];

self.addEventListener("install", (ev) => {
  ev.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll(BASICO.map((r) => new Request(r, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (ev) => {
  ev.waitUntil((async () => {
    // Solo las versiones viejas de esta caché; la del entrenador (nm-pose) es aparte.
    for (const k of await caches.keys()) if (/^nm-app-/.test(k) && k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

// La página se guarda sin su «?…», para encontrarla abra como se abra.
const claveDe = (req) => (req.mode === "navigate" ? new URL("./", self.registration.scope).href : req.url);

async function deLaRed(req, cache) {
  const r = await fetch(req, { cache: "no-cache" });
  if (r.ok && r.status === 200) await cache.put(claveDe(req), r.clone());
  return r;
}

async function responder(ev, primeroCopia) {
  const req = ev.request, cache = await caches.open(CACHE);
  const copia = await cache.match(claveDe(req));
  if (copia && primeroCopia) return copia;
  const red = deLaRed(req, cache);
  if (!copia) return red;
  ev.waitUntil(red.catch(() => {}));
  const tarde = new Promise((ok) => setTimeout(ok, ESPERA));
  return (await Promise.race([red.catch(() => null), tarde])) || copia;
}

self.addEventListener("fetch", (ev) => {
  const req = ev.request, url = new URL(req.url);
  if (req.method !== "GET" || url.origin !== location.origin || !url.href.startsWith(self.registration.scope)) return;
  if (/\.(wasm|task)$/.test(url.pathname)) return; // el entrenador guarda los suyos (21 MB)
  if (/\/\.claude\//.test(url.pathname)) return; // pruebas locales
  // Fotos, íconos y biblioteca del entrenador no cambian: primero la copia.
  ev.respondWith(responder(ev, /\/(img|vendor)\//.test(url.pathname)));
});
