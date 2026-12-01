/**
 * Alertes de fin de repos : bip synthétisé (Web Audio API) + vibration.
 * Les navigateurs mobiles exigent un geste utilisateur avant de produire du son :
 * unlockAudio() doit être appelée lors d'un premier tap.
 */

let audioCtx = null;

/** Crée / réveille le contexte audio. À appeler dans un gestionnaire de clic. */
export function unlockAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  if (!audioCtx) audioCtx = new Ctx();
  if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
}

/**
 * Joue une série de bips courts.
 * @param {number} [count=3]
 */
export function beep(count = 3) {
  if (!audioCtx) unlockAudio();
  if (!audioCtx) return;
  const start = audioCtx.currentTime + 0.05;
  for (let i = 0; i < count; i += 1) {
    const t = start + i * 0.28;
    const isLast = i === count - 1;
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.type = 'sine';
    osc.frequency.value = isLast ? 1320 : 880;
    // Enveloppe douce pour éviter les « clics ».
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(0.5, t + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + (isLast ? 0.4 : 0.18));
    osc.connect(gain).connect(audioCtx.destination);
    osc.start(t);
    osc.stop(t + 0.45);
  }
}

/** Vibration courte (si supportée par l'appareil). */
export function vibrate(pattern = [200, 100, 200, 100, 300]) {
  if (typeof navigator.vibrate === 'function') navigator.vibrate(pattern);
}

/**
 * Alerte de fin de repos selon les réglages.
 * @param {{sound:boolean, vibration:boolean}} settings
 */
export function restEndAlert(settings) {
  if (settings.sound) beep();
  if (settings.vibration) vibrate();
}
