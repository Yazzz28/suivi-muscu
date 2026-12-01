/**
 * Screen Wake Lock API : garde l'écran allumé pendant une séance.
 * Le verrou est automatiquement libéré par le navigateur quand la page est masquée,
 * on le redemande donc au retour au premier plan tant qu'il est « souhaité ».
 */

let sentinel = null;
let wanted = false;

export const isWakeLockSupported = () => 'wakeLock' in navigator;

/** Demande le verrou d'écran. */
export async function acquireWakeLock() {
  wanted = true;
  if (!isWakeLockSupported() || sentinel || document.hidden) return;
  try {
    sentinel = await navigator.wakeLock.request('screen');
    sentinel.addEventListener('release', () => {
      sentinel = null;
    });
  } catch (err) {
    // Refus possible (batterie faible, permission…) : non bloquant.
    console.info('[wakeLock] Non obtenu :', err.message);
  }
}

/** Libère le verrou d'écran. */
export async function releaseWakeLock() {
  wanted = false;
  if (sentinel) {
    try {
      await sentinel.release();
    } catch {
      /* déjà libéré */
    }
    sentinel = null;
  }
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && wanted) acquireWakeLock();
});
