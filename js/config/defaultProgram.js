/**
 * Programme pré-chargé par défaut.
 * Toutes les valeurs sont modifiables ensuite dans l'onglet « Programme ».
 * Les poids sont exprimés en kg (par haltère pour les mouvements aux haltères).
 */

/** Checklist d'échauffement optionnelle affichée avant la séance. */
export const DEFAULT_WARMUP = Object.freeze([
  { id: 'balance-board', label: '2 à 3 min de Balance Board (chevilles / stabilité)' },
  { id: 'mobilite', label: 'Mobilité articulaire (épaules, hanches, poignets, chevilles)' },
]);

/** Liste ordonnée des exercices de la séance. */
export const DEFAULT_EXERCISES = Object.freeze([
  {
    id: 'fentes-bulgares',
    name: 'Fentes bulgares',
    sets: 3,
    repsMin: 10,
    repsMax: 10,
    unilateral: true,
    note: 'par jambe',
    defaultWeight: 10,
    restSec: 90,
    optional: false,
    muscles: ['Quadriceps', 'Fessiers'],
    placement: [
      'Pied arrière sur un support hauteur genou (chaise calée contre un mur ou canapé).',
      '85–90 % du poids sur la jambe avant.',
      'Buste légèrement incliné vers l’avant.',
      'Genou avant aligné avec le pied.',
    ],
    diagram: './assets/diagrams/fentes-bulgares.svg',
    image: './assets/illustrations/fentes-bulgares.webp',
  },
  {
    id: 'developpe-militaire',
    name: 'Développé militaire',
    sets: 4,
    repsMin: 10,
    repsMax: 10,
    unilateral: false,
    note: 'debout, haltères',
    defaultWeight: 10,
    restSec: 90,
    optional: false,
    muscles: ['Épaules', 'Triceps'],
    placement: [
      'Debout, abdos et fessiers contractés pour ne pas cambrer le bas du dos.',
      'Coudes légèrement en avant du buste.',
      'Poussée verticale complète, bras tendus au-dessus de la tête.',
    ],
    diagram: './assets/diagrams/developpe-militaire.svg',
    image: './assets/illustrations/developpe-militaire.webp',
  },
  {
    id: 'tirage-bucheron',
    name: 'Tirage bûcheron',
    sets: 4,
    repsMin: 10,
    repsMax: 10,
    unilateral: true,
    note: 'par bras',
    defaultWeight: 10,
    restSec: 90,
    optional: false,
    muscles: ['Grand dorsal', 'Trapèzes', 'Biceps'],
    placement: [
      'Main et genou opposés en appui stable (banc / chaise).',
      'Dos parfaitement plat.',
      'Tirer le coude vers la hanche (pas vers l’épaule).',
      'Serrer l’omoplate en haut du mouvement.',
    ],
    diagram: './assets/diagrams/tirage-bucheron.svg',
    image: './assets/illustrations/tirage-bucheron.webp',
  },
  {
    id: 'pompes-poignees',
    name: 'Pompes (poignées)',
    sets: 4,
    repsMin: 10,
    repsMax: 10,
    unilateral: false,
    note: 'poids du corps',
    defaultWeight: 0,
    restSec: 90,
    optional: false,
    muscles: ['Pectoraux', 'Épaules avant', 'Triceps'],
    placement: [
      'Poignées placées en V inversé (30–45°).',
      'Coudes vers l’arrière à 45° du buste (forme de flèche, jamais en T à 90°).',
      'Amplitude complète, 1 s de contrôle en bas.',
    ],
    diagram: './assets/diagrams/pompes-poignees.svg',
    image: './assets/illustrations/pompes-poignees.webp',
  },
  {
    id: 'kettlebell-swing',
    name: 'Kettlebell Swing',
    sets: 4,
    repsMin: 15,
    repsMax: 20,
    unilateral: false,
    note: '',
    defaultWeight: 20,
    restSec: 60,
    optional: false,
    muscles: ['Fessiers', 'Ischios', 'Bas du dos'],
    placement: [
      'Charnière de hanche : fesses loin en arrière (pas un squat).',
      'Dos verrouillé et plat.',
      'Les bras sont des cordes détendues.',
      'L’impulsion vient uniquement de la contraction sèche des fessiers.',
    ],
    diagram: './assets/diagrams/kettlebell-swing.svg',
    image: './assets/illustrations/kettlebell-swing.webp',
  },
  {
    id: 'releves-genoux',
    name: 'Relevés de genoux',
    sets: 3,
    repsMin: 12,
    repsMax: 12,
    unilateral: false,
    note: 'à la barre',
    defaultWeight: 0,
    restSec: 90,
    optional: true,
    muscles: ['Abdominaux'],
    placement: [
      'Suspendu bras tendus à la barre.',
      'Remonter les genoux vers la poitrine en enroulant le bas du dos (bascule du bassin vers l’avant).',
      'Ne pas balancer le corps.',
    ],
    diagram: './assets/diagrams/releves-genoux.svg',
    image: './assets/illustrations/releves-genoux.webp',
  },
]);

/** Réglages par défaut de l'application. */
export const DEFAULT_SETTINGS = Object.freeze({
  sound: true,
  vibration: true,
  wakeLock: true,
});

/**
 * Rappels d'entraînement par défaut (désactivés tant que l'utilisateur ne les active pas).
 * days : 0 = dimanche … 6 = samedi.
 */
export const DEFAULT_REMINDERS = Object.freeze({
  enabled: false,
  snoozeMin: 10,
  alarmSound: true,
  rules: [{ id: 'rappel-1', days: [3, 0], time: '18:30', enabled: true }],
  snoozedUntil: null,
  lastHandledAt: null,
});

/** Renvoie une copie profonde et modifiable du programme par défaut. */
export function createDefaultProgram() {
  return structuredClone({
    warmup: DEFAULT_WARMUP,
    exercises: DEFAULT_EXERCISES,
  });
}

/**
 * Visuels par défaut d'un exercice (illustration + schéma), retrouvés par id.
 * Permet d'afficher les visuels même si le programme sauvegardé est plus ancien.
 * @param {string} id
 * @returns {{image:string|null, diagram:string|null}}
 */
export function getDefaultMedia(id) {
  const ex = DEFAULT_EXERCISES.find((e) => e.id === id);
  return { image: ex?.image ?? null, diagram: ex?.diagram ?? null };
}
