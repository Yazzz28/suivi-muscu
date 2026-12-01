/**
 * Barre flottante de récupération (au-dessus de la navigation).
 * Se branche sur l'instance partagée `restTimer` et déclenche l'alerte de fin.
 */

import { restTimer, formatDuration } from '../services/timer.js';
import { restEndAlert } from '../services/audio.js';
import { getState } from '../state/store.js';

const PRESETS = [60, 90, 120];
const HIDE_DELAY_MS = 3000;

let bar = null;
let hideTimeout = null;

/**
 * Monte la barre dans l'élément fourni.
 * @param {HTMLElement} element
 */
export function initTimerBar(element) {
  bar = element;
  bar.innerHTML = `
    <div class="timer-bar__progress" aria-hidden="true"><span data-role="fill"></span></div>
    <div class="timer-bar__top">
      <div class="timer-bar__info">
        <span class="timer-bar__label" data-role="label">Récupération</span>
        <span class="timer-bar__time" data-role="time" role="timer" aria-live="off">00:00</span>
      </div>
      <div class="timer-bar__controls">
        <button class="btn btn--timer" data-timer="-15" aria-label="Retirer 15 secondes">−15s</button>
        <button class="btn btn--timer" data-timer="15" aria-label="Ajouter 15 secondes">+15s</button>
        <button class="btn btn--timer btn--timer-skip" data-timer="skip">Passer</button>
      </div>
    </div>
    <div class="timer-bar__presets">
      ${PRESETS.map((s) => `<button class="chip-btn" data-preset="${s}">${Math.floor(s / 60)}'${String(s % 60).padStart(2, '0')}</button>`).join('')}
    </div>`;

  bar.addEventListener('click', onClick);
  restTimer.on('tick', onTick);
  restTimer.on('end', onEnd);
  restTimer.on('stop', hide);
}

function show() {
  clearTimeout(hideTimeout);
  bar.classList.remove('is-finished');
  bar.querySelector('[data-role="label"]').textContent = 'Récupération';
  bar.hidden = false;
  document.body.classList.add('has-timer');
  requestAnimationFrame(() => bar.classList.add('is-visible'));
}

function hide() {
  clearTimeout(hideTimeout);
  bar.classList.remove('is-visible', 'is-finished');
  document.body.classList.remove('has-timer');
  setTimeout(() => {
    if (!bar.classList.contains('is-visible')) bar.hidden = true;
  }, 250);
}

function onTick(remainingMs, totalMs) {
  if (bar.hidden || !bar.classList.contains('is-visible') || bar.classList.contains('is-finished')) show();
  // Arrondi supérieur : on affiche 00:01 jusqu'à la toute fin.
  bar.querySelector('[data-role="time"]').textContent = formatDuration(Math.ceil(remainingMs / 1000) * 1000);
  const pct = totalMs ? Math.min(100, (remainingMs / totalMs) * 100) : 0;
  bar.querySelector('[data-role="fill"]').style.width = `${pct}%`;
  bar.classList.toggle('is-ending', remainingMs <= 5000);
  bar.querySelectorAll('[data-preset]').forEach((b) => {
    b.classList.toggle('is-active', Number(b.dataset.preset) * 1000 === totalMs);
  });
}

function onEnd() {
  restEndAlert(getState().settings);
  bar.classList.remove('is-ending');
  bar.classList.add('is-finished');
  bar.querySelector('[data-role="label"]').textContent = 'Repos terminé';
  bar.querySelector('[data-role="time"]').textContent = 'C’est reparti !';
  hideTimeout = setTimeout(hide, HIDE_DELAY_MS);
}

function onClick(event) {
  const timerBtn = event.target.closest('[data-timer]');
  if (timerBtn) {
    const v = timerBtn.dataset.timer;
    if (v === 'skip') restTimer.skip();
    else restTimer.add(Number(v));
    return;
  }
  const preset = event.target.closest('[data-preset]');
  if (preset) restTimer.set(Number(preset.dataset.preset));
}
