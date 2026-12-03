/**
 * Réveil d'entraînement : planificateur + écran de réveil plein écran.
 *
 * - Vérifie régulièrement si un créneau est échu (ou un rappel repoussé arrivé à terme).
 * - Rattrape un rappel manqué jusqu'à 30 min après l'heure prévue (app rouverte).
 * - Sonne en boucle, vibre, et affiche une notification système avec « Repousser » / « Arrêter ».
 *
 * Limite : sans serveur, une page web ne peut pas se réveiller seule quand elle est fermée.
 * Pour une alerte garantie app fermée, les créneaux s'exportent vers l'agenda (voir calendar.js).
 */

import * as store from '../state/store.js';
import { startAlarm, stopAlarm, unlockAudio } from '../services/audio.js';
import { acquireWakeLock } from '../services/wakeLock.js';
import { findDueReminder, describeRule } from '../services/reminders.js';
import { escapeHtml, toast } from './dom.js';

const CHECK_INTERVAL_MS = 15 * 1000;
const CATCH_UP_MS = 30 * 60 * 1000;
const NOTIFICATION_TAG = 'training-reminder';
const ICON = './assets/icons/icon-192.png';

let overlay = null;
let ringing = false;

/**
 * Monte l'écran de réveil et lance le planificateur.
 * @param {HTMLElement} element
 */
export function initAlarm(element) {
  overlay = element;
  overlay.addEventListener('click', onClick);

  setInterval(checkReminders, CHECK_INTERVAL_MS);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) checkReminders();
  });
  window.addEventListener('focus', checkReminders);

  // Actions choisies depuis la notification système (relayées par le Service Worker).
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.addEventListener('message', (event) => {
      if (event.data?.type === 'reminder-action') handleAction(event.data.action);
    });
  }

  // App ouverte depuis une notification alors qu'elle était fermée (?reminder=snooze|start).
  const params = new URLSearchParams(window.location.search);
  const pending = params.get('reminder');
  if (pending) {
    window.history.replaceState(null, '', window.location.pathname + window.location.hash);
    handleAction(pending);
  }

  checkReminders();
}

/* ------------------------------------------------------------------ */
/* Planification                                                        */
/* ------------------------------------------------------------------ */

function checkReminders() {
  const { reminders, activeSession } = store.getState();
  if (!reminders.enabled || ringing) return;
  const now = Date.now();

  // Rappel repoussé arrivé à terme.
  if (reminders.snoozedUntil && now >= reminders.snoozedUntil) {
    store.updateReminders({ snoozedUntil: null, lastHandledAt: now });
    if (!activeSession) ring('Rappel repoussé');
    return;
  }

  const from = Math.max(reminders.lastHandledAt ?? 0, now - CATCH_UP_MS);
  const due = findDueReminder(reminders.rules, from, now);
  if (!due) return;
  store.updateReminders({ lastHandledAt: due.ts });
  // Déjà en pleine séance : inutile de sonner.
  if (!activeSession) ring(describeRule(due.rule), due.ts);
}

/** Déclenche le réveil maintenant (utilisé aussi par « Tester le réveil »). */
export function ring(subtitle = 'C’est l’heure !', scheduledAt = Date.now()) {
  const { reminders, settings } = store.getState();
  ringing = true;
  const late = Date.now() - scheduledAt > 60 * 1000;
  const time = new Date(scheduledAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });

  overlay.innerHTML = `
    <div class="alarm__panel" role="alertdialog" aria-modal="true" aria-labelledby="alarm-title">
      <div class="alarm__pulse" aria-hidden="true">⏰</div>
      <p class="alarm__time">${time}</p>
      <h2 class="alarm__title" id="alarm-title">C’est l’heure de t’entraîner 💪</h2>
      <p class="alarm__subtitle">${escapeHtml(subtitle)}${late ? ' · rappel en retard' : ''}</p>
      <div class="alarm__actions">
        <button class="btn btn--primary btn--xl btn--block" data-alarm="start">▶ Démarrer la séance</button>
        <button class="btn btn--ghost btn--block alarm__btn" data-alarm="snooze">😴 Repousser ${escapeHtml(reminders.snoozeMin)} min</button>
        <button class="btn btn--danger-ghost btn--block alarm__btn" data-alarm="stop">Arrêter</button>
      </div>
    </div>`;
  overlay.hidden = false;
  document.body.classList.add('has-alarm');

  startAlarm({ sound: reminders.alarmSound, vibration: settings.vibration });
  showSystemNotification(subtitle, reminders.snoozeMin);
}

/* ------------------------------------------------------------------ */
/* Actions                                                              */
/* ------------------------------------------------------------------ */

function onClick(event) {
  const btn = event.target.closest('[data-alarm]');
  if (!btn) return;
  unlockAudio();
  handleAction(btn.dataset.alarm);
}

/**
 * @param {'start'|'snooze'|'stop'|'open'} action
 */
function handleAction(action) {
  if (action === 'open') {
    // Notification touchée : on coupe le son, l'écran de réveil reste affiché pour choisir.
    stopAlarm();
    return;
  }
  dismiss();
  if (action === 'snooze') {
    const { snoozeMin } = store.getState().reminders;
    const until = Date.now() + snoozeMin * 60 * 1000;
    store.updateReminders({ snoozedUntil: until });
    toast(`Rappel repoussé à ${new Date(until).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`);
  } else if (action === 'start') {
    const { activeSession, settings } = store.getState();
    window.location.hash = '#seance';
    if (!activeSession) {
      store.startSession();
      if (settings.wakeLock) acquireWakeLock();
    }
  }
}

function dismiss() {
  ringing = false;
  stopAlarm();
  overlay.hidden = true;
  overlay.innerHTML = '';
  document.body.classList.remove('has-alarm');
  closeSystemNotifications();
}

/* ------------------------------------------------------------------ */
/* Notifications système                                                */
/* ------------------------------------------------------------------ */

/** Demande l'autorisation d'afficher des notifications. Renvoie l'état final. */
export async function requestNotificationPermission() {
  if (!('Notification' in window)) return 'unsupported';
  if (Notification.permission === 'default') {
    try {
      return await Notification.requestPermission();
    } catch {
      return Notification.permission;
    }
  }
  return Notification.permission;
}

/** État de l'autorisation de notification : 'granted' | 'denied' | 'default' | 'unsupported'. */
export const notificationPermission = () => ('Notification' in window ? Notification.permission : 'unsupported');

async function showSystemNotification(body, snoozeMin) {
  if (notificationPermission() !== 'granted' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification('C’est l’heure de t’entraîner 💪', {
      body,
      tag: NOTIFICATION_TAG,
      renotify: true,
      requireInteraction: true,
      icon: ICON,
      badge: ICON,
      vibrate: [400, 200, 400, 200, 400],
      actions: [
        { action: 'snooze', title: `Repousser ${snoozeMin} min` },
        { action: 'stop', title: 'Arrêter' },
      ],
    });
  } catch (err) {
    console.info('[alarm] Notification impossible :', err.message);
  }
}

async function closeSystemNotifications() {
  if (!('serviceWorker' in navigator)) return;
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    const list = (await reg?.getNotifications({ tag: NOTIFICATION_TAG })) || [];
    list.forEach((n) => n.close());
  } catch {
    /* pas de notification ouverte */
  }
}
