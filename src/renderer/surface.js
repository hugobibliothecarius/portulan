// Lien entre une note affichée et les parties de la page qui en montrent un passage : les commentaires et la présence.
import { EditorView } from "@codemirror/view";
import { choisirPassage, montrerPassages } from "./passages.js";
import { montrerCurseurs } from "./presence.js";
import { partage } from "./zones.js";

// Surface d'écriture : ce que les commentaires et la présence demandent à un éditeur. Milkdown a la sienne (voir passages-visuels.js). Les positions sont celles du texte partagé.
// choisir(ici) : passage à commenter, { from, to }, ou undefined. ici : position du clic droit, facultative. deselectionner() : retire la sélection, qui cacherait le surlignage.
// lireCoins(passage) : coins du passage dans la fenêtre, { left, top, bottom }, ou undefined. surligner({ passages, choisi, ouvertes }) : voir montrerPassages.
// montrerCurseurs([{ nom, position }]) : position des autres personnes. lireCurseur() : celle de la personne. atteindre(position) : fait défiler la page.
const creerSurface = (editeur) => ({
  choisir(ici) {
    const { doc, selection } = editeur.state;
    const passage = choisirPassage(doc, selection.main, (ici && editeur.posAtCoords(ici)) ?? selection.main.head);
    const estMasque = passage && editeur.state.field(partage).masques.some(({ from, to }) => passage.from >= from && passage.from <= to);
    return estMasque ? undefined : passage;
  },
  deselectionner: () => editeur.dispatch({ selection: { anchor: editeur.state.selection.main.to } }),
  lireCoins({ from, to }) {
    const [debut, fin] = [editeur.coordsAtPos(from, 1), editeur.coordsAtPos(to, -1)];
    return debut && fin && { left: debut.left, top: debut.top, bottom: fin.bottom };
  },
  surligner: (etat) => editeur.dispatch({ effects: montrerPassages.of(etat) }),
  montrerCurseurs: (curseurs) => editeur.dispatch({ effects: montrerCurseurs.of(curseurs) }),
  lireCurseur: () => editeur.state.selection.main.head,
  atteindre: (position) => editeur.dispatch({ effects: EditorView.scrollIntoView(position, { y: "center" }) }),
  contient: (element) => editeur.dom.contains(element),
  focus: () => editeur.focus(),
});

// Réunit CodeMirror et Milkdown. L'éditeur visible répond, et les deux montrent la même chose. visuelle : surface de Milkdown, ou undefined.
export function creerSurfaces(editeur, visuelle) {
  const texte = creerSurface(editeur);
  if (!visuelle) return texte;
  const lire = () => (editeur.dom.hidden ? visuelle : texte);
  const deleguer = (nom) => (...valeurs) => lire()[nom](...valeurs);
  const partager = (nom) => (valeur) => [texte, visuelle].forEach((surface) => surface[nom](valeur));
  return {
    ...Object.fromEntries(["choisir", "deselectionner", "lireCoins", "lireCurseur", "atteindre", "contient", "focus"].map((nom) => [nom, deleguer(nom)])),
    ...Object.fromEntries(["surligner", "montrerCurseurs"].map((nom) => [nom, partager(nom)])),
    suivreFrappe: visuelle.suivreFrappe,
  };
}
