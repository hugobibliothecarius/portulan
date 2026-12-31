// Apparence de l'application, choisie dans « Réglages » par quatre champs : thème, police, taille du texte et format des dates. Elle vaut pour toutes les fenêtres de cet ordinateur.
// Forme de reglages.json : { theme, clair, sombre, police, taille, dates, langue } (voir apparence.js et langue.js). Une valeur absente ou inconnue est remplacée, et une ancienne paire mixte est ramenée à un thème offert.
import { readFileSync } from "node:fs";
import { remplacerFichier } from "../server/conservation.js";
import { estLangue } from "../shared/langue.js";
import { trouverApparence, trouverFormatDate, trouverPolice, trouverTaille, trouverTheme } from "../shared/apparence.js";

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
  const lire = () => ({ ...trouverApparence(trouverTheme(reglages)), police: trouverPolice(reglages.police).cle, taille: trouverTaille(reglages.taille), dates: trouverFormatDate(reglages.dates).cle, ...(estLangue(reglages.langue) && { langue: reglages.langue }) });
  appliquer(lire());

  // Une seule des cinq valeurs suffit. theme, police, dates et langue : clé d'un choix offert. taille : en pixels (voir apparence.js).
  function choisir({ theme, police, taille, dates, langue }) {
    const choisie = { ...trouverApparence(theme), ...(trouverPolice(police).cle === police && { police }), ...(trouverTaille(taille) === taille && { taille }), ...(trouverFormatDate(dates).cle === dates && { dates }), ...(estLangue(langue) && { langue }) };
    if (Object.keys(choisie).length === 0) return;
    reglages = { ...reglages, ...choisie };
    appliquer(lire());
    remplacerFichier(chemin, JSON.stringify(reglages, null, 2));
  }
  return { lire, choisir };
}
