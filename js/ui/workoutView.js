/**
 * Onglet « Séance » : aperçu du programme, puis séance active
 * (chrono global, échauffement, cartes d'exercice, validation série par série).
 *
 * Rendu par chaînes HTML + délégation d'événements sur le conteneur racine.
 * Les saisies clavier mettent à jour le store « silencieusement » pour ne pas
 * casser le focus ; les boutons provoquent un re-rendu ciblé de la carte.
 */

import * as store from '../state/store.js';
import { restTimer, sessionElapsedMs, formatDuration } from '../services/timer.js';
import { unlockAudio } from '../services/audio.js';
import { acquireWakeLock, releaseWakeLock } from '../services/wakeLock.js';
import { getDefaultMedia } from '../config/defaultProgram.js';
import { escapeHtml, formatWeight, formatReps, formatRest, formatVolume, confirmDialog, toast } from './dom.js';

const WEIGHT_STEP = 1;
const REPS_STEP = 1;

/** Ids des exercices dont l'accordéon « Placement » est ouvert (conservé entre rendus). */
const openPlacements = new Set();

/** Visuel choisi par exercice dans l'accordéon : 'image' (illustration) ou 'diagram' (schéma). */
const mediaViews = new Map();

let root = null;

/* ------------------------------------------------------------------ */
/* Initialisation                                                       */
/* ------------------------------------------------------------------ */

/**
 * Monte la vue dans le conteneur fourni.
 * @param {HTMLElement} container
 */
export function initWorkoutView(container) {
  root = container;
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('focusin', (e) => {
    if (e.target.matches('input[data-field]')) e.target.select();
  });
  // L'évènement « toggle » des <details> ne remonte pas : écoute en capture.
  root.addEventListener('toggle', onToggle, true);

  store.subscribe(onStoreChange);
  setInterval(updateClock, 1000);
  render();

  // Séance restaurée après rechargement : on redemande l'écran allumé.
  const { activeSession, settings } = store.getState();
  if (activeSession && settings.wakeLock) acquireWakeLock();
}

function onStoreChange(state, meta) {
  if (!root) return;
  switch (meta.type) {
    case 'set-field':
      if (meta.silent) {
        updateHeader();
        return;
      }
      renderCard(meta.exIdx);
      updateHeader();
      return;
    case 'set-done':
    case 'set-count':
    case 'skip':
      renderCard(meta.exIdx);
      updateHeader();
      return;
    case 'session-pause':
      updateHeader();
      return;
    case 'settings':
    case 'reminders':
      return;
    default:
      render();
  }
}

/* ------------------------------------------------------------------ */
/* Rendu                                                                */
/* ------------------------------------------------------------------ */

function render() {
  const { activeSession } = store.getState();
  root.innerHTML = activeSession ? renderSession(activeSession) : renderIdle();
}

/** Écran d'accueil sans séance en cours. */
function renderIdle() {
  const { program, history } = store.getState();
  const last = history[history.length - 1];
  const items = program.exercises.map((ex, i) => `
    <li class="preview__item">
      <span class="preview__num">${i + 1}</span>
      <div class="preview__body">
        <strong>${escapeHtml(ex.name)}</strong>
        <span class="muted">${escapeHtml(ex.sets)} × ${formatReps(ex)}${ex.note ? ` · ${escapeHtml(ex.note)}` : ''}${ex.optional ? ' · optionnel' : ''}</span>
      </div>
      <span class="preview__meta">${formatWeight(ex.defaultWeight)}<br><span class="muted">${formatRest(ex.restSec)}</span></span>
    </li>`).join('');

  return `
    <section class="hero">
      <p class="eyebrow">Séance intense &amp; complète</p>
      <h1 class="hero__title">Mon entraînement</h1>
      ${last ? `<p class="muted">Dernière séance : ${new Date(last.startedAt).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} · ${formatDuration(last.durationMs)} · ${formatVolume(last.volume)}</p>` : '<p class="muted">Aucune séance enregistrée pour l’instant.</p>'}
      <button class="btn btn--primary btn--xl" data-action="start">▶ Démarrer la séance</button>
    </section>
    <section class="card">
      <h2 class="card__title">Au programme</h2>
      <ol class="preview">${items || '<li class="muted">Aucun exercice. Ajoutez-en dans l’onglet Programme.</li>'}</ol>
      <p class="hint">Pense à t’échauffer · repos 1'30 à 2'</p>
    </section>`;
}

/** Séance en cours. */
function renderSession(session) {
  const { program } = store.getState();
  return `
    <header class="session-header" data-role="header">${renderHeaderInner(session)}</header>
    ${program.warmup.length ? renderWarmup(session, program.warmup) : ''}
    <div class="ex-list">
      ${session.exercises.map((entry, i) => `<div data-card="${i}">${renderCardInner(entry, i)}</div>`).join('')}
    </div>
    <button class="btn btn--primary btn--xl btn--block" data-action="finish">Terminer la séance</button>`;
}

function renderHeaderInner(session) {
  const paused = Boolean(session.pausedAt);
  const { done, total } = countSets(session);
  const pct = total ? Math.round((done / total) * 100) : 0;
  return `
    <div class="session-header__row">
      <div>
        <div class="session-clock ${paused ? 'is-paused' : ''}" data-role="clock">${formatDuration(sessionElapsedMs(session))}</div>
        <div class="session-header__sub muted">${paused ? 'En pause' : 'Séance en cours'} · ${done}/${total} séries</div>
      </div>
      <div class="session-header__actions">
        <button class="btn btn--icon" data-action="${paused ? 'resume' : 'pause'}" aria-label="${paused ? 'Reprendre' : 'Pause'}">${paused ? '▶' : '❚❚'}</button>
        <button class="btn btn--primary" data-action="finish">Terminer</button>
      </div>
    </div>
    <div class="progress" aria-hidden="true"><span style="width:${pct}%"></span></div>`;
}

function renderWarmup(session, warmup) {
  const allDone = warmup.every((w) => session.warmupDone.includes(w.id));
  return `
    <details class="card warmup" ${allDone ? '' : 'open'}>
      <summary class="card__summary">
        <span>🔥 Échauffement <span class="muted">(optionnel)</span></span>
        ${allDone ? '<span class="badge badge--success">Fait</span>' : ''}
      </summary>
      <ul class="checklist">
        ${warmup.map((w) => `
          <li>
            <label class="check">
              <input type="checkbox" data-action="warmup" data-id="${escapeHtml(w.id)}" ${session.warmupDone.includes(w.id) ? 'checked' : ''}>
              <span>${escapeHtml(w.label)}</span>
            </label>
          </li>`).join('')}
      </ul>
    </details>`;
}

/** Contenu d'une carte d'exercice de la séance. */
function renderCardInner(entry, exIdx) {
  const ex = store.findExercise(entry.exerciseId);
  const allDone = entry.sets.length > 0 && entry.sets.every((s) => s.done);
  const last = store.getLastPerformance(entry.exerciseId);
  const target = ex ? `${escapeHtml(ex.sets)} × ${formatReps(ex)}` : `${entry.sets.length} séries`;
  const sideLabel = entry.unilateral ? (ex?.note || 'par côté') : (ex?.note || '');
  const restSec = ex?.restSec ?? 90;

  const classes = ['ex-card', entry.skipped && 'is-skipped', allDone && 'is-complete'].filter(Boolean).join(' ');

  return `
    <article class="${classes}">
      <header class="ex-card__head">
        <span class="ex-card__num">${allDone ? '✓' : exIdx + 1}</span>
        <div class="ex-card__titles">
          <h3 class="ex-card__name">${escapeHtml(entry.name)}</h3>
          <p class="ex-card__target">${target}${sideLabel ? ` · ${escapeHtml(sideLabel)}` : ''} · repos ${formatRest(restSec)}</p>
        </div>
        ${ex?.optional ? '<span class="badge">Optionnel</span>' : ''}
      </header>

      <p class="ex-card__last">${last ? `Dernière fois : <strong>${formatPerf(last.sets)}</strong> <span class="muted">· ${new Date(last.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}</span>` : '<span class="muted">Première fois sur cet exercice</span>'}</p>

      ${entry.skipped ? '<p class="ex-card__skipped">Exercice sauté</p>' : renderSets(entry, exIdx)}

      <div class="ex-card__tools">
        ${entry.skipped ? '' : `
          <button class="btn btn--small btn--ghost" data-action="remove-set" data-ex="${exIdx}" aria-label="Retirer une série">− Série</button>
          <button class="btn btn--small btn--ghost" data-action="add-set" data-ex="${exIdx}" aria-label="Ajouter une série">+ Série</button>`}
        <button class="btn btn--small ${entry.skipped ? 'btn--primary' : 'btn--ghost'} ex-card__skip" data-action="skip" data-ex="${exIdx}">${entry.skipped ? 'Réactiver' : 'Sauter l’exercice'}</button>
      </div>

      ${renderPlacement(ex || entry)}
    </article>`;
}

function renderSets(entry, exIdx) {
  return `
    <div class="sets">
      <div class="sets__head" aria-hidden="true">
        <span>Poids (kg)</span><span>Reps${entry.unilateral ? ' / côté' : ''}</span><span>Série</span>
      </div>
      ${entry.sets.map((set, setIdx) => `
        <div class="set-row ${set.done ? 'is-done' : ''}">
          ${stepper('weight', set.weight, exIdx, setIdx, 'Poids')}
          ${stepper('reps', set.reps, exIdx, setIdx, 'Répétitions')}
          <button class="set-check" data-action="toggle-set" data-ex="${exIdx}" data-set="${setIdx}"
            aria-pressed="${set.done}" aria-label="Valider la série ${setIdx + 1}">${set.done ? '✓' : setIdx + 1}</button>
        </div>`).join('')}
    </div>`;
}

function stepper(field, value, exIdx, setIdx, label) {
  const data = `data-ex="${exIdx}" data-set="${setIdx}" data-field="${field}"`;
  return `
    <div class="stepper">
      <button class="stepper__btn" data-action="dec" ${data} aria-label="${label} moins">−</button>
      <input class="stepper__input" type="number" inputmode="decimal" min="0" step="${field === 'weight' ? '0.5' : '1'}"
        value="${escapeHtml(value)}" ${data} aria-label="${label} série ${setIdx + 1}">
      <button class="stepper__btn" data-action="inc" ${data} aria-label="${label} plus">+</button>
    </div>`;
}

/** Accordéon « Placement & Conseils » (illustration / schéma + muscles + consignes). */
function renderPlacement(ex) {
  const id = ex.id || ex.exerciseId;
  const muscles = ex.muscles || [];
  const placement = ex.placement || [];
  const defaults = getDefaultMedia(id);
  const image = ex.image ?? defaults.image;
  const diagram = ex.diagram ?? defaults.diagram;
  const view = image && diagram ? (mediaViews.get(id) || 'image') : image ? 'image' : 'diagram';
  const name = escapeHtml(ex.name);

  let media = '<p class="placement__nodiagram muted">Pas de visuel pour cet exercice.</p>';
  if (view === 'image' && image) {
    media = `<img class="placement__image" src="${escapeHtml(image)}" alt="Illustration : ${name}" loading="lazy" width="960" height="717">`;
  } else if (diagram) {
    media = `<img class="placement__diagram" src="${escapeHtml(diagram)}" alt="Schéma de placement : ${name}" loading="lazy" width="320" height="220">`;
  }
  const switcher = image && diagram ? `
        <div class="media-switch" role="group" aria-label="Type de visuel">
          <button class="media-switch__btn" data-action="media" data-id="${escapeHtml(id)}" data-view="image" aria-pressed="${view === 'image'}">Illustration</button>
          <button class="media-switch__btn" data-action="media" data-id="${escapeHtml(id)}" data-view="diagram" aria-pressed="${view === 'diagram'}">Schéma</button>
        </div>` : '';

  return `
    <details class="placement" data-placement="${escapeHtml(id)}" ${openPlacements.has(id) ? 'open' : ''}>
      <summary class="placement__summary">Placement &amp; Conseils</summary>
      <div class="placement__body">
        ${switcher}
        ${media}
        ${muscles.length ? `<div class="chips">${muscles.map((m) => `<span class="chip">${escapeHtml(m)}</span>`).join('')}</div>` : ''}
        ${placement.length ? `<ul class="tips">${placement.map((p) => `<li>${escapeHtml(p)}</li>`).join('')}</ul>` : ''}
      </div>
    </details>`;
}

/** Re-rendu d'une seule carte (évite de reconstruire toute la page). */
function renderCard(exIdx) {
  const { activeSession } = store.getState();
  const slot = root.querySelector(`[data-card="${exIdx}"]`);
  if (!activeSession || !slot) {
    render();
    return;
  }
  slot.innerHTML = renderCardInner(activeSession.exercises[exIdx], exIdx);
}

function updateHeader() {
  const { activeSession } = store.getState();
  const header = root.querySelector('[data-role="header"]');
  if (activeSession && header) header.innerHTML = renderHeaderInner(activeSession);
}

function updateClock() {
  const { activeSession } = store.getState();
  const clock = root?.querySelector('[data-role="clock"]');
  if (activeSession && clock && !activeSession.pausedAt) {
    clock.textContent = formatDuration(sessionElapsedMs(activeSession));
  }
}

/* ------------------------------------------------------------------ */
/* Helpers                                                              */
/* ------------------------------------------------------------------ */

function countSets(session) {
  let done = 0;
  let total = 0;
  session.exercises.forEach((ex) => {
    if (ex.skipped) return;
    total += ex.sets.length;
    done += ex.sets.filter((s) => s.done).length;
  });
  return { done, total };
}

/** « 10 kg × 10 · 10 · 9 » si poids identique, sinon « 10×10 · 12×8 ». */
function formatPerf(sets) {
  const sameWeight = sets.every((s) => s.weight === sets[0].weight);
  if (sameWeight) return `${formatWeight(sets[0].weight)} × ${sets.map((s) => escapeHtml(s.reps)).join(' · ')}`;
  return sets.map((s) => `${formatWeight(s.weight)}×${escapeHtml(s.reps)}`).join(' · ');
}

/* ------------------------------------------------------------------ */
/* Évènements                                                           */
/* ------------------------------------------------------------------ */

async function onClick(event) {
  const btn = event.target.closest('[data-action]');
  if (!btn || btn.tagName === 'INPUT') return;
  const exIdx = Number(btn.dataset.ex);
  const setIdx = Number(btn.dataset.set);
  const state = store.getState();

  switch (btn.dataset.action) {
    case 'start':
      unlockAudio();
      store.startSession();
      if (state.settings.wakeLock) acquireWakeLock();
      window.scrollTo({ top: 0 });
      break;
    case 'pause':
      store.pauseSession();
      break;
    case 'resume':
      store.resumeSession();
      break;
    case 'finish':
      await handleFinish();
      break;
    case 'inc':
    case 'dec': {
      const field = btn.dataset.field;
      const current = Number(state.activeSession.exercises[exIdx].sets[setIdx][field]) || 0;
      const step = field === 'weight' ? WEIGHT_STEP : REPS_STEP;
      const next = btn.dataset.action === 'inc' ? current + step : current - step;
      store.updateSet(exIdx, setIdx, field, Math.max(0, next));
      break;
    }
    case 'toggle-set': {
      unlockAudio();
      const validated = store.toggleSetDone(exIdx, setIdx);
      if (validated) {
        const entry = store.getState().activeSession.exercises[exIdx];
        const ex = store.findExercise(entry.exerciseId);
        restTimer.start(ex?.restSec ?? 90);
      }
      break;
    }
    case 'add-set':
      store.addSet(exIdx);
      break;
    case 'remove-set':
      store.removeSet(exIdx);
      break;
    case 'skip':
      store.toggleSkip(exIdx);
      break;
    case 'media': {
      mediaViews.set(btn.dataset.id, btn.dataset.view);
      const cardSlot = btn.closest('[data-card]');
      if (cardSlot) renderCard(Number(cardSlot.dataset.card));
      break;
    }
    default:
      break;
  }
}

function onChange(event) {
  const el = event.target;
  if (el.matches('input[data-field]')) {
    const exIdx = Number(el.dataset.ex);
    const field = el.dataset.field;
    const value = parseFloat(String(el.value).replace(',', '.'));
    // Saisie silencieuse : pas de re-rendu, pour ne pas fermer le clavier mobile.
    store.updateSet(exIdx, Number(el.dataset.set), field, value, { silent: true });
    // Reflète dans le DOM la valeur normalisée + la propagation du poids aux séries suivantes.
    const sets = store.getState().activeSession.exercises[exIdx].sets;
    root.querySelectorAll(`input[data-ex="${exIdx}"][data-field="${field}"]`).forEach((input) => {
      const v = sets[Number(input.dataset.set)][field];
      if (input !== document.activeElement || input === el) input.value = v;
    });
    return;
  }
  if (el.matches('input[data-action="warmup"]')) {
    store.toggleWarmup(el.dataset.id);
  }
}

function onToggle(event) {
  const details = event.target;
  if (!(details instanceof HTMLDetailsElement) || !details.dataset.placement) return;
  if (details.open) openPlacements.add(details.dataset.placement);
  else openPlacements.delete(details.dataset.placement);
}

async function handleFinish() {
  const session = store.getState().activeSession;
  if (!session) return;
  const { done, total } = countSets(session);
  const choice = await confirmDialog({
    title: 'Terminer la séance ?',
    message: done > 0
      ? `${done}/${total} séries validées. La séance sera enregistrée dans l’historique.`
      : 'Aucune série validée : rien ne sera enregistré.',
    confirmLabel: done > 0 ? 'Enregistrer' : 'Terminer',
    cancelLabel: 'Continuer',
    extraLabel: done > 0 ? 'Abandonner' : '',
  });
  if (choice === false) return;

  if (choice === 'extra') {
    const sure = await confirmDialog({
      title: 'Abandonner la séance ?',
      message: 'Les séries de cette séance seront perdues.',
      confirmLabel: 'Abandonner',
      danger: true,
    });
    if (!sure) return;
    store.cancelSession();
  } else {
    const entry = store.finishSession();
    if (entry) {
      toast(`Séance enregistrée 💪 ${formatDuration(entry.durationMs)} · ${formatVolume(entry.volume)}`, 'success');
      window.location.hash = '#historique';
    }
  }
  restTimer.skip();
  releaseWakeLock();
}
