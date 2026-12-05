/* Service Worker: App offline verfügbar machen.
 *
 * - App-Dateien: aus dem Cache, im Hintergrund aktualisieren (stale-while-revalidate).
 *   Nach Änderungen an index.html/app.js/style.css VERSION erhöhen.
 * - woerter.txt, audio/index.json: zuerst vom Server (neue Wörter/Overrides wirken
 *   sofort), offline aus dem Cache.
 * - Audio: wird als audio/<wort>.mp3?v=<hash> geladen. Eine URL ändert ihren Inhalt nie,
 *   daher Cache zuerst; ältere Versionen desselben Worts werden beim Speichern entfernt.
 */
const VERSION = "v2";
const SHELL = `lernwoerter-shell-${VERSION}`;
const AUDIO = "lernwoerter-audio-v1";

const SHELL_FILES = [
  "./", "index.html", "style.css", "app.js", "manifest.webmanifest",
  "fonts/andika-400.woff2", "fonts/andika-700.woff2",
  "icons/icon.svg", "icons/icon-180.png", "icons/icon-192.png", "icons/icon-512.png",
];
const DATA_FILES = ["woerter.txt", "audio/index.json"];

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(SHELL)
      .then((c) => c.addAll([...SHELL_FILES, ...DATA_FILES].map((u) => new Request(u, { cache: "reload" }))))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== SHELL && k !== AUDIO).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;
  const path = url.pathname;

  // <audio>-Elemente (Prüfseite) senden Range-Anfragen, Safari braucht dafür 206 vom Server
  if (req.headers.has("range")) return;
  if (path.endsWith(".mp3")) e.respondWith(audio(req, url));
  else if (path.endsWith(".json") || path.endsWith(".txt")) e.respondWith(networkFirst(req));
  else e.respondWith(staleWhileRevalidate(req, url));
});

async function audio(req, url) {
  const cache = await caches.open(AUDIO);
  const cached = await cache.match(req);        // exakte URL inkl. ?v=
  if (cached) return cached;
  const res = await fetch(req);
  if (res.ok) {
    // andere Versionen desselben Worts löschen
    const old = (await cache.keys()).filter((k) => new URL(k.url).pathname === url.pathname);
    await Promise.all(old.map((k) => cache.delete(k)));
    await cache.put(req, res.clone());
  }
  return res;
}

async function networkFirst(req) {
  const cache = await caches.open(SHELL);
  try {
    const res = await fetch(req, { cache: "no-cache" });
    if (res.ok) await cache.put(req, res.clone());
    return res;
  } catch {
    return (await cache.match(req, { ignoreSearch: true })) || Response.error();
  }
}

async function staleWhileRevalidate(req, url) {
  const cache = await caches.open(SHELL);
  const key = url.pathname.endsWith("/") ? "index.html" : req;
  const cached = await cache.match(key, { ignoreSearch: true });
  const network = fetch(req)
    .then((res) => {
      if (res.ok) cache.put(key, res.clone());
      return res;
    })
    .catch(() => cached || Response.error());
  return cached || network;
}
