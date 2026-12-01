/**
 * Section « Rappels d'entraînement » de l'onglet Programme :
 * créneaux (jours + heure), durée de report, sonnerie, test du réveil
 * et export vers l'agenda du téléphone.
 */

import * as store from '../state/store.js';
import { DAY_ORDER, DAY_SHORT, DAY_NAMES, describeRule, findNextReminder, formatReminderDate } from '../services/reminders.js';
import { googleCalendarUrl, downloadICS } from '../services/calendar.js';
import { unlockAudio } from '../services/audio.js';
import { ring, requestNotificationPermission, notificationPermission } from './alarm.js';
import { escapeHtml, confirmDialog, toast } from './dom.js';

const SNOOZE_OPTIONS = [5, 10, 15, 20, 30];

/** Conteneur actuellement affiché (la vue Programme le recrée à chaque rendu). */
let current = null;
let subscribed = false;

const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent)
  || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const isStandalone = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;

/**
 * Affiche la section dans le conteneur fourni et branche ses évènements.
 * @param {HTMLElement} container
 */
export function mountRemindersSettings(container) {
  current = container;
  if (!subscribed) {
    // Rafraîchit la section quand un rappel est repoussé / déclenché ailleurs (écran de réveil).
    store.subscribe((state, meta) => {
      if (meta.type === 'reminders' && current?.isConnected) render(current);
    });
    subscribed = true;
  }
  container.addEventListener('click', (e) => onClick(e, container));
  container.addEventListener('change', (e) => onChange(e, container));
  render(container);
}

/* ------------------------------------------------------------------ */
/* Rendu                                                                */
/* ------------------------------------------------------------------ */

function render(container) {
  const { reminders } = store.getState();
  const next = reminders.enabled ? findNextReminder(reminders) : null;

  container.innerHTML = `
    <h2 class="section-title">Rappels d’entraînement</h2>
    <section class="card settings reminders">
      <label class="switch switch--row">
        <span class="switch__text"><strong>Activer les rappels</strong><span class="muted">Réveil avec « Repousser » et « Arrêter »</span></span>
        <input type="checkbox" data-rem="enabled" ${reminders.enabled ? 'checked' : ''}>
        <span class="switch__ui"></span>
      </label>

      ${renderPermissionHint(reminders.enabled)}

      <div class="rules">
        ${reminders.rules.map(renderRule).join('') || '<p class="muted">Aucun créneau. Ajoute-en un ci-dessous.</p>'}
      </div>
      <button class="btn btn--ghost btn--block" data-rem-action="add-rule">＋ Ajouter un créneau</button>

      <div class="form-grid reminders__options">
        <label class="field">Repousser de
          <select data-rem="snoozeMin">
            ${SNOOZE_OPTIONS.map((m) => `<option value="${m}" ${m === reminders.snoozeMin ? 'selected' : ''}>${m} min</option>`).join('')}
          </select>
        </label>
        <label class="switch reminders__sound"><input type="checkbox" data-rem="alarmSound" ${reminders.alarmSound ? 'checked' : ''}><span class="switch__ui"></span>Sonnerie</label>
      </div>

      ${reminders.enabled ? `<p class="reminders__next">${next
        ? `⏰ Prochain rappel : <strong>${formatReminderDate(next.ts)}</strong>${next.snoozed ? ' (repoussé)' : ''}`
        : 'Aucun rappel programmé'}</p>` : ''}

      <button class="btn btn--ghost btn--block" data-rem-action="test">🔔 Tester le réveil</button>

      <div class="reminders__calendar">
        <p><strong>Alerte garantie, même app fermée</strong></p>
        <p class="muted">Le réveil de l’app sonne quand elle est ouverte, ou dès que tu la rouvres (jusqu’à 30 min de retard). Pour être prévenu à coup sûr, ajoute aussi tes créneaux à l’agenda du téléphone.</p>
        <div class="calendar-choices">
          <button class="btn btn--ghost btn--block" data-rem-action="ics">📥 Samsung Agenda · iPhone (.ics)</button>
          <p class="muted calendar-choices__hint">Télécharge un fichier agenda (.ics). Sur Samsung : ouvre-le depuis la notification de téléchargement, choisis « Agenda Samsung » puis « Enregistrer ». Sur iPhone : « Tout ajouter ».</p>
          ${reminders.rules.filter((r) => r.enabled && r.days.length).map((r) => `
            <a class="btn btn--ghost btn--block" href="${escapeHtml(googleCalendarUrl(r))}" target="_blank" rel="noopener">📅 Google Agenda · ${escapeHtml(shortDays(r))}</a>`).join('')}
        </div>
      </div>
    </section>`;
}

function renderRule(rule) {
  const id = escapeHtml(rule.id);
  return `
    <div class="rule ${rule.enabled ? '' : 'is-off'}" data-rule="${id}">
      <div class="day-picker" role="group" aria-label="Jours">
        ${DAY_ORDER.map((d) => `
          <button class="day-picker__day" data-rem-action="day" data-day="${d}" aria-pressed="${rule.days.includes(d)}" aria-label="${DAY_NAMES[d]}">${DAY_SHORT[d]}</button>`).join('')}
      </div>
      <div class="rule__row">
        <input class="rule__time" type="time" value="${escapeHtml(rule.time)}" data-rule-field="time" aria-label="Heure du rappel">
        <label class="switch" aria-label="Créneau actif"><input type="checkbox" data-rule-field="enabled" ${rule.enabled ? 'checked' : ''}><span class="switch__ui"></span></label>
        <button class="btn btn--icon btn--danger-ghost" data-rem-action="remove-rule" aria-label="Supprimer ce créneau">✕</button>
      </div>
      <p class="rule__summary muted">${escapeHtml(describeRule(rule))}</p>
    </div>`;
}

function renderPermissionHint(enabled) {
  if (!enabled) return '';
  const perm = notificationPermission();
  if (isIOS() && !isStandalone()) {
    return '<p class="notice">Sur iPhone, installe d’abord l’app (Partager → « Sur l’écran d’accueil ») pour recevoir les notifications.</p>';
  }
  if (perm === 'denied') {
    return '<p class="notice">Notifications bloquées : autorise-les dans les réglages du navigateur pour ce site. Le réveil sonnera quand même dans l’app ouverte.</p>';
  }
  if (perm === 'default') {
    return '<button class="btn btn--primary btn--block" data-rem-action="permission">Autoriser les notifications</button>';
  }
  if (perm === 'unsupported') {
    return '<p class="notice">Ce navigateur ne gère pas les notifications : le réveil sonnera uniquement dans l’app ouverte.</p>';
  }
  return '';
}

/** « Mer, Dim » */
function shortDays(rule) {
  return DAY_ORDER.filter((d) => rule.days.includes(d))
    .map((d) => DAY_NAMES[d].slice(0, 3))
    .map((s) => s.charAt(0).toUpperCase() + s.slice(1))
    .join(', ');
}

/* ------------------------------------------------------------------ */
/* Évènements                                                           */
/* ------------------------------------------------------------------ */

async function onClick(event, container) {
  const btn = event.target.closest('[data-rem-action]');
  if (!btn) return;
  const ruleId = btn.closest('[data-rule]')?.dataset.rule;

  switch (btn.dataset.remAction) {
    case 'day': {
      const rule = store.getState().reminders.rules.find((r) => r.id === ruleId);
      const day = Number(btn.dataset.day);
      const days = rule.days.includes(day) ? rule.days.filter((d) => d !== day) : [...rule.days, day];
      store.updateReminderRule(ruleId, { days });
      break;
    }
    case 'add-rule':
      store.addReminderRule();
      break;
    case 'remove-rule': {
      const ok = await confirmDialog({ title: 'Supprimer ce créneau ?', confirmLabel: 'Supprimer', danger: true });
      if (ok !== true) return;
      store.removeReminderRule(ruleId);
      break;
    }
    case 'permission': {
      const result = await requestNotificationPermission();
      if (result === 'granted') toast('Notifications autorisées', 'success');
      break;
    }
    case 'test':
      unlockAudio();
      ring('Test du réveil');
      return;
    case 'ics': {
      const rules = store.getState().reminders.rules.filter((r) => r.enabled && r.days.length);
      if (!rules.length) {
        toast('Aucun créneau actif à exporter', 'error');
        return;
      }
      downloadICS(rules);
      toast('Fichier agenda téléchargé : ouvre-le pour l’ajouter', 'success');
      return;
    }
    default:
      return;
  }
  render(container);
}

async function onChange(event, container) {
  const el = event.target;

  if (el.dataset.rem === 'enabled') {
    unlockAudio();
    if (el.checked) {
      // On part de maintenant : pas de rattrapage d'un créneau antérieur à l'activation.
      store.updateReminders({ enabled: true, lastHandledAt: Date.now() });
      await requestNotificationPermission();
    } else {
      store.updateReminders({ enabled: false, snoozedUntil: null });
    }
  } else if (el.dataset.rem === 'snoozeMin') {
    store.updateReminders({ snoozeMin: Number(el.value) });
  } else if (el.dataset.rem === 'alarmSound') {
    store.updateReminders({ alarmSound: el.checked });
  } else if (el.dataset.ruleField) {
    const ruleId = el.closest('[data-rule]').dataset.rule;
    const patch = el.dataset.ruleField === 'enabled' ? { enabled: el.checked } : { time: el.value || '18:00' };
    store.updateReminderRule(ruleId, patch);
  } else {
    return;
  }
  render(container);
}
