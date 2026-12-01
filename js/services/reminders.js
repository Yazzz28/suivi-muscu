/**
 * Logique pure des rappels d'entraînement (aucun accès au DOM ni au store).
 *
 * Une « règle » de rappel : { id, days: number[] (0 = dimanche … 6 = samedi), time: 'HH:MM', enabled }.
 */

/** Ordre d'affichage des jours (semaine à la française, du lundi au dimanche). */
export const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0];
export const DAY_SHORT = ['D', 'L', 'M', 'M', 'J', 'V', 'S'];
export const DAY_NAMES = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];

const DAY_MS = 24 * 60 * 60 * 1000;

/** Convertit 'HH:MM' en { h, m } (valeurs bornées). */
export function parseTime(time) {
  const [h, m] = String(time || '00:00').split(':').map((n) => parseInt(n, 10) || 0);
  return { h: Math.min(23, Math.max(0, h)), m: Math.min(59, Math.max(0, m)) };
}

/** Horodatage du jour de `ref` à l'heure de la règle (heure locale). */
function atTime(ref, time) {
  const { h, m } = parseTime(time);
  const d = new Date(ref);
  d.setHours(h, m, 0, 0);
  return d;
}

/**
 * Prochaine occurrence d'une règle strictement après `after`.
 * @returns {number|null} horodatage (ms) ou null si aucun jour choisi.
 */
export function nextOccurrence(rule, after = Date.now()) {
  if (!rule.days?.length) return null;
  for (let i = 0; i <= 7; i += 1) {
    const d = atTime(after + i * DAY_MS, rule.time);
    // setHours gère les changements d'heure ; on recale la date si besoin.
    if (rule.days.includes(d.getDay()) && d.getTime() > after) return d.getTime();
  }
  return null;
}

/**
 * Occurrence la plus récente d'une règle dans l'intervalle ]from, to].
 * @returns {number|null}
 */
export function lastOccurrenceBetween(rule, from, to) {
  if (!rule.days?.length) return null;
  for (let i = 0; i <= 8; i += 1) {
    const d = atTime(to - i * DAY_MS, rule.time);
    const ts = d.getTime();
    if (ts <= from) return null;
    if (ts <= to && rule.days.includes(d.getDay())) return ts;
  }
  return null;
}

/**
 * Rappel échu le plus récent parmi les règles actives, dans ]from, to].
 * @returns {{ts:number, rule:object}|null}
 */
export function findDueReminder(rules, from, to) {
  let best = null;
  rules.filter((r) => r.enabled).forEach((rule) => {
    const ts = lastOccurrenceBetween(rule, from, to);
    if (ts && (!best || ts > best.ts)) best = { ts, rule };
  });
  return best;
}

/**
 * Prochain rappel à venir (règles actives + éventuel rappel repoussé).
 * @param {{rules:object[], snoozedUntil:number|null}} reminders
 * @returns {{ts:number, snoozed:boolean}|null}
 */
export function findNextReminder(reminders, now = Date.now()) {
  let best = null;
  reminders.rules.filter((r) => r.enabled).forEach((rule) => {
    const ts = nextOccurrence(rule, now);
    if (ts && (!best || ts < best.ts)) best = { ts, snoozed: false };
  });
  if (reminders.snoozedUntil && reminders.snoozedUntil > now && (!best || reminders.snoozedUntil < best.ts)) {
    best = { ts: reminders.snoozedUntil, snoozed: true };
  }
  return best;
}

/** « mercredi et dimanche à 18:30 », « tous les jours à 07:00 »… */
export function describeRule(rule) {
  if (!rule.days?.length) return 'Aucun jour choisi';
  const days = DAY_ORDER.filter((d) => rule.days.includes(d)).map((d) => DAY_NAMES[d]);
  let label;
  if (days.length === 7) label = 'Tous les jours';
  else if (days.length === 1) label = `Le ${days[0]}`;
  else label = `${days.slice(0, -1).join(', ')} et ${days[days.length - 1]}`;
  return `${label.charAt(0).toUpperCase()}${label.slice(1)} à ${rule.time}`;
}

/** « mer. 3 déc. à 18:30 » */
export function formatReminderDate(ts) {
  const d = new Date(ts);
  const day = d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
  const time = d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
  return `${day} à ${time}`;
}
