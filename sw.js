/**
 * Service Worker — stratégie cache-first, 100 % hors-ligne.
 * Tous les chemins sont relatifs à l'emplacement de sw.js, ce qui fonctionne
 * aussi bien en local qu'en sous-dossier GitHub Pages (/<repo>/).
 *
 * Mises à jour : à chaque déploiement modifiant un fichier, incrémenter CACHE_VERSION
 * (même valeur que APP_VERSION dans js/config/version.js). Le navigateur installe alors
 * la nouvelle version en attente, et l'app propose « Recharger » à l'utilisateur.
 */

const CACHE_VERSION = '1.3.1';
const CACHE_NAME = `suivi-muscu-${CACHE_VERSION}`;

const PRECACHE = [
  './',
  './index.html',
  './manifest.json',
  // CSS
  './css/main.css',
  './css/variables.css',
  './css/base.css',
  './css/components.css',
  // JS
  './js/main.js',
  './js/config/defaultProgram.js',
  './js/config/version.js',
  './js/services/updater.js',
  './js/ui/updateBanner.js',
  './js/state/store.js',
  './js/state/sanitize.js',
  './js/services/storage.js',
  './js/services/timer.js',
  './js/services/audio.js',
  './js/services/wakeLock.js',
  './js/services/reminders.js',
  './js/services/calendar.js',
  './js/ui/alarm.js',
  './js/ui/remindersSettings.js',
  './js/ui/dom.js',
  './js/ui/workoutView.js',
  './js/ui/timerBar.js',
  './js/ui/historyView.js',
  './js/ui/settingsView.js',
  // Schémas
  './assets/diagrams/fentes-bulgares.svg',
  './assets/diagrams/developpe-militaire.svg',
  './assets/diagrams/tirage-bucheron.svg',
  './assets/diagrams/pompes-poignees.svg',
  './assets/diagrams/kettlebell-swing.svg',
  './assets/diagrams/releves-genoux.svg',
  // Illustrations
  './assets/illustrations/fentes-bulgares.webp',
  './assets/illustrations/developpe-militaire.webp',
  './assets/illustrations/tirage-bucheron.webp',
  './assets/illustrations/pompes-poignees.webp',
  './assets/illustrations/kettlebell-swing.webp',
  './assets/illustrations/releves-genoux.webp',
  // Icônes
  './assets/icons/icon-192.png',
  './assets/icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  // `cache: 'reload'` contourne le cache HTTP (GitHub Pages : 10 min) pour pré-charger les fichiers à jour.
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })))),
  );
  // Pas de skipWaiting ici : une nouvelle version attend l'accord de l'utilisateur (bouton « Recharger »).
});

self.addEventListener('message', (event) => {
  const type = event.data?.type;
  // L'utilisateur a choisi « Recharger » : la version en attente prend la main.
  if (type === 'SKIP_WAITING') self.skipWaiting();
  // La page demande le numéro de cette version (réponse sur le port fourni).
  if (type === 'GET_VERSION' && event.ports[0]) event.ports[0].postMessage({ version: CACHE_VERSION });
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(
        keys.filter((key) => key.startsWith('suivi-muscu-') && key !== CACHE_NAME).map((key) => caches.delete(key)),
      ))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    caches.match(request, { ignoreSearch: true }).then((cached) => {
      if (cached) return cached;
      return fetch(request)
        .then((response) => {
          // Mise en cache opportuniste des ressources valides non pré-cachées.
          if (response.ok && response.type === 'basic') {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => {
          // Hors-ligne : pour une navigation, on sert la coquille de l'app.
          if (request.mode === 'navigate') return caches.match('./index.html');
          return Response.error();
        });
    }),
  );
});

/**
 * Clic sur la notification de rappel d'entraînement.
 * - Boutons « Repousser » / « Arrêter » : relayés à l'app si elle est ouverte.
 * - Sinon, l'app est ouverte avec l'action en paramètre (?reminder=…).
 */
self.addEventListener('notificationclick', (event) => {
  const action = event.action || 'open';
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (windows.length > 0) {
      windows.forEach((client) => client.postMessage({ type: 'reminder-action', action }));
      if (action === 'open' && 'focus' in windows[0]) await windows[0].focus();
      return;
    }
    if (action === 'stop') return;
    await self.clients.openWindow(`./?reminder=${action}#seance`);
  })());
});
