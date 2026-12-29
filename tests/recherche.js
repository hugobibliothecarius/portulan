// Vérifie la recherche dans une note : elle suit la règle des autres recherches.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getSearchQuery, search as installer, SearchQuery, setSearchQuery } from "@codemirror/search";
import { EditorState } from "@codemirror/state";
import { ecrireMotif } from "../src/shared/chercher.js";
import { LIMITE, sansAccents } from "../src/renderer/recherche.js";
import { partage } from "../src/renderer/zones.js";

const TEXTE = "Où est l’Œuvre de l'été? Début (1.5) ou de\u0301but\\fin";
function chercher(search, replace = "", doc = TEXTE) {
  const depart = EditorState.create({ doc, extensions: [partage, installer(), sansAccents] });
  const { state } = depart.update({ effects: setSearchQuery.of(new SearchQuery({ search, replace })) });
  return { state, requete: getSearchQuery(state) };
}
function lister(search) {
  const { state, requete } = chercher(search);
  const trouves = [];
  requete.create().highlight(state, 0, state.doc.length, (de, a) => trouves.push(state.sliceDoc(de, a)));
  return trouves;
}

test("la recherche d'une note ignore les accents et les majuscules", () => {
  assert.deepEqual(lister("DEBUT"), ["Début", "de\u0301but"]);
  assert.deepEqual(lister("début"), ["Début", "de\u0301but"]);
  assert.deepEqual(lister("l'oeuvre"), ["l’Œuvre"]);
  assert.deepEqual(lister("ou"), ["Où", "ou"]);
  assert.deepEqual(lister("(1.5)"), ["(1.5)"], "les signes sont cherchés tels quels");
  assert.deepEqual(lister("1x5"), []);
  assert.doesNotThrow(() => new RegExp(ecrireMotif("a-b [c] {d} \\ / ^ $ # & é"), "u"));
});

test("le champ conserve le texte tapé, et « Tout remplacer » respecte les accents", () => {
  const { state, requete } = chercher("ou", "$1");
  assert.equal(requete.search, "ou");
  const type = requete.create();
  assert.deepEqual(type.matchAll(state, 100).map(({ from, to }) => state.sliceDoc(from, to)), ["ou"]);
  assert.equal(type.getReplacement(type.nextMatch(state, 0, 0)), "$1");
  assert.equal(type.prevMatch(state, 5, 5).from, 0);
});

test("la recherche d'une note laisse de côté les parties affichées ailleurs dans la page", () => {
  const note = "---\ncommentaire: guide\n---\nLe guide.\n\n## Objectifs\n\n- [ ] Relire le guide\n";
  const { state, requete } = chercher("GUIDE", "", note);
  const visible = note.indexOf("guide.");
  assert.deepEqual(requete.lister(state).map(({ from }) => from), [visible]);
  assert.equal(requete.create().nextMatch(state, note.length, note.length).from, visible, "« Suivant » revient au seul résultat affiché");
  assert.equal(requete.create().matchAll(state, 10).length, 1, "« Tout remplacer » aussi");
});

test("le compte des résultats s'arrête à la limite", () => {
  const { state, requete } = chercher("a", "", "a ".repeat(LIMITE + 1));
  assert.equal(requete.lister(state), null);
});
