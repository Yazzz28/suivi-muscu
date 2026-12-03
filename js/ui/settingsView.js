/**
 * Onglet « Programme » : édition des exercices, ajout d'un exercice,
 * préférences (son, vibration, écran allumé) et import / export JSON.
 */

import * as store from '../state/store.js';
import { exportJSON, importJSON } from '../services/storage.js';
import { beep, vibrate, unlockAudio } from '../services/audio.js';
import { isWakeLockSupported } from '../services/wakeLock.js';
import { escapeHtml, formatWeight, formatReps, formatRest, confirmDialog, toast } from './dom.js';
import { mountRemindersSettings } from './remindersSettings.js';
import { APP_VERSION, CHANGELOG } from '../config/version.js';
import { checkForUpdate, onUpdateAvailable } from '../services/updater.js';
import { show as showUpdateBanner } from './updateBanner.js';

const REST_OPTIONS = [30, 45, 60, 75, 90, 105, 120, 150, 180];

/** Ids des exercices dont le panneau d'édition est ouvert. */
const openEditors = new Set();

/** Dernière mise à jour détectée (version proposée), pour le bouton « Vérifier ». */
let latestUpdate = {};
onUpdateAvailable((info) => { latestUpdate = info; });

let root = null;

/**
 * Monte la vue dans le conteneur fourni.
 * @param {HTMLElement} container
 */
export function initSettingsView(container) {
  root = container;
  root.addEventListener('click', onClick);
  root.addEventListener('change', onChange);
  root.addEventListener('submit', onSubmit);
  root.addEventListener('toggle', onToggle, true);
  store.subscribe((state, meta) => {
    // Les saisies de champ issues de cette vue ne nécessitent qu'un rafraîchissement du résumé.
    if (meta.origin === 'settings-field') {
      refreshSummary(meta.exerciseId);
      return;
    }
    if (['program', 'settings', 'import', 'session-start', 'session-end'].includes(meta.type)) render();
  });
  render();
}

/* ------------------------------------------------------------------ */
/* Rendu                                                                */
/* ------------------------------------------------------------------ */

function render() {
  const { program, settings, activeSession } = store.getState();
  root.innerHTML = `
    <h1 class="page-title">Programme &amp; Réglages</h1>
    ${activeSession ? '<p class="notice">Séance en cours : les séries et charges modifiées ici s’appliqueront à la prochaine séance (les temps de repos sont pris en compte immédiatement).</p>' : ''}

    <h2 class="section-title">Exercices (${program.exercises.length})</h2>
    <div class="edit-list">${program.exercises.map((ex, i) => renderEditor(ex, i, program.exercises.length)).join('')}</div>

    ${renderAddForm()}

    <div class="reminders-slot" data-role="reminders"></div>

    <h2 class="section-title">Préférences</h2>
    <section class="card settings">
      ${toggleRow('sound', 'Bip de fin de repos', 'Signal sonore synthétisé', settings.sound)}
      ${toggleRow('vibration', 'Vibration', 'Sur les téléphones compatibles (Android)', settings.vibration)}
      ${toggleRow('wakeLock', 'Garder l’écran allumé', isWakeLockSupported() ? 'Pendant la séance' : 'Non supporté par ce navigateur', settings.wakeLock)}
      <button class="btn btn--ghost btn--block" data-action="test-alert">🔔 Tester l’alerte</button>
    </section>

    <h2 class="section-title">Données</h2>
    <section class="card settings">
      <p class="muted">Toutes les données restent sur ce téléphone (localStorage). Exporte régulièrement une sauvegarde.</p>
      <div class="btn-row">
        <button class="btn btn--primary" data-action="export">⬇ Exporter JSON</button>
        <button class="btn btn--ghost" data-action="import">⬆ Importer JSON</button>
      </div>
      <input type="file" accept="application/json,.json" data-role="import-file" hidden>
      <button class="btn btn--danger-ghost btn--block" data-action="reset-program">Réinitialiser le programme par défaut</button>
    </section>
    <h2 class="section-title">Application</h2>
    <section class="card settings app-version">
      <div class="app-version__row">
        <div>
          <strong>Version ${APP_VERSION}</strong>
          <span class="muted app-version__hint">Fonctionne hors-ligne · mise à jour proposée automatiquement</span>
        </div>
      </div>
      <button class="btn btn--ghost btn--block" data-action="check-update">🔄 Vérifier les mises à jour</button>
      <details class="changelog">
        <summary class="card__summary"><span>Nouveautés</span></summary>
        <ul class="changelog__list">
          ${CHANGELOG.map((entry) => `
            <li>
              <strong>${escapeHtml(entry.version)}</strong>
              <span class="muted">${new Date(entry.date).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
              <ul>${entry.notes.map((n) => `<li>${escapeHtml(n)}</li>`).join('')}</ul>
            </li>`).join('')}
        </ul>
      </details>
    </section>
    <p class="footer-note muted">Suivi Muscu ${APP_VERSION}</p>`;
  mountRemindersSettings(root.querySelector('[data-role="reminders"]'));
}

function exerciseSummary(ex) {
  return `${escapeHtml(ex.sets)} × ${formatReps(ex)}${ex.unilateral ? ' /côté' : ''} · ${formatWeight(ex.defaultWeight)} · ${formatRest(ex.restSec)}${ex.optional ? ' · optionnel' : ''}`;
}

function renderEditor(ex, index, count) {
  const id = escapeHtml(ex.id);
  return `
    <details class="card ex-edit" data-editor="${id}" ${openEditors.has(ex.id) ? 'open' : ''}>
      <summary class="ex-edit__summary">
        <span class="preview__num">${index + 1}</span>
        <span class="ex-edit__titles">
          <strong data-role="name">${escapeHtml(ex.name)}</strong>
          <span class="muted" data-role="summary">${exerciseSummary(ex)}</span>
        </span>
      </summary>
      <div class="form-grid" data-exercise="${id}">
        <label class="field field--full">Nom
          <input type="text" data-key="name" value="${escapeHtml(ex.name)}" maxlength="60" required>
        </label>
        <label class="field">Séries
          <input type="number" inputmode="numeric" min="1" max="10" data-key="sets" value="${escapeHtml(ex.sets)}">
        </label>
        <label class="field">Poids défaut (kg)
          <input type="number" inputmode="decimal" min="0" step="0.5" data-key="defaultWeight" value="${escapeHtml(ex.defaultWeight)}">
        </label>
        <label class="field">Reps min
          <input type="number" inputmode="numeric" min="1" max="100" data-key="repsMin" value="${escapeHtml(ex.repsMin)}">
        </label>
        <label class="field">Reps max
          <input type="number" inputmode="numeric" min="1" max="100" data-key="repsMax" value="${escapeHtml(ex.repsMax)}">
        </label>
        <label class="field">Repos
          <select data-key="restSec">${restOptions(ex.restSec)}</select>
        </label>
        <label class="field">Précision
          <input type="text" data-key="note" value="${escapeHtml(ex.note || '')}" maxlength="30" placeholder="ex : par jambe">
        </label>
        <label class="switch field--full"><input type="checkbox" data-key="unilateral" ${ex.unilateral ? 'checked' : ''}><span class="switch__ui"></span>Unilatéral (reps par côté)</label>
        <label class="switch field--full"><input type="checkbox" data-key="optional" ${ex.optional ? 'checked' : ''}><span class="switch__ui"></span>Optionnel</label>
        <label class="field field--full">Muscles (séparés par des virgules)
          <input type="text" data-key="muscles" value="${escapeHtml((ex.muscles || []).join(', '))}">
        </label>
        <label class="field field--full">Consignes de placement (une par ligne)
          <textarea rows="4" data-key="placement">${escapeHtml((ex.placement || []).join('\n'))}</textarea>
        </label>
        <div class="btn-row field--full">
          <button type="button" class="btn btn--small btn--ghost" data-action="move" data-dir="-1" data-id="${id}" ${index === 0 ? 'disabled' : ''}>↑ Monter</button>
          <button type="button" class="btn btn--small btn--ghost" data-action="move" data-dir="1" data-id="${id}" ${index === count - 1 ? 'disabled' : ''}>↓ Descendre</button>
          <button type="button" class="btn btn--small btn--danger-ghost" data-action="remove" data-id="${id}">Supprimer</button>
        </div>
      </div>
    </details>`;
}

function renderAddForm() {
  return `
    <details class="card add-ex">
      <summary class="card__summary"><span>➕ Ajouter un exercice</span></summary>
      <form class="form-grid" data-role="add-form">
        <label class="field field--full">Nom
          <input type="text" name="name" maxlength="60" placeholder="ex : Tractions" required>
        </label>
        <label class="field">Séries
          <input type="number" inputmode="numeric" name="sets" min="1" max="10" value="3" required>
        </label>
        <label class="field">Poids défaut (kg)
          <input type="number" inputmode="decimal" name="defaultWeight" min="0" step="0.5" value="0" required>
        </label>
        <label class="field">Reps min
          <input type="number" inputmode="numeric" name="repsMin" min="1" max="100" value="8" required>
        </label>
        <label class="field">Reps max
          <input type="number" inputmode="numeric" name="repsMax" min="1" max="100" value="10" required>
        </label>
        <label class="field">Repos
          <select name="restSec">${restOptions(90)}</select>
        </label>
        <label class="field">Précision
          <input type="text" name="note" maxlength="30" placeholder="ex : prise large">
        </label>
        <label class="switch field--full"><input type="checkbox" name="unilateral"><span class="switch__ui"></span>Unilatéral (reps par côté)</label>
        <label class="switch field--full"><input type="checkbox" name="optional"><span class="switch__ui"></span>Optionnel</label>
        <label class="field field--full">Muscles (séparés par des virgules)
          <input type="text" name="muscles" placeholder="ex : Grand dorsal, Biceps">
        </label>
        <label class="field field--full">Consignes de placement (une par ligne)
          <textarea rows="3" name="placement" placeholder="ex : Omoplates serrées avant de tirer"></textarea>
        </label>
        <button type="submit" class="btn btn--primary btn--block field--full">Ajouter au programme</button>
      </form>
    </details>`;
}

function restOptions(selected) {
  const options = REST_OPTIONS.includes(selected) ? REST_OPTIONS : [...REST_OPTIONS, selected].sort((a, b) => a - b);
  return options.map((s) => `<option value="${escapeHtml(s)}" ${s === selected ? 'selected' : ''}>${formatRest(s)}</option>`).join('');
}

function toggleRow(key, label, hint, checked) {
  return `
    <label class="switch switch--row">
      <span class="switch__text"><strong>${label}</strong><span class="muted">${hint}</span></span>
      <input type="checkbox" data-setting="${key}" ${checked ? 'checked' : ''}>
      <span class="switch__ui"></span>
    </label>`;
}

/** Met à jour le titre / résumé d'un éditeur sans reconstruire le formulaire. */
function refreshSummary(exerciseId) {
  const ex = store.findExercise(exerciseId);
  const editor = root.querySelector(`[data-editor="${CSS.escape(exerciseId)}"]`);
  if (!ex || !editor) return;
  editor.querySelector('[data-role="name"]').textContent = ex.name;
  editor.querySelector('[data-role="summary"]').textContent = exerciseSummary(ex);
}

/* ------------------------------------------------------------------ */
/* Lecture / validation des champs                                      */
/* ------------------------------------------------------------------ */

const toInt = (v, min, max, fallback) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};
const toWeight = (v) => {
  const n = parseFloat(String(v).replace(',', '.'));
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 2) / 2 : 0;
};
const toList = (v, sep) => String(v).split(sep).map((s) => s.trim()).filter(Boolean);

/** Convertit la valeur d'un champ d'édition en patch d'exercice. */
function fieldToPatch(key, input, ex) {
  switch (key) {
    case 'name': return input.value.trim() ? { name: input.value.trim() } : null;
    case 'note': return { note: input.value.trim() };
    case 'sets': return { sets: toInt(input.value, 1, 10, ex.sets) };
    case 'defaultWeight': return { defaultWeight: toWeight(input.value) };
    case 'repsMin': {
      const repsMin = toInt(input.value, 1, 100, ex.repsMin);
      return { repsMin, repsMax: Math.max(repsMin, ex.repsMax) };
    }
    case 'repsMax': {
      const repsMax = toInt(input.value, 1, 100, ex.repsMax);
      return { repsMax, repsMin: Math.min(repsMax, ex.repsMin) };
    }
    case 'restSec': return { restSec: toInt(input.value, 10, 600, ex.restSec) };
    case 'unilateral':
    case 'optional': return { [key]: input.checked };
    case 'muscles': return { muscles: toList(input.value, ',') };
    case 'placement': return { placement: toList(input.value, '\n') };
    default: return null;
  }
}

/* ------------------------------------------------------------------ */
/* Évènements                                                           */
/* ------------------------------------------------------------------ */

function onChange(event) {
  const el = event.target;

  if (el.dataset.setting) {
    store.updateSettings({ [el.dataset.setting]: el.checked });
    return;
  }

  if (el.matches('[data-role="import-file"]')) {
    handleImport(el);
    return;
  }

  const container = el.closest('[data-exercise]');
  if (container && el.dataset.key) {
    const id = container.dataset.exercise;
    const ex = store.findExercise(id);
    if (!ex) return;
    const patch = fieldToPatch(el.dataset.key, el, ex);
    if (!patch) return;
    store.updateExercise(id, patch, { origin: 'settings-field', exerciseId: id });
    // Reflète les valeurs normalisées (bornes, reps min/max cohérentes).
    Object.entries(patch).forEach(([k, v]) => {
      const field = container.querySelector(`[data-key="${k}"]`);
      if (field && field.type !== 'checkbox' && !Array.isArray(v)) field.value = v;
    });
  }
}

function onSubmit(event) {
  const form = event.target;
  if (!form.matches('[data-role="add-form"]')) return;
  event.preventDefault();
  const fd = new FormData(form);
  const name = String(fd.get('name') || '').trim();
  if (!name) return;
  const repsMin = toInt(fd.get('repsMin'), 1, 100, 8);
  const repsMax = Math.max(repsMin, toInt(fd.get('repsMax'), 1, 100, repsMin));
  store.addExercise({
    name,
    sets: toInt(fd.get('sets'), 1, 10, 3),
    repsMin,
    repsMax,
    defaultWeight: toWeight(fd.get('defaultWeight')),
    restSec: toInt(fd.get('restSec'), 10, 600, 90),
    note: String(fd.get('note') || '').trim(),
    unilateral: fd.get('unilateral') === 'on',
    optional: fd.get('optional') === 'on',
    muscles: toList(fd.get('muscles') || '', ','),
    placement: toList(fd.get('placement') || '', '\n'),
  });
  toast(`« ${name} » ajouté au programme`, 'success');
}

async function onClick(event) {
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  const { id } = btn.dataset;

  switch (btn.dataset.action) {
    case 'move':
      store.moveExercise(id, Number(btn.dataset.dir));
      break;
    case 'remove': {
      const ex = store.findExercise(id);
      const ok = await confirmDialog({
        title: `Supprimer « ${ex?.name} » ?`,
        message: 'L’exercice sera retiré du programme. L’historique est conservé.',
        confirmLabel: 'Supprimer',
        danger: true,
      });
      if (ok === true) {
        openEditors.delete(id);
        store.removeExercise(id);
      }
      break;
    }
    case 'test-alert': {
      unlockAudio();
      const { settings } = store.getState();
      if (settings.sound) beep();
      if (settings.vibration) vibrate();
      if (!settings.sound && !settings.vibration) toast('Son et vibration désactivés');
      break;
    }
    case 'export':
      exportJSON(store.getState());
      toast('Sauvegarde exportée', 'success');
      break;
    case 'import':
      root.querySelector('[data-role="import-file"]').click();
      break;
    case 'check-update': {
      btn.disabled = true;
      btn.textContent = 'Vérification…';
      const result = await checkForUpdate();
      btn.disabled = false;
      btn.textContent = '🔄 Vérifier les mises à jour';
      if (result === 'available') showUpdateBanner(latestUpdate);
      else if (result === 'up-to-date') toast(`Tu as la dernière version (${APP_VERSION})`, 'success');
      else if (result === 'offline') toast('Pas de connexion : vérification impossible', 'error');
      else toast('Mises à jour indisponibles dans ce navigateur', 'error');
      break;
    }
    case 'reset-program': {
      const ok = await confirmDialog({
        title: 'Réinitialiser le programme ?',
        message: 'Les exercices reviennent aux valeurs par défaut. L’historique est conservé.',
        confirmLabel: 'Réinitialiser',
        danger: true,
      });
      if (ok === true) {
        openEditors.clear();
        store.resetProgram();
        toast('Programme réinitialisé');
      }
      break;
    }
    default:
      break;
  }
}

async function handleImport(input) {
  const file = input.files?.[0];
  input.value = '';
  if (!file) return;
  try {
    const data = await importJSON(file);
    const ok = await confirmDialog({
      title: 'Importer cette sauvegarde ?',
      message: `Programme, réglages et historique (${(data.history || []).length} séance(s)) remplaceront les données actuelles.`,
      confirmLabel: 'Importer',
      danger: true,
    });
    if (ok !== true) return;
    store.replaceState(data);
    toast('Sauvegarde importée', 'success');
  } catch (err) {
    toast(err.message, 'error');
  }
}

function onToggle(event) {
  const details = event.target;
  if (!(details instanceof HTMLDetailsElement) || !details.dataset.editor) return;
  if (details.open) openEditors.add(details.dataset.editor);
  else openEditors.delete(details.dataset.editor);
}
