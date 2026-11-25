const CACHE = "bricksign-shell-v3";
const OFFLINE_URL = "/offline";
const SHELL = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/manifest.webmanifest",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) => cache.addAll(SHELL).catch(() => undefined))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

/**
 * Un documento siempre se pide a la red: así el redirect de /app o /sadmin a
 * /entrar se resuelve en el propio fetch. Antes, cualquier fallo (incluido el
 * redirect opaco que devuelven algunos navegadores al pedir una navegación)
 * acababa en la página de sin conexión y el usuario no podía entrar. Se
 * reintenta una vez y solo entonces se enseña el aviso offline.
 */
async function navigationResponse(request) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      return await fetch(request, { redirect: "follow" });
    } catch {
      // Corte momentáneo o redirect no seguible: se reintenta sin caché.
    }
  }
  const cached = await caches.match(request);
  if (cached) return cached;
  return (await caches.match(OFFLINE_URL)) ?? Response.error();
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth/") || url.pathname === "/sw.js") {
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(navigationResponse(request));
    return;
  }

  if (url.pathname.startsWith("/_next/static") || url.pathname.startsWith("/icons/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put(request, copy));
            return response;
          }),
      ),
    );
  }
});
