/**
 * État centralisé de l'application.
 *
 * - Un unique objet d'état sérialisable : { program, settings, activeSession, history }.
 * - Toute modification passe par update(), qui persiste puis notifie les abonnés.
 * - Les abonnés reçoivent (state, meta) : `meta` décrit la modification afin que
 *   chaque vue puisse décider de se re-rendre (ou non) et sur quelle portée.
 */

import { createDefaultProgram, DEFAULT_SETTINGS, DEFAULT_REMINDERS } from '../config/defaultProgram.js';
import { loadState, saveState } from '../services/storage.js';

/* ------------------------------------------------------------------ */
/* Initialisation                                                       */
/* ------------------------------------------------------------------ */

/** Fusionne un état chargé/importé avec les valeurs par défaut. */
function normalize(raw) {
  const base = raw && typeof raw === 'object' ? raw : {};
  const program = base.program && Array.isArray(base.program.exercises)
    ? { warmup: Array.isArray(base.program.warmup) ? base.program.warmup : createDefaultProgram().warmup,
        exercises: base.program.exercises }
    : createDefaultProgram();
  const savedReminders = base.reminders && typeof base.reminders === 'object' ? base.reminders : {};
  return {
    program,
    settings: { ...DEFAULT_SETTINGS, ...(base.settings || {}) },
    reminders: {
      ...structuredClone(DEFAULT_REMINDERS),
      ...savedReminders,
      rules: Array.isArray(savedReminders.rules) ? savedReminders.rules : structuredClone(DEFAULT_REMINDERS.rules),
    },
    activeSession: base.activeSession || null,
    history: Array.isArray(base.history) ? base.history : [],
  };
}

let state = normalize(loadState());
const listeners = new Set();

/* ------------------------------------------------------------------ */
/* API de base                                                          */
/* ------------------------------------------------------------------ */

/** Lecture de l'état courant (à ne pas muter directement). */
export const getState = () => state;

/**
 * S'abonne aux changements d'état.
 * @param {(state:object, meta:object)=>void} fn
 * @returns {()=>void} désabonnement
 */
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * Applique une modification à une copie de l'état, persiste et notifie.
 * @param {(draft:object)=>void} mutator
 * @param {object} [meta] description de la modification ({ type, origin, ... })
 */
function update(mutator, meta = {}) {
  const draft = structuredClone(state);
  mutator(draft);
  state = draft;
  saveState(state);
  listeners.forEach((fn) => fn(state, meta));
}

const uid = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

/* ------------------------------------------------------------------ */
/* Sélecteurs                                                           */
/* ------------------------------------------------------------------ */

/** Trouve un exercice du programme par son id. */
export const findExercise = (id) => state.program.exercises.find((ex) => ex.id === id) || null;

/**
 * Dernière performance enregistrée pour un exercice.
 * @param {string} exerciseId
 * @returns {{date:number, sets:{weight:number, reps:number}[]}|null}
 */
export function getLastPerformance(exerciseId) {
  for (let i = state.history.length - 1; i >= 0; i -= 1) {
    const session = state.history[i];
    const entry = session.exercises.find((e) => e.exerciseId === exerciseId);
    if (entry && !entry.skipped && entry.sets.length > 0) {
      return { date: session.startedAt, sets: entry.sets };
    }
  }
  return null;
}

/**
 * Volume soulevé (kg) d'une liste d'exercices de séance.
 * Unilatéral : les deux côtés sont comptés (×2). Seules les séries validées comptent.
 */
export function computeVolume(exercises) {
  return exercises.reduce((total, ex) => {
    if (ex.skipped) return total;
    const factor = ex.unilateral ? 2 : 1;
    return total + ex.sets
      .filter((s) => s.done !== false)
      .reduce((sum, s) => sum + (Number(s.weight) || 0) * (Number(s.reps) || 0) * factor, 0);
  }, 0);
}

/* ------------------------------------------------------------------ */
/* Actions : séance active                                              */
/* ------------------------------------------------------------------ */

/** Démarre une nouvelle séance pré-remplie (dernière perf sinon valeurs par défaut). */
export function startSession() {
  update((draft) => {
    draft.activeSession = {
      id: uid(),
      startedAt: Date.now(),
      pausedAt: null,
      pausedTotalMs: 0,
      warmupDone: [],
      exercises: draft.program.exercises.map((ex) => {
        const last = getLastPerformance(ex.id);
        return {
          exerciseId: ex.id,
          name: ex.name,
          unilateral: ex.unilateral,
          skipped: false,
          sets: Array.from({ length: ex.sets }, (_, i) => {
            const ref = last ? last.sets[Math.min(i, last.sets.length - 1)] : null;
            return {
              weight: ref ? ref.weight : ex.defaultWeight,
              reps: ref ? ref.reps : ex.repsMin,
              done: false,
            };
          }),
        };
      }),
    };
  }, { type: 'session-start' });
}

export function pauseSession() {
  update((draft) => {
    if (draft.activeSession && !draft.activeSession.pausedAt) draft.activeSession.pausedAt = Date.now();
  }, { type: 'session-pause' });
}

export function resumeSession() {
  update((draft) => {
    const s = draft.activeSession;
    if (s && s.pausedAt) {
      s.pausedTotalMs += Date.now() - s.pausedAt;
      s.pausedAt = null;
    }
  }, { type: 'session-pause' });
}

export function toggleWarmup(itemId) {
  update((draft) => {
    const done = draft.activeSession.warmupDone;
    const idx = done.indexOf(itemId);
    if (idx >= 0) done.splice(idx, 1);
    else done.push(itemId);
  }, { type: 'warmup' });
}

/**
 * Modifie le poids ou les reps d'une série.
 * @param {number} exIdx @param {number} setIdx
 * @param {'weight'|'reps'} field @param {number} value
 * @param {object} [meta] permet à l'appelant de signaler une saisie « silencieuse »
 */
export function updateSet(exIdx, setIdx, field, value, meta = {}) {
  update((draft) => {
    const set = draft.activeSession.exercises[exIdx].sets[setIdx];
    set[field] = Math.max(0, Number.isFinite(value) ? value : 0);
    // Propager un changement de poids aux séries suivantes non validées (gain de temps).
    if (field === 'weight') {
      draft.activeSession.exercises[exIdx].sets.forEach((s, i) => {
        if (i > setIdx && !s.done) s.weight = set.weight;
      });
    }
  }, { type: 'set-field', exIdx, setIdx, ...meta });
}

/** Coche / décoche une série. Renvoie true si la série vient d'être validée. */
export function toggleSetDone(exIdx, setIdx) {
  let nowDone = false;
  update((draft) => {
    const set = draft.activeSession.exercises[exIdx].sets[setIdx];
    set.done = !set.done;
    set.doneAt = set.done ? Date.now() : null;
    nowDone = set.done;
  }, { type: 'set-done', exIdx, setIdx });
  return nowDone;
}

/** Ajoute ou retire une série supplémentaire à un exercice de la séance. */
export function addSet(exIdx) {
  update((draft) => {
    const sets = draft.activeSession.exercises[exIdx].sets;
    const ref = sets[sets.length - 1] || { weight: 0, reps: 10 };
    sets.push({ weight: ref.weight, reps: ref.reps, done: false });
  }, { type: 'set-count', exIdx });
}

export function removeSet(exIdx) {
  update((draft) => {
    const sets = draft.activeSession.exercises[exIdx].sets;
    if (sets.length > 1 && !sets[sets.length - 1].done) sets.pop();
  }, { type: 'set-count', exIdx });
}

export function toggleSkip(exIdx) {
  update((draft) => {
    const ex = draft.activeSession.exercises[exIdx];
    ex.skipped = !ex.skipped;
  }, { type: 'skip', exIdx });
}

/**
 * Termine la séance et l'archive dans l'historique (séries validées uniquement).
 * @returns {object|null} l'entrée d'historique créée, ou null si rien n'a été validé.
 */
export function finishSession() {
  let entry = null;
  update((draft) => {
    const s = draft.activeSession;
    if (!s) return;
    const endedAt = Date.now();
    const pausedTotal = s.pausedTotalMs + (s.pausedAt ? endedAt - s.pausedAt : 0);
    const exercises = s.exercises.map((ex) => ({
      exerciseId: ex.exerciseId,
      name: ex.name,
      unilateral: ex.unilateral,
      skipped: ex.skipped,
      sets: ex.skipped ? [] : ex.sets.filter((set) => set.done).map(({ weight, reps }) => ({ weight, reps })),
    }));
    const hasWork = exercises.some((ex) => ex.sets.length > 0);
    if (hasWork) {
      entry = {
        id: s.id,
        startedAt: s.startedAt,
        endedAt,
        durationMs: Math.max(0, endedAt - s.startedAt - pausedTotal),
        volume: computeVolume(exercises),
        warmupDone: s.warmupDone.length > 0,
        exercises,
      };
      draft.history.push(entry);
    }
    draft.activeSession = null;
  }, { type: 'session-end' });
  return entry;
}

/** Abandonne la séance en cours sans l'enregistrer. */
export function cancelSession() {
  update((draft) => {
    draft.activeSession = null;
  }, { type: 'session-end' });
}

/* ------------------------------------------------------------------ */
/* Actions : historique                                                 */
/* ------------------------------------------------------------------ */

export function deleteHistoryEntry(id) {
  update((draft) => {
    draft.history = draft.history.filter((h) => h.id !== id);
  }, { type: 'history' });
}

/* ------------------------------------------------------------------ */
/* Actions : programme & réglages                                       */
/* ------------------------------------------------------------------ */

/**
 * Met à jour un champ d'un exercice du programme.
 * @param {string} id @param {object} patch @param {object} [meta]
 */
export function updateExercise(id, patch, meta = {}) {
  update((draft) => {
    const ex = draft.program.exercises.find((e) => e.id === id);
    if (ex) Object.assign(ex, patch);
  }, { type: 'program', ...meta });
}

/** Ajoute un exercice au programme. */
export function addExercise(data) {
  update((draft) => {
    const slug = data.name
      .toLowerCase()
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '') || 'exercice';
    draft.program.exercises.push({
      id: `${slug}-${uid()}`,
      name: data.name,
      sets: data.sets,
      repsMin: data.repsMin,
      repsMax: data.repsMax,
      unilateral: Boolean(data.unilateral),
      note: data.note || '',
      defaultWeight: data.defaultWeight,
      restSec: data.restSec,
      optional: Boolean(data.optional),
      muscles: data.muscles || [],
      placement: data.placement || [],
      diagram: null,
    });
  }, { type: 'program' });
}

export function removeExercise(id) {
  update((draft) => {
    draft.program.exercises = draft.program.exercises.filter((e) => e.id !== id);
  }, { type: 'program' });
}

/** Déplace un exercice d'un cran vers le haut (-1) ou le bas (+1). */
export function moveExercise(id, direction) {
  update((draft) => {
    const list = draft.program.exercises;
    const idx = list.findIndex((e) => e.id === id);
    const target = idx + direction;
    if (idx < 0 || target < 0 || target >= list.length) return;
    [list[idx], list[target]] = [list[target], list[idx]];
  }, { type: 'program' });
}

export function resetProgram() {
  update((draft) => {
    draft.program = createDefaultProgram();
  }, { type: 'program' });
}

export function updateSettings(patch) {
  update((draft) => {
    Object.assign(draft.settings, patch);
  }, { type: 'settings' });
}

/* ------------------------------------------------------------------ */
/* Actions : rappels d'entraînement                                     */
/* ------------------------------------------------------------------ */

/** Met à jour les options générales des rappels (enabled, snoozeMin, snoozedUntil…). */
export function updateReminders(patch) {
  update((draft) => {
    Object.assign(draft.reminders, patch);
  }, { type: 'reminders' });
}

/** Ajoute un créneau de rappel (par défaut : samedi 10:00). */
export function addReminderRule() {
  update((draft) => {
    draft.reminders.rules.push({ id: `rappel-${uid()}`, days: [6], time: '10:00', enabled: true });
  }, { type: 'reminders' });
}

export function updateReminderRule(id, patch) {
  update((draft) => {
    const rule = draft.reminders.rules.find((r) => r.id === id);
    if (rule) Object.assign(rule, patch);
  }, { type: 'reminders' });
}

export function removeReminderRule(id) {
  update((draft) => {
    draft.reminders.rules = draft.reminders.rules.filter((r) => r.id !== id);
  }, { type: 'reminders' });
}

/** Remplace tout l'état (import JSON). */
export function replaceState(data) {
  update((draft) => {
    Object.assign(draft, normalize(data));
  }, { type: 'import' });
}
