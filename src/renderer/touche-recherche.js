// Touche seule qui ouvre la recherche, hors d'un texte : « / » au départ. « Réglages » permet de la changer ou de la retirer,
// car une commande vocale ou une touche accidentelle écrit parfois un caractère seul (WCAG 2.1.4).
// Le choix est conservé sur l'ordinateur et vaut pour toutes ses fenêtres. Un texte vide indique que la touche est retirée.
import { TOUCHE_RECHERCHE } from "../shared/raccourcis.js";

const CLE = "touche-recherche";

export const lireTouche = () => localStorage.getItem(CLE) ?? TOUCHE_RECHERCHE;
const signaux = new EventTarget();
// touche : null la retire, et undefined rétablit celle de départ.
export function reglerTouche(touche) {
  if (touche === undefined || touche === TOUCHE_RECHERCHE) localStorage.removeItem(CLE);
  else localStorage.setItem(CLE, touche ?? "");
  signaux.dispatchEvent(new Event("changement"));
}
// action() : le choix a changé, ici ou dans une autre fenêtre.
export function surTouche(action) {
  signaux.addEventListener("changement", action);
  window.addEventListener("storage", ({ key }) => key === CLE && action());
}
