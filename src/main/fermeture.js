// Fermeture de l'application pendant une importation : la personne est avertie avant.
// Une importation interrompue se termine au prochain choix du même coffre (voir obsidian.js).

// estEnCours() : une importation est en cours. demander() : pose la question, et retourne la promesse de vrai si la personne ferme quand même. quitter() : ferme l'application.
// Retourne une fonction à appeler avant une fermeture. Elle retourne vrai si la fermeture doit attendre la réponse.
export function creerRetenue({ estEnCours, demander, quitter }) {
  let estAcceptee = false;
  let estOuverte = false; // une seule question à la fois
  return () => {
    if (estAcceptee || !(estOuverte || estEnCours())) return false;
    if (!estOuverte) poser();
    return true;
  };
  async function poser() {
    estOuverte = true;
    try {
      estAcceptee = await demander();
    } finally {
      estOuverte = false;
    }
    if (estAcceptee) quitter();
  }
}
