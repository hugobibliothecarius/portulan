// Moment où une page écrit une note dans ses fichiers.
const PAUSE = 500; // après la dernière modification
const ATTENTE_MAXIMALE = 2_000; // une frappe sans pause est écrite aussi : un arrêt brusque ferme l'application sans la prévenir

// Retourne { planifier, terminer, annuler }. terminer : écrit immédiatement une modification encore en attente.
export function differerEcriture(ecrire) {
  let minuterie;
  let limite; // heure de l'écriture la plus tardive, pendant une attente

  function annuler() {
    clearTimeout(minuterie);
    minuterie = undefined;
    limite = undefined;
  }
  function executer() {
    annuler();
    ecrire();
  }

  return {
    planifier() {
      limite ??= Date.now() + ATTENTE_MAXIMALE;
      clearTimeout(minuterie);
      minuterie = setTimeout(executer, Math.min(PAUSE, limite - Date.now()));
    },
    terminer: () => { if (minuterie) executer(); },
    annuler,
  };
}
