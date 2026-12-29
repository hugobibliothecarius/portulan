// Éditeur du texte partagé : frappe, annulation et retour à la ligne.
import { defaultKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { Facet } from "@codemirror/state";
import { dropCursor, EditorView, highlightSpecialChars, keymap, tooltips } from "@codemirror/view";
import { yCollab } from "y-codemirror.next";
import { creerAnnulation } from "./annulation.js";
import { recherche } from "./barre-recherche.js";
import { mesurerHaut } from "./entete-fixe.js";

// Annulation propre à un éditeur, pour en séparer les étapes.
export const annulationDe = Facet.define({ combine: ([premiere]) => premiere });

// Réglages de l'éditeur. basicSetup n'est pas employé : son historique annulerait aussi le texte des autres.
export function reglerTexte(texte) {
  const annulation = creerAnnulation(texte);
  // L'annulation modifie le texte partagé sans passer par l'éditeur : elle vérifie donc elle-même le droit.
  const executer = (action) => ({ state }) => {
    if (!state.readOnly) annulation[action]();
    return true;
  };
  const annuler = executer("undo");
  const retablir = executer("redo");
  return [
    annulationDe.of(annulation),
    highlightSpecialChars(),
    dropCursor(),
    EditorView.lineWrapping,
    EditorView.scrollMargins.of(() => ({ top: mesurerHaut() })), // le curseur reste sous la barre du haut et la bannière
    tooltips({ tooltipSpace: () => ({ top: mesurerHaut(), left: 0, bottom: innerHeight, right: innerWidth }) }), // une liste aussi
    EditorView.contentAttributes.of({ spellcheck: "true" }),
    markdown(),
    keymap.of([
      { key: "Mod-z", run: annuler, shift: retablir, preventDefault: true },
      { key: "Mod-y", run: retablir, preventDefault: true },
      ...defaultKeymap,
    ]),
    recherche,
    // Commandes Annuler et Rétablir du menu Édition.
    EditorView.domEventHandlers({
      beforeinput(evenement, vue) {
        const action = { historyUndo: annuler, historyRedo: retablir }[evenement.inputType];
        if (!action) return false;
        evenement.preventDefault();
        return action(vue);
      },
    }),
    yCollab(texte, null, { undoManager: annulation }), // null : les curseurs des autres ne sont pas affichés
  ];
}
