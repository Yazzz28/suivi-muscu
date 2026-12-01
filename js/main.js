/**
 * Point d'entrée de l'application.
 * - Monte les vues et la barre de récupération.
 * - Gère la navigation par onglets (hash : #seance, #historique, #programme).
 * - Débloque l'audio au premier geste et enregistre le Service Worker.
 */

import { initWorkoutView } from './ui/workoutView.js';
import { initHistoryView } from './ui/historyView.js';
import { initSettingsView } from './ui/settingsView.js';
import { initTimerBar } from './ui/timerBar.js';
import { initAlarm } from './ui/alarm.js';
import { unlockAudio } from './services/audio.js';

const ROUTES = {
  seance: 'view-workout',
  historique: 'view-history',
  programme: 'view-settings',
};
const DEFAULT_ROUTE = 'seance';

/** Affiche la vue correspondant au hash courant. */
function route() {
  const name = window.location.hash.slice(1);
  const current = ROUTES[name] ? name : DEFAULT_ROUTE;
  Object.entries(ROUTES).forEach(([key, viewId]) => {
    document.getElementById(viewId).hidden = key !== current;
  });
  document.querySelectorAll('.tabbar__link').forEach((link) => {
    const active = link.getAttribute('href') === `#${current}`;
    link.classList.toggle('is-active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  window.scrollTo({ top: 0 });
}

/** Enregistre le Service Worker (chemin relatif : compatible sous-dossier GitHub Pages). */
function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch((err) => {
      console.warn('[sw] Enregistrement impossible :', err);
    });
  });
}

function init() {
  initTimerBar(document.getElementById('timer-bar'));
  initWorkoutView(document.getElementById('view-workout'));
  initHistoryView(document.getElementById('view-history'));
  initSettingsView(document.getElementById('view-settings'));

  window.addEventListener('hashchange', route);
  route();

  // Après le routage : le réveil peut démarrer une séance et changer d'onglet.
  initAlarm(document.getElementById('alarm'));

  // Les navigateurs mobiles n'autorisent le son qu'après une interaction.
  document.addEventListener('pointerdown', unlockAudio, { once: true });

  registerServiceWorker();
}

init();
