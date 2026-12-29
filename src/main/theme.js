// Apparence de l'application, choisie dans « Réglages » par un seul champ. Elle vaut pour toutes les fenêtres de cet ordinateur.
// Forme de reglages.json : { theme, clair, sombre } (voir apparence.js). Une valeur absente ou inconnue est remplacée, et une ancienne paire mixte est ramenée à un thème offert.
import { readFileSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";
import { trouverApparence, trouverTheme } from "../shared/apparence.js";

// Couleurs que le processus principal dessine : fond d'une page, barre des onglets et boutons de Windows. Ce sont --fond, --fond-discret et --texte-discret de commun.css.
export const COULEURS = {
  clair: { blanc: { page: "#ffffff", barre: "#f2f2f2", signes: "#5e5e5e" }, papier: { page: "#f4efe4", barre: "#ebe5d7", signes: "#5f594c" } },
  sombre: { noir: { page: "#000000", barre: "#161616", signes: "#9a9a9a" }, papier: { page: "#1b1b1b", barre: "#262523", signes: "#a8a49b" } },
};

// appliquer(apparence) : change l'affichage. chemin : celui de reglages.json.
export function ouvrirTheme({ chemin, appliquer }) {
  let reglages = {};
  try {
    reglages = JSON.parse(readFileSync(chemin, "utf8")) ?? {};
  } catch { /* l'apparence de départ est employée */ }
  const lire = () => trouverApparence(trouverTheme(reglages));
  appliquer(lire());

  // cle : celle d'un thème offert (voir apparence.js)
  function choisir(cle) {
    const apparence = trouverApparence(cle);
    if (!apparence) return;
    reglages = { ...reglages, ...apparence };
    appliquer(lire());
    remplacerFichier(chemin, JSON.stringify(reglages, null, 2));
  }
  return { lire, choisir };
}
