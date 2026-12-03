/**
 * Reconstruit un état chargé ou importé à partir des seuls champs connus,
 * avec des types stricts (nombres finis bornés, chaînes, booléens).
 *
 * Toute donnée venue de l'extérieur (fichier JSON importé, localStorage) passe
 * par ici avant d'atteindre les vues : une valeur inattendue (ex. du HTML à la
 * place d'un nombre) est écartée.
 */

const MAX_TEXT = 500;
const MAX_LIST = 5000;
const ASSET_PATH = /^\.\/assets\/[\w\-./]+\.(?:svg|webp|png|jpe?g)$/i;
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const list = (v) => (Array.isArray(v) ? v.slice(0, MAX_LIST) : []);
const str = (v, fallback = '') => (typeof v === 'string' ? v.slice(0, MAX_TEXT) : fallback);
const bool = (v, fallback = false) => (typeof v === 'boolean' ? v : fallback);
const strings = (v) => list(v).filter((x) => typeof x === 'string').map((x) => x.slice(0, MAX_TEXT));

/** Nombre fini borné, sinon valeur par défaut. */
function num(v, min, max, fallback) {
  const n = typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' ? Number(v) : NaN;
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}
const int = (v, min, max, fallback) => Math.round(num(v, min, max, fallback));
const time = (v) => num(v, 0, 8.64e15, null);

/** Chemin d'image local de l'app ; null = « pas de visuel » ; undefined = visuel par défaut. */
function asset(v) {
  if (v === null) return null;
  return typeof v === 'string' && ASSET_PATH.test(v) && !v.includes('..') ? v : undefined;
}

function exercise(raw) {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id) return null;
  const repsMin = int(raw.repsMin, 1, 1000, 10);
  const out = {
    id: str(raw.id),
    name: str(raw.name, raw.id),
    sets: int(raw.sets, 1, 20, 3),
    repsMin,
    repsMax: Math.max(repsMin, int(raw.repsMax, 1, 1000, repsMin)),
    unilateral: bool(raw.unilateral),
    note: str(raw.note),
    defaultWeight: num(raw.defaultWeight, 0, 1000, 0),
    restSec: int(raw.restSec, 0, 3600, 90),
    optional: bool(raw.optional),
    muscles: strings(raw.muscles),
    placement: strings(raw.placement),
  };
  const diagram = asset(raw.diagram);
  if (diagram !== undefined) out.diagram = diagram;
  const image = asset(raw.image);
  if (image !== undefined) out.image = image;
  return out;
}

function sessionSet(raw, withDone) {
  if (!isObj(raw)) return null;
  const out = { weight: num(raw.weight, 0, 1000, 0), reps: int(raw.reps, 0, 1000, 0) };
  if (withDone) {
    out.done = bool(raw.done);
    out.doneAt = time(raw.doneAt);
  }
  return out;
}

function sessionExercise(raw, withDone) {
  if (!isObj(raw)) return null;
  return {
    exerciseId: str(raw.exerciseId),
    name: str(raw.name, str(raw.exerciseId)),
    unilateral: bool(raw.unilateral),
    skipped: bool(raw.skipped),
    sets: list(raw.sets).map((s) => sessionSet(s, withDone)).filter(Boolean),
  };
}

function historyEntry(raw) {
  if (!isObj(raw)) return null;
  const startedAt = time(raw.startedAt);
  if (startedAt === null) return null;
  const durationMs = num(raw.durationMs, 0, 8.64e7, 0);
  return {
    id: str(raw.id, String(startedAt)),
    startedAt,
    endedAt: time(raw.endedAt) ?? startedAt + durationMs,
    durationMs,
    volume: num(raw.volume, 0, 1e9, 0),
    warmupDone: bool(raw.warmupDone),
    exercises: list(raw.exercises).map((e) => sessionExercise(e, false)).filter(Boolean),
  };
}

function activeSession(raw) {
  if (!isObj(raw)) return null;
  const startedAt = time(raw.startedAt);
  if (startedAt === null) return null;
  return {
    id: str(raw.id, String(startedAt)),
    startedAt,
    pausedAt: time(raw.pausedAt),
    pausedTotalMs: num(raw.pausedTotalMs, 0, 8.64e7, 0),
    warmupDone: strings(raw.warmupDone),
    exercises: list(raw.exercises).map((e) => sessionExercise(e, true)).filter(Boolean),
  };
}

function warmupItem(raw) {
  if (!isObj(raw) || typeof raw.id !== 'string') return null;
  return { id: str(raw.id), label: str(raw.label) };
}

function settings(raw, defaults) {
  const base = isObj(raw) ? raw : {};
  return Object.fromEntries(Object.entries(defaults).map(([k, d]) => [k, bool(base[k], d)]));
}

function reminderRule(raw) {
  if (!isObj(raw) || typeof raw.id !== 'string') return null;
  const days = [...new Set(list(raw.days).filter((d) => Number.isInteger(d) && d >= 0 && d <= 6))];
  return { id: str(raw.id), days, time: TIME.test(raw.time) ? raw.time : '18:30', enabled: bool(raw.enabled, true) };
}

function reminders(raw, defaults) {
  const base = isObj(raw) ? raw : {};
  return {
    enabled: bool(base.enabled, defaults.enabled),
    snoozeMin: int(base.snoozeMin, 1, 120, defaults.snoozeMin),
    alarmSound: bool(base.alarmSound, defaults.alarmSound),
    rules: Array.isArray(base.rules)
      ? base.rules.slice(0, 50).map(reminderRule).filter(Boolean)
      : structuredClone(defaults.rules),
    snoozedUntil: time(base.snoozedUntil),
    lastHandledAt: time(base.lastHandledAt),
  };
}

/**
 * @param {unknown} raw état brut (localStorage, import JSON)
 * @param {{program: object, settings: object, reminders: object}} defaults
 * @returns {{program, settings, reminders, activeSession, history}}
 */
export function sanitizeState(raw, defaults) {
  const base = isObj(raw) ? raw : {};
  const prog = isObj(base.program) && Array.isArray(base.program.exercises) ? base.program : null;
  return {
    program: prog
      ? {
          warmup: Array.isArray(prog.warmup) ? list(prog.warmup).map(warmupItem).filter(Boolean) : defaults.program.warmup,
          exercises: list(prog.exercises).map(exercise).filter(Boolean),
        }
      : defaults.program,
    settings: settings(base.settings, defaults.settings),
    reminders: reminders(base.reminders, defaults.reminders),
    activeSession: activeSession(base.activeSession),
    history: list(base.history).map(historyEntry).filter(Boolean),
  };
}
