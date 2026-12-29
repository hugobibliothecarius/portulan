// Éléments que Portulan dessine à la place de Milkdown, dans une note et dans l'une de ses versions.
import { nommerLien } from "./liens-notes.js";
import { lirePlace } from "./ouverture.js";
import { lireLienNomme } from "../shared/lien.js";

// Élément qui mène à une adresse. Il n'a pas de « href » : la page ouvre le lien, jamais le navigateur.
function creerAncre(adresse) {
  const ancre = document.createElement("span");
  ancre.className = "lien-texte";
  ancre.dataset.adresse = adresse;
  return ancre;
}

export const MARQUES = { link: ({ attrs: { href } }) => ({ dom: creerAncre(href) }) };
export const NOEUDS = {
  // Milkdown donne à chaque titre un identifiant tiré de son texte. « Jalons » prendrait la place de la section « jalons » de la page.
  heading({ attrs: { level } }) {
    const dom = document.createElement(`h${level}`);
    return { dom, contentDOM: dom };
  },
  // Une image n'est pas chargée : son titre mène à son adresse, comme un lien.
  image({ attrs: { src, alt } }) {
    const dom = creerAncre(src);
    dom.textContent = alt || src;
    return { dom };
  },
  lienNote({ attrs: { valeur } }) {
    const lien = valeur.startsWith("!") ? null : lireLienNomme(valeur.slice(2, -2).replace("\\|", "|"));
    const dom = lien ? creerAncre(lien.adresse) : document.createElement("span");
    dom.textContent = lien ? nommerLien(valeur) : valeur; // le contenu d'un fichier inséré n'est pas affiché
    return { dom };
  },
};

// Un clic sur un lien l'ouvre, que la note soit modifiable ou non, comme partout dans l'application (voir lirePlace, ouverture.js). Un glissement sélectionne le texte et n'ouvre rien.
// ouvrir(adresse, place) : ouvre un lien. Retourne les événements à donner à l'éditeur.
const TREMBLEMENT = 4; // en pixels : la souris bouge un peu pendant un clic
export function suivreLiens(ouvrir) {
  let presse; // { adresse, x, y } : le lien peut être dessiné de nouveau avant la fin du clic
  function terminer(_, evenement) {
    const depart = presse;
    presse = undefined;
    if (!depart || Math.hypot(evenement.clientX - depart.x, evenement.clientY - depart.y) > TREMBLEMENT) return false;
    evenement.preventDefault();
    ouvrir(depart.adresse, lirePlace(evenement));
    return true;
  }
  return {
    mousedown(_, evenement) {
      const lien = evenement.button < 2 && evenement.target.closest?.(".lien-texte");
      presse = lien ? { adresse: lien.dataset.adresse, x: evenement.clientX, y: evenement.clientY } : undefined;
      if (!lien || evenement.button === 0) return false;
      evenement.preventDefault(); // le bouton du milieu ferait défiler la page sous Windows
      return true;
    },
    mouseup(_, evenement) {
      if (presse && evenement.button === 1) evenement.preventDefault(); // le bouton du milieu collerait un texte sous Linux
      return false;
    },
    click: terminer,
    auxclick: (vue, evenement) => evenement.button === 1 && terminer(vue, evenement),
  };
}
