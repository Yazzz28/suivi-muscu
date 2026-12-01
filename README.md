# Suivi Muscu

PWA mobile-first pour suivre ses séances de musculation à la maison.
HTML5 / CSS3 / JavaScript Vanilla (ES Modules natifs), sans framework ni build, données en `localStorage`, 100 % hors-ligne.

**App en ligne :** https://yazzz28.github.io/suivi-muscu/

## Fonctionnalités

- Séance active : chrono global (pause / reprise), validation série par série, poids et reps pré-remplis avec la dernière séance, exercice sautable.
- Timer de récupération automatique avec −15 s, +15 s, Passer et choix rapide 1'00 / 1'30 / 2'00, bip (Web Audio) + vibration.
- Écran maintenu allumé pendant la séance (Screen Wake Lock API).
- Aide au placement : illustration détaillée, schéma SVG, muscles ciblés et consignes pour chaque exercice.
- Historique : durée, volume, détail par exercice, records.
- Programme modifiable, ajout d'exercices, export / import JSON.
- Rappels d'entraînement : jours + heure au choix, réveil avec « Repousser » / « Arrêter », notification système, export vers Google Agenda ou fichier .ics.

## Installer sur smartphone

- **Android (Chrome)** : ouvrir l'URL, menu ⋮ puis « Installer l'application » (ou « Ajouter à l'écran d'accueil »).
- **iPhone (Safari)** : ouvrir l'URL, bouton Partager puis « Sur l'écran d'accueil ».

Après la première ouverture, l'app fonctionne sans connexion.

## Développement local

Les ES Modules et le Service Worker exigent un serveur HTTP :

```bash
python -m http.server 8000
# puis http://localhost:8000
```

À chaque déploiement modifiant un fichier, incrémenter `CACHE_VERSION` dans `sw.js` pour que les téléphones récupèrent la nouvelle version.

## Calcul du volume

Volume = poids × reps des séries validées. Pour un exercice unilatéral, les deux côtés sont comptés (×2). Le poids saisi est celui d'un haltère.
