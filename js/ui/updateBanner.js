/**
 * Bandeau « Nouvelle version disponible » (non bloquant) : Recharger / Plus tard.
 */

import { onUpdateAvailable, applyUpdate } from '../services/updater.js';
import { APP_VERSION } from '../config/version.js';
import { escapeHtml } from './dom.js';

let banner = null;

/**
 * Branche le bandeau sur la détection de mises à jour.
 * @param {HTMLElement} element
 */
export function initUpdateBanner(element) {
  banner = element;
  banner.addEventListener('click', (event) => {
    const btn = event.target.closest('[data-update]');
    if (!btn) return;
    if (btn.dataset.update === 'reload') {
      btn.disabled = true;
      btn.textContent = 'Mise à jour…';
      applyUpdate();
    } else {
      hide();
    }
  });
  onUpdateAvailable(show);
}

/** Affiche le bandeau (aussi utilisé par le bouton « Vérifier les mises à jour »). */
export function show({ version } = {}) {
  const label = version && version !== APP_VERSION
    ? `Version ${escapeHtml(version)} disponible <span class="muted">(actuelle ${APP_VERSION})</span>`
    : 'Nouvelle version disponible';
  banner.innerHTML = `
    <div class="update-banner__text">
      <strong>🚀 ${label}</strong>
      <span class="muted">Tes séances et réglages sont conservés.</span>
    </div>
    <div class="update-banner__actions">
      <button class="btn btn--small btn--ghost" data-update="later">Plus tard</button>
      <button class="btn btn--small btn--primary" data-update="reload">Recharger</button>
    </div>`;
  banner.hidden = false;
  requestAnimationFrame(() => banner.classList.add('is-visible'));
}

function hide() {
  banner.classList.remove('is-visible');
  setTimeout(() => { banner.hidden = true; }, 250);
}
