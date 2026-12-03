/**
 * Version de l'application et journal des nouveautés.
 *
 * À chaque déploiement qui modifie un fichier :
 *   1. incrémenter APP_VERSION ici et ajouter une entrée en tête de CHANGELOG ;
 *   2. reporter la même valeur dans CACHE_VERSION de sw.js.
 * Le téléphone détecte alors le nouveau Service Worker et propose « Recharger ».
 */

export const APP_VERSION = '1.3.1';

export const CHANGELOG = Object.freeze([
  {
    version: '1.3.1',
    date: '2026-12-03',
    notes: [
      'Sécurité : validation stricte des données importées/stockées, échappement HTML complet et politique CSP stricte.',
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-01',
    notes: [
      'Numéro de version et bandeau « Nouvelle version disponible » avec bouton Recharger.',
      'Rappels : export vers Samsung Agenda (fichier .ics), en plus de Google Agenda et iPhone.',
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-01',
    notes: ['Rappels d’entraînement : jours et heure au choix, réveil avec Repousser / Arrêter, export vers l’agenda.'],
  },
  {
    version: '1.1.0',
    date: '2026-12-01',
    notes: ['Illustrations détaillées de chaque exercice dans « Placement & Conseils ».'],
  },
  {
    version: '1.0.0',
    date: '2026-12-01',
    notes: ['Première version : séance active, timer de repos, historique, programme modifiable, hors-ligne.'],
  },
]);
