// Parties d'une note, dans CodeMirror : le texte libre, et ce que la page affiche ailleurs. Milkdown masque ces parties (voir parties-masquees.js), et le mode source les montre.
import { Annotation, Facet, StateField } from "@codemirror/state";
import { partagerNote } from "../shared/note.js";

// Sections que la page affiche dans sa colonne (voir listerTitres, sections.js). Par défaut : celles d'une note de projet.
export const sectionsAffichees = Facet.define({ combine: ([premiere]) => premiere });

// Partage de la note, recalculé à chaque modification du texte.
export const partage = StateField.define({
  create: (etat) => partagerNote(etat.doc.toString(), etat.facet(sectionsAffichees)),
  update: (valeur, tr) => (tr.docChanged ? partagerNote(tr.newDoc.toString(), tr.startState.facet(sectionsAffichees)) : valeur),
});

// Annonce une modification faite par un formulaire de la page : la présence ne la signale pas comme une frappe.
export const autorisee = Annotation.define();
