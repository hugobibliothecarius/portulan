// Annulation dans un texte partagé.
import * as Y from "yjs";

export const VISUEL = "visuel"; // origine d'une modification faite dans Milkdown

// Par défaut, Yjs annule aussi les modifications sans auteur, comme celles du fichier .md.
// La liste exclut ces modifications : elle contient la frappe faite dans Milkdown, et CodeMirror y ajoute la sienne.
export const creerAnnulation = (texte) => new Y.UndoManager(texte, { trackedOrigins: new Set([VISUEL]) });

// Annule ou rétablit la dernière modification de la page, quel que soit le texte où elle a été faite : note affichée ou note de projet.
let rang = 0;
const editeurs = [];
export function suivreAnnulation(editeur, annulation) {
  const numeroter = ({ stackItem }) => stackItem.meta.set("rang", rang += 1);
  annulation.on("stack-item-added", numeroter);
  annulation.on("stack-item-updated", numeroter);
  editeurs.push({ editeur, annulation });
}
export function annulerDernier(action) {
  const pile = action === "undo" ? "undoStack" : "redoStack";
  const lireRang = ({ annulation }) => annulation[pile].at(-1)?.meta.get("rang") ?? 0;
  const dernier = editeurs.filter(({ editeur }) => !editeur.state.readOnly).sort((a, b) => lireRang(b) - lireRang(a))[0];
  dernier?.annulation[action]();
}
