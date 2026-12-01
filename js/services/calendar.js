/**
 * Export des créneaux de rappel vers un agenda (Google Agenda ou fichier .ics).
 * L'agenda du téléphone déclenche alors une alerte native, même quand l'app est fermée.
 */

import { nextOccurrence, describeRule, DAY_ORDER } from './reminders.js';

const ICS_DAYS = ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'];
const TITLE = 'Séance de musculation 💪';
const DETAILS = 'Rappel Suivi Muscu : c’est l’heure de t’entraîner !';

const pad = (n) => String(n).padStart(2, '0');

/** Date locale au format agenda « 20261203T183000 » (heure flottante, sans fuseau). */
function localStamp(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

/** Horodatage UTC « 20261201T103000Z ». */
function utcStamp(ts) {
  return new Date(ts).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
}

const rrule = (rule) => `RRULE:FREQ=WEEKLY;BYDAY=${DAY_ORDER.filter((d) => rule.days.includes(d)).map((d) => ICS_DAYS[d]).join(',')}`;

/** Échappement du texte selon la RFC 5545. */
const icsText = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');

/**
 * Lien « Ajouter à Google Agenda » pour une règle (évènement récurrent).
 * @param {object} rule @param {number} durationMin
 */
export function googleCalendarUrl(rule, durationMin = 60) {
  const start = nextOccurrence(rule);
  if (!start) return null;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: TITLE,
    details: DETAILS,
    dates: `${localStamp(start)}/${localStamp(start + durationMin * 60000)}`,
    ctz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Europe/Paris',
    recur: rrule(rule),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/**
 * Contenu d'un fichier .ics contenant un évènement récurrent par règle active.
 * @param {object[]} rules @param {number} durationMin
 */
export function buildICS(rules, durationMin = 60) {
  const now = utcStamp(Date.now());
  const events = rules
    .filter((r) => r.enabled && r.days.length)
    .map((rule) => {
      const start = nextOccurrence(rule);
      return [
        'BEGIN:VEVENT',
        `UID:${rule.id}@suivi-muscu`,
        `DTSTAMP:${now}`,
        `DTSTART:${localStamp(start)}`,
        `DTEND:${localStamp(start + durationMin * 60000)}`,
        rrule(rule),
        `SUMMARY:${icsText(TITLE)}`,
        `DESCRIPTION:${icsText(`${DETAILS} (${describeRule(rule)})`)}`,
        'BEGIN:VALARM',
        'ACTION:DISPLAY',
        `DESCRIPTION:${icsText(TITLE)}`,
        'TRIGGER:PT0M',
        'END:VALARM',
        'END:VEVENT',
      ].join('\r\n');
    });
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Suivi Muscu//Rappels//FR',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    ...events,
    'END:VCALENDAR',
  ].join('\r\n');
}

/** Télécharge le fichier .ics (sur iPhone, Safari propose « Ajouter au calendrier »). */
export function downloadICS(rules, durationMin = 60) {
  const blob = new Blob([buildICS(rules, durationMin)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'suivi-muscu-rappels.ics';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
