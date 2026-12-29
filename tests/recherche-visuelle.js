// Vérifie la recherche dans une note affichée par Milkdown. Aucune fenêtre n'est ouverte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultValueCtx, editorStateCtx } from "@milkdown/kit/core";
import { reglerMilkdown } from "../src/renderer/milkdown.js";
import { limiter, listerMasques, masquer, partiesMasquees } from "../src/renderer/parties-masquees.js";
import { demander, listerResultats, rechercheVisuelle, remplacer, toutRemplacer } from "../src/renderer/recherche-visuelle.js";

async function ouvrir(texte, editable = true) {
  const { ctx } = await reglerMilkdown().enableView(false).config((contexte) => contexte.set(defaultValueCtx, texte)).use(partiesMasquees).use(rechercheVisuelle()).create();
  const vue = {
    state: ctx.get(editorStateCtx), editable,
    dispatch(tr) {
      const permise = limiter(vue.state, tr);
      if (permise) vue.state = vue.state.apply(permise);
    },
  };
  return vue;
}
const citer = (vue, search) => listerResultats(vue.state, search).map(({ from, to }) => vue.state.doc.textBetween(from, to));
const chercher = (vue, search, replace) => demander(vue, { ouverte: true, search, replace });

test("les accents et les majuscules ne comptent pas", async () => {
  assert.deepEqual(citer(await ouvrir("Où est l'été? Ou un **Été** en gras.\n"), "ete"), ["été", "Été"]);
});
test("un mot est trouvé malgré sa mise en forme, et jamais d'un paragraphe à l'autre", async () => {
  const vue = await ouvrir("Trans**crip**tion et [lien](a.md).\n\nFin de\n\nphrase\n");
  assert.deepEqual(citer(vue, "transcription"), ["Transcription"]);
  assert.deepEqual(citer(vue, "de phrase"), []);
});
test("un renvoi à une note ne décale pas les résultats", async () => {
  assert.deepEqual(citer(await ouvrir("Voir [[Budget]], puis le plan.\n\n| A | plan |\n| --- | --- |\n| plan | 2 |\n"), "plan"), ["plan", "plan", "plan"]);
});
test("une partie masquée n'est pas cherchée", async () => {
  const texte = "Guide un.\n\n## Jalons\n\n- [ ] 2027-01-08 Guide\n";
  const vue = await ouvrir(texte);
  const places = [{ from: 0, to: 9 }, { from: 11, to: 20 }, { from: 22, to: texte.length - 1 }];
  masquer(vue, texte, places);
  assert.equal(listerMasques(vue.state).length, 2);
  assert.deepEqual(citer(vue, "guide"), ["Guide"]);
});
test("Tout remplacer respecte les accents et conserve la mise en forme", async () => {
  const vue = await ouvrir("ou bien où, **ou** OU.\n");
  chercher(vue, "ou", "et");
  toutRemplacer(vue);
  assert.equal(vue.state.doc.textContent, "et bien où, et et.");
  assert.equal(vue.state.doc.firstChild.child(1).marks[0].type.name, "strong");
});
test("Remplacer sélectionne d'abord un résultat, puis le remplace et passe au suivant", async () => {
  const vue = await ouvrir("un deux un\n");
  chercher(vue, "un", "1");
  remplacer(vue);
  assert.equal(vue.state.doc.textContent, "un deux un");
  remplacer(vue);
  assert.equal(vue.state.doc.textContent, "1 deux un");
  remplacer(vue);
  assert.equal(vue.state.doc.textContent, "1 deux 1");
});
test("un texte de remplacement vide retire le résultat, et rien ne change en lecture seule", async () => {
  const vue = await ouvrir("un deux\n");
  chercher(vue, "un ", "");
  toutRemplacer(vue);
  assert.equal(vue.state.doc.textContent, "deux");
  const lecture = await ouvrir("un deux\n", false);
  chercher(lecture, "un", "1");
  remplacer(lecture);
  remplacer(lecture);
  toutRemplacer(lecture);
  assert.equal(lecture.state.doc.textContent, "un deux");
});
