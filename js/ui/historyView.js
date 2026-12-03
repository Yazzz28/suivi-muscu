/**
 * Onglet « Historique » : statistiques globales, records par exercice
 * et liste détaillée des séances terminées.
 */

import * as store from '../state/store.js';
import { formatDuration } from '../services/timer.js';
import { escapeHtml, formatWeight, formatVolume, confirmDialog, toast } from './dom.js';

let root = null;

/**
 * Monte la vue dans le conteneur fourni.
 * @param {HTMLElement} container
 */
export function initHistoryView(container) {
  root = container;
  root.addEventListener('click', onClick);
  store.subscribe((state, meta) => {
    if (['session-end', 'history', 'import'].includes(meta.type)) render();
  });
  render();
}

function render() {
  const { history } = store.getState();
  if (history.length === 0) {
    root.innerHTML = `
      <h1 class="page-title">Historique</h1>
      <div class="card empty">
        <p>Aucune séance terminée pour l’instant.</p>
        <p class="muted">Lance ta première séance depuis l’onglet Séance.</p>
      </div>`;
    return;
  }

  const sessions = [...history].reverse();
  root.innerHTML = `
    <h1 class="page-title">Historique</h1>
    ${renderStats(history)}
    ${renderRecords(history)}
    <h2 class="section-title">Séances (${history.length})</h2>
    <div class="history-list">${sessions.map(renderSession).join('')}</div>`;
}

function renderStats(history) {
  const totalVolume = history.reduce((s, h) => s + h.volume, 0);
  const avgDuration = history.reduce((s, h) => s + h.durationMs, 0) / history.length;
  const weekAgo = Date.now() - 7 * 24 * 3600 * 1000;
  const thisWeek = history.filter((h) => h.startedAt >= weekAgo).length;
  return `
    <section class="stats">
      <div class="stat"><span class="stat__value">${history.length}</span><span class="stat__label">séances</span></div>
      <div class="stat"><span class="stat__value">${thisWeek}</span><span class="stat__label">sur 7 jours</span></div>
      <div class="stat"><span class="stat__value">${formatDuration(avgDuration)}</span><span class="stat__label">durée moy.</span></div>
      <div class="stat"><span class="stat__value">${formatVolume(totalVolume)}</span><span class="stat__label">volume total</span></div>
    </section>`;
}

/** Meilleure série (charge max, puis reps max à cette charge) par exercice. */
function renderRecords(history) {
  const records = new Map();
  history.forEach((h) => h.exercises.forEach((ex) => {
    ex.sets.forEach((set) => {
      const best = records.get(ex.exerciseId);
      if (!best || set.weight > best.weight || (set.weight === best.weight && set.reps > best.reps)) {
        records.set(ex.exerciseId, { name: ex.name, weight: set.weight, reps: set.reps });
      }
    });
  }));
  if (records.size === 0) return '';
  return `
    <details class="card records">
      <summary class="card__summary"><span>🏆 Records par exercice</span></summary>
      <ul class="records__list">
        ${[...records.values()].map((r) => `
          <li><span>${escapeHtml(r.name)}</span><strong>${formatWeight(r.weight)} × ${escapeHtml(r.reps)}</strong></li>`).join('')}
      </ul>
    </details>`;
}

function renderSession(h) {
  const date = new Date(h.startedAt);
  const dateLabel = date.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const time = date.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  const doneCount = h.exercises.filter((e) => !e.skipped && e.sets.length).length;

  return `
    <details class="card history-item">
      <summary class="history-item__summary">
        <div>
          <strong class="history-item__date">${escapeHtml(dateLabel)}</strong>
          <span class="muted">${time} · ${doneCount} exercice${doneCount > 1 ? 's' : ''}</span>
        </div>
        <div class="history-item__figures">
          <span>${formatDuration(h.durationMs)}</span>
          <span class="muted">${formatVolume(h.volume)}</span>
        </div>
      </summary>
      <ul class="history-item__detail">
        ${h.exercises.map((ex) => `
          <li class="${ex.skipped || !ex.sets.length ? 'is-skipped' : ''}">
            <span class="history-item__ex">${escapeHtml(ex.name)}${ex.unilateral ? ' <span class="muted">(/côté)</span>' : ''}</span>
            <span class="history-item__sets">${ex.skipped
              ? 'sauté'
              : !ex.sets.length
                ? 'non réalisé'
                : ex.sets.map((s) => `${formatWeight(s.weight)}×${escapeHtml(s.reps)}`).join(' · ')}</span>
          </li>`).join('')}
      </ul>
      <div class="history-item__actions">
        ${h.warmupDone ? '<span class="badge badge--success">Échauffement fait</span>' : '<span></span>'}
        <button class="btn btn--small btn--danger-ghost" data-action="delete" data-id="${escapeHtml(h.id)}">Supprimer</button>
      </div>
    </details>`;
}

async function onClick(event) {
  const btn = event.target.closest('[data-action="delete"]');
  if (!btn) return;
  const ok = await confirmDialog({
    title: 'Supprimer cette séance ?',
    message: 'Cette action est définitive.',
    confirmLabel: 'Supprimer',
    danger: true,
  });
  if (ok === true) {
    store.deleteHistoryEntry(btn.dataset.id);
    toast('Séance supprimée');
  }
}
