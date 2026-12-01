/**
 * Enregistrement du Service Worker et détection des nouvelles versions.
 *
 * Cycle de mise à jour :
 *   1. Au lancement, au retour au premier plan et toutes les 30 min, le navigateur
 *      vérifie si sw.js a changé sur le serveur.
 *   2. Si oui, la nouvelle version s'installe en ARRIÈRE-PLAN puis attend (« waiting »).
 *   3. L'app appelle onUpdateAvailable() : l'utilisateur choisit « Recharger ».
 *   4. applyUpdate() active la nouvelle version, puis la page se recharge.
 *
 * Les données (séances, programme, rappels) sont dans localStorage : un rechargement ne les efface pas.
 */

const CHECK_INTERVAL_MS = 30 * 60 * 1000;

let registration = null;
let reloadRequested = false;
const listeners = new Set();

const supported = () => 'serviceWorker' in navigator && /^https?:$/.test(window.location.protocol);

/**
 * Enregistre le Service Worker et surveille les mises à jour.
 * @returns {Promise<ServiceWorkerRegistration|null>}
 */
export async function initUpdater() {
  if (!supported()) return null;

  // Recharge uniquement si l'utilisateur l'a demandé (pas lors de la toute première installation).
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloadRequested) window.location.reload();
  });

  try {
    registration = await navigator.serviceWorker.register('./sw.js');
  } catch (err) {
    console.warn('[sw] Enregistrement impossible :', err);
    return null;
  }

  // Une version attendait déjà (téléchargée lors d'une visite précédente).
  if (registration.waiting && navigator.serviceWorker.controller) notify(registration.waiting);

  registration.addEventListener('updatefound', () => {
    const worker = registration.installing;
    if (!worker) return;
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed' && navigator.serviceWorker.controller) notify(worker);
    });
  });

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') checkForUpdate();
  });
  setInterval(checkForUpdate, CHECK_INTERVAL_MS);

  return registration;
}

/**
 * Abonnement : appelé avec la version disponible quand une mise à jour est prête.
 * @param {(info:{version:string|null}) => void} fn
 */
export function onUpdateAvailable(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Vérifie manuellement la présence d'une nouvelle version.
 * @returns {Promise<'available'|'up-to-date'|'unsupported'|'offline'>}
 */
export async function checkForUpdate() {
  if (!registration) return 'unsupported';
  try {
    await registration.update();
  } catch {
    return 'offline';
  }
  // Laisse le temps à l'installation éventuelle de démarrer.
  if (registration.installing) await waitInstalled(registration.installing);
  return registration.waiting ? 'available' : 'up-to-date';
}

/** Active la version en attente puis recharge la page. */
export function applyUpdate() {
  const worker = registration?.waiting;
  if (!worker) {
    window.location.reload();
    return;
  }
  reloadRequested = true;
  worker.postMessage({ type: 'SKIP_WAITING' });
}

/** Demande au Service Worker indiqué son numéro de version. */
export function getWorkerVersion(worker) {
  return new Promise((resolve) => {
    if (!worker) {
      resolve(null);
      return;
    }
    const channel = new MessageChannel();
    const timer = setTimeout(() => resolve(null), 1500);
    channel.port1.onmessage = (event) => {
      clearTimeout(timer);
      resolve(event.data?.version ?? null);
    };
    worker.postMessage({ type: 'GET_VERSION' }, [channel.port2]);
  });
}

/* ------------------------------------------------------------------ */

async function notify(worker) {
  const version = await getWorkerVersion(worker);
  listeners.forEach((fn) => fn({ version }));
}

function waitInstalled(worker) {
  return new Promise((resolve) => {
    const done = () => ['installed', 'activated', 'redundant'].includes(worker.state);
    if (done()) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, 15000);
    worker.addEventListener('statechange', () => {
      if (done()) {
        clearTimeout(timer);
        resolve();
      }
    });
  });
}
