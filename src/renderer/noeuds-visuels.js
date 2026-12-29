// Éléments que Portulan dessine à la place de Milkdown, dans une note et dans l'une de ses versions.
import { nommerLien } from "./liens-notes.js";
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

// Un clic ouvre un lien. Dans le paragraphe en cours de modification, il place le curseur, et Cmd+clic ou Ctrl+clic ouvre le lien.
export function ouvrirLien(vue, evenement, ouvrir) {
  const lien = evenement.target.closest?.(".lien-texte");
  if (!lien || evenement.button !== 0) return false;
  const { $head } = vue.state.selection;
  const estActif = vue.editable && vue.hasFocus() && $head.depth > 0 && vue.nodeDOM($head.before())?.contains(lien);
  if (estActif && !evenement.metaKey && !evenement.ctrlKey) return false;
  evenement.preventDefault();
  ouvrir(lien.dataset.adresse);
  return true;
}
