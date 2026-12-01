/**
 * Logique de temps : chronomètre de séance et compte à rebours de récupération.
 * Tout est calculé à partir d'horodatages (Date.now()) afin de rester exact
 * même si l'onglet passe en arrière-plan ou si le téléphone se met en veille.
 */

/**
 * Temps écoulé d'une séance, pauses déduites.
 * @param {{startedAt:number, pausedAt:number|null, pausedTotalMs:number}} session
 * @param {number} [now]
 * @returns {number} millisecondes
 */
export function sessionElapsedMs(session, now = Date.now()) {
  if (!session) return 0;
  const end = session.pausedAt ?? now;
  return Math.max(0, end - session.startedAt - (session.pausedTotalMs || 0));
}

/**
 * Formate une durée en mm:ss ou h:mm:ss.
 * @param {number} ms
 */
export function formatDuration(ms) {
  const total = Math.max(0, Math.round(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

/**
 * Compte à rebours de récupération.
 * Émet des callbacks onTick(remainingMs, totalMs) et onEnd().
 */
export class RestTimer {
  #endAt = 0;
  #totalMs = 0;
  #intervalId = null;
  #listeners = { tick: new Set(), end: new Set(), stop: new Set() };

  constructor() {
    // Recalcule immédiatement au retour au premier plan.
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && this.isRunning) this.#tick();
    });
  }

  get isRunning() {
    return this.#intervalId !== null;
  }

  get remainingMs() {
    return Math.max(0, this.#endAt - Date.now());
  }

  get totalMs() {
    return this.#totalMs;
  }

  /** Abonnement à un évènement ('tick' | 'end' | 'stop'). Renvoie une fonction de désabonnement. */
  on(event, fn) {
    this.#listeners[event].add(fn);
    return () => this.#listeners[event].delete(fn);
  }

  /** Démarre (ou redémarre) un repos de `seconds` secondes. */
  start(seconds) {
    this.#totalMs = seconds * 1000;
    this.#endAt = Date.now() + this.#totalMs;
    this.#clearInterval();
    this.#intervalId = setInterval(() => this.#tick(), 250);
    this.#tick();
  }

  /** Ajoute (ou retire si négatif) des secondes au repos en cours. */
  add(seconds) {
    if (!this.isRunning) return;
    this.#endAt += seconds * 1000;
    this.#totalMs = Math.max(1000, this.#totalMs + seconds * 1000);
    this.#tick();
  }

  /** Redéfinit la durée totale du repos en cours, en conservant le temps déjà écoulé. */
  set(seconds) {
    if (!this.isRunning) {
      this.start(seconds);
      return;
    }
    const elapsed = this.#totalMs - this.remainingMs;
    this.#totalMs = seconds * 1000;
    this.#endAt = Date.now() + Math.max(0, this.#totalMs - elapsed);
    this.#tick();
  }

  /** Interrompt le repos sans déclencher l'alerte de fin. */
  skip() {
    this.#clearInterval();
    this.#emit('stop');
  }

  #tick() {
    const remaining = this.remainingMs;
    this.#emit('tick', remaining, this.#totalMs);
    if (remaining <= 0) {
      this.#clearInterval();
      this.#emit('end');
    }
  }

  #clearInterval() {
    if (this.#intervalId !== null) {
      clearInterval(this.#intervalId);
      this.#intervalId = null;
    }
  }

  #emit(event, ...args) {
    this.#listeners[event].forEach((fn) => fn(...args));
  }
}

/** Instance partagée du timer de récupération. */
export const restTimer = new RestTimer();
