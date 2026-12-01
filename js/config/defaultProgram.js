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
  },
]);

/** Réglages par défaut de l'application. */
export const DEFAULT_SETTINGS = Object.freeze({
  sound: true,
  vibration: true,
  wakeLock: true,
});

/** Renvoie une copie profonde et modifiable du programme par défaut. */
export function createDefaultProgram() {
  return structuredClone({
    warmup: DEFAULT_WARMUP,
    exercises: DEFAULT_EXERCISES,
  });
}
