/**
 * Petits utilitaires d'interface partagés : échappement HTML, formatage,
 * boîte de confirmation (<dialog>) et notification « toast ».
 */

/** Échappe une chaîne pour une insertion sûre dans du HTML. */
export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** Formate un poids : « 10 kg », « 12,5 kg » ou « PDC » (poids du corps). */
export function formatWeight(kg) {
  const n = Number(kg) || 0;
  return n === 0 ? 'PDC' : `${n.toLocaleString('fr-FR')} kg`;
}

/** Formate un objectif de reps : « 10 » ou « 15-20 ». */
export const formatReps = (ex) => {
  const min = escapeHtml(ex.repsMin);
  return ex.repsMin === ex.repsMax ? min : `${min}-${escapeHtml(ex.repsMax)}`;
};

/** Formate une durée de repos en « 1'30 ». */
export function formatRest(sec) {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}'${String(s).padStart(2, '0')}` : `${s}s`;
}

/** Formate un volume : « 1 250 kg ». */
export const formatVolume = (kg) => `${Math.round(kg).toLocaleString('fr-FR')} kg`;

/**
 * Affiche une boîte de confirmation modale.
 * @param {{title:string, message?:string, confirmLabel?:string, cancelLabel?:string, danger?:boolean,
 *          extraLabel?:string}} options  `extraLabel` ajoute un 3e bouton (résultat 'extra').
 * @returns {Promise<boolean|'extra'>}
 */
export function confirmDialog({ title, message = '', confirmLabel = 'Confirmer', cancelLabel = 'Annuler', danger = false, extraLabel = '' }) {
  const dialog = document.getElementById('app-dialog');
  dialog.innerHTML = `
    <form method="dialog" class="dialog">
      <h2 class="dialog__title">${escapeHtml(title)}</h2>
      ${message ? `<p class="dialog__message">${escapeHtml(message)}</p>` : ''}
      <div class="dialog__actions">
        ${extraLabel ? `<button class="btn btn--danger-ghost" value="extra">${escapeHtml(extraLabel)}</button>` : ''}
        <button class="btn btn--ghost" value="cancel">${escapeHtml(cancelLabel)}</button>
        <button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" value="confirm">${escapeHtml(confirmLabel)}</button>
      </div>
    </form>`;
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => {
      const v = dialog.returnValue;
      resolve(v === 'confirm' ? true : v === 'extra' ? 'extra' : false);
    }, { once: true });
    dialog.returnValue = 'cancel';
    dialog.showModal();
  });
}

let toastTimeout = null;

/** Affiche un message éphémère en haut de l'écran. */
export function toast(message, variant = 'info') {
  const el = document.getElementById('toast');
  el.textContent = message;
  el.dataset.variant = variant;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('is-visible'));
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => {
    el.classList.remove('is-visible');
    setTimeout(() => { el.hidden = true; }, 250);
  }, 2600);
}
