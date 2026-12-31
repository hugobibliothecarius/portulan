// Insertion d'un lien vers une note. « [[ » ou Cmd+K ouvre la liste des notes, et le choix écrit un lien Markdown.
import { t } from "../shared/langue.js";
import { acceptCompletion, autocompletion, closeCompletion, completionStatus, pickedCompletion, startCompletion } from "@codemirror/autocomplete";
import { syntaxTree } from "@codemirror/language";
import { EditorSelection, EditorState, Prec } from "@codemirror/state";
import { keymap } from "@codemirror/view";
import { ecrireAdresse, ecrireTitre } from "../shared/lien.js";
import { classerNotes } from "../shared/note.js";
import { creer, creerPrecision } from "./commun.js";

// Numéro de la dernière ligne de l'entête, où se trouvent les valeurs de suivi. Vaut 0 sans entête.
function trouverFinEntete({ doc }) {
  if (doc.line(1).text !== "---") return 0;
  for (let numero = 2; numero <= doc.lines; numero += 1) {
    if (/^---[ \t]*$/.test(doc.line(numero).text)) return numero;
  }
  return 0;
}

// Retourne l'endroit d'un lien en cours d'écriture : { from, to, cherche, titre }, ou null.
// Le curseur suit « [[mot cherché ». Un titre peut le suivre, sous la forme « |titre]] ».
function trouverSaisie(etat, position) {
  const ligne = etat.doc.lineAt(position);
  const debut = ligne.text.slice(0, position - ligne.from);
  const avant = debut.match(/(?<!!)\[\[([^[\]|]*)$/);
  if (!avant || ligne.number <= trouverFinEntete(etat)) return null;
  if (debut.split("`").length % 2 === 0) return null; // du code, dont le deuxième « ` » n'est pas encore écrit
  for (let noeud = syntaxTree(etat).resolveInner(position, -1); noeud; noeud = noeud.parent) {
    if (/Code/.test(noeud.name)) return null;
  }
  const apres = ligne.text.slice(position - ligne.from).match(/^[^[\]|]*(?:\|([^[\]]*))?\]\]/);
  return { from: ligne.from + avant.index, to: position + (apres?.[0].length ?? 0), cherche: avant[1].trim(), titre: apres?.[1] };
}

// Notes à proposer, par projet : { cle, creerEntete, notes: { nom, titre, precision, adresse } }. nom : texte affiché. titre et adresse : ceux du lien à écrire. precision : année d'une note du jour.
// lireNotes : retourne { projets, projet, note }, où projet est l'identifiant du projet affiché et note, le nom de la note affichée.
export function listerPropositions(lireNotes, cherche) {
  const { projet, note, projets } = lireNotes();
  const depart = `${projet}/${note.slice(0, note.lastIndexOf("/") + 1)}`;
  return classerNotes(projets, { projet, note, cherche }).map(({ id, titre, notes }) => ({
    cle: `${id}/${titre}`,
    creerEntete() {
      const entete = creer("completion-section", "", "");
      entete.append(creer("span", "", titre), ...creerPrecision(projets.find((autre) => autre.id === id).precision));
      return entete;
    },
    notes: notes.map(({ nom, titre: affiche, precision }) => ({ nom: precision ? affiche : nom, titre: affiche, precision, adresse: ecrireAdresse(depart, `${id}/${nom}`) })),
  }));
}

const proposer = (lireNotes) => ({ state, pos }) => {
  const saisie = trouverSaisie(state, pos);
  if (!saisie) return null;
  const options = listerPropositions(lireNotes, saisie.cherche).flatMap(({ cle, creerEntete, notes }, rank) => {
    const section = { name: cle, rank, header: creerEntete };
    return notes.map(({ nom, titre, precision, adresse }) => ({
      label: precision ? `${nom} (${precision})` : nom,
      section,
      apply(vue, choix) {
        const { from, to, titre: retenu } = trouverSaisie(vue.state, vue.state.selection.main.head);
        const insert = `[${retenu || ecrireTitre(titre)}](${adresse})`;
        vue.dispatch({
          changes: { from, to, insert },
          selection: { anchor: from + insert.length },
          annotations: pickedCompletion.of(choix),
          userEvent: "input.complete",
          scrollIntoView: true,
        });
      },
    }));
  });
  return options.length > 0 ? { from: pos - saisie.cherche.length, options, filter: false } : null;
};

// Commande « Insérer un lien ». Le passage sélectionné devient le titre du lien.
export function insererLien(vue) {
  const { state } = vue;
  const { from, to } = state.selection.main;
  if (state.readOnly) return false;
  const texte = state.sliceDoc(from, to);
  const titre = /^[^[\]\n]+$/.test(texte) ? texte : "";
  if (texte && !titre) return true; // plusieurs lignes, ou un lien
  vue.dispatch(state.update({
    changes: { from, to, insert: titre ? `[[|${titre}]]` : "[[" },
    selection: EditorSelection.cursor(from + 2),
    userEvent: "input",
    scrollIntoView: true,
  }));
  return startCompletion(vue);
}

// Échap ferme la liste. Si rien n'a été cherché, les crochets sont retirés : ils servaient seulement à l'ouvrir. Le titre reste sélectionné.
function abandonner(vue) {
  if (completionStatus(vue.state) === null) return false;
  const saisie = trouverSaisie(vue.state, vue.state.selection.main.head);
  closeCompletion(vue);
  if (saisie?.cherche === "") {
    const { from, to, titre = "" } = saisie;
    vue.dispatch({ changes: { from, to, insert: titre }, selection: { anchor: from, head: from + titre.length }, userEvent: "delete" });
  }
  return true;
}

export const insertion = (lireNotes) => [
  Prec.highest(keymap.of([{ key: "Escape", run: abandonner }, { key: "Tab", run: acceptCompletion }])), // avant celles du module
  autocompletion({ override: [proposer(lireNotes)], icons: false }),
  EditorState.phrases.of({ Completions: t("Notes") }),
];
