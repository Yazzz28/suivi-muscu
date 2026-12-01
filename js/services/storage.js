/**
 * Persistance localStorage + import / export JSON.
 * Une seule clé versionnée contient tout l'état sérialisable de l'app.
 */

const STORAGE_KEY = 'suiviMuscu:v1';
const EXPORT_VERSION = 1;

/**
 * Lit l'état sauvegardé.
 * @returns {object|null} l'objet sauvegardé, ou null si absent / illisible.
 */
export function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('[storage] Lecture impossible :', err);
    return null;
  }
}

/**
 * Sauvegarde l'état complet.
 * @param {object} state
 */
export function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('[storage] Écriture impossible :', err);
  }
}

/**
 * Déclenche le téléchargement d'un fichier JSON contenant l'état.
 * @param {object} state
 */
export function exportJSON(state) {
  const payload = {
    app: 'suivi-muscu',
    version: EXPORT_VERSION,
    exportedAt: new Date().toISOString(),
    data: state,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `suivi-muscu-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Lit un fichier JSON importé et valide sa forme.
 * Accepte un export de l'app ({ app, data }) ou un état brut.
 * @param {File} file
 * @returns {Promise<object>} l'état à restaurer.
 * @throws {Error} si le fichier n'est pas valide.
 */
export async function importJSON(file) {
  const text = await file.text();
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('Le fichier n’est pas un JSON valide.');
  }
  const data = parsed && parsed.app === 'suivi-muscu' ? parsed.data : parsed;
  if (!isValidState(data)) {
    throw new Error('Le fichier ne ressemble pas à une sauvegarde Suivi Muscu.');
  }
  return data;
}

/** Vérification minimale de la structure d'un état importé. */
function isValidState(data) {
  return (
    data !== null &&
    typeof data === 'object' &&
    data.program &&
    Array.isArray(data.program.exercises) &&
    data.program.exercises.every((ex) => ex && typeof ex.id === 'string' && typeof ex.name === 'string') &&
    (data.history === undefined || Array.isArray(data.history))
  );
}
