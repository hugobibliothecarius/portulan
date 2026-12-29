// Vérifie les écarts entre deux versions d'une note lues par Milkdown. Aucune fenêtre n'est ouverte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { sourceParserCtx } from "@milkdown/kit/core";
import { reglerMilkdown } from "../src/renderer/milkdown.js";
import { listerEcarts } from "../src/renderer/version-visuelle.js";

const { ctx } = await reglerMilkdown().enableView(false).create();
const lire = (texte) => ctx.get(sourceParserCtx)(texte).doc;

const sansId = (extrait) => JSON.stringify(extrait, (cle, valeur) => (cle === "id" ? undefined : valeur)); // identifiant donné par Milkdown à un titre

// Retourne les textes retirés et ajoutés, après avoir vérifié que le reste des deux documents est pareil.
function comparer(ancien, nouveau) {
  const [avant, apres] = [lire(ancien), lire(nouveau)];
  const ecarts = listerEcarts(avant, apres);
  let [finA, finB] = [0, 0];
  for (const { fromA, toA, fromB, toB } of [...ecarts, { fromA: avant.content.size, toA: avant.content.size, fromB: apres.content.size, toB: apres.content.size }]) {
    assert.ok(sansId(avant.slice(finA, fromA)) === sansId(apres.slice(finB, fromB)), "un écart est oublié");
    for (const { openStart, openEnd } of [avant.slice(fromA, toA), apres.slice(fromB, toB)]) assert.equal(openStart + openEnd, 0, "un élément est coupé");
    [finA, finB] = [toA, toB];
  }
  const citer = (doc, from, to) => doc.textBetween(from, to, "/");
  return ecarts.map(({ fromA, toA, fromB, toB }) => [citer(avant, fromA, toA), citer(apres, fromB, toB)]);
}

test("une version identique n'a aucun écart", () => assert.deepEqual(comparer("# Titre\n\nTexte\n", "Titre\n=====\n\nTexte"), []));
test("un mot ajouté ou retiré est le seul écart", () => {
  assert.deepEqual(comparer("Un deux trois.\n", "Un et deux trois.\n").map(([retire, ajoute]) => [retire, ajoute.trim()]), [["", "et"]]);
});
test("un mot modifié est retiré puis ajouté en entier", () => {
  assert.deepEqual(comparer("Remis lundi.\n", "Remis mardi.\n"), [["lundi", "mardi"]]);
  assert.deepEqual(comparer("Le comité a lu.\n", "Le comité a relu.\n"), [["lu", "relu"]]);
});
test("un paragraphe retiré est entier", () => assert.deepEqual(comparer("Un.\n\nDeux.\n\nTrois.\n", "Un.\n\nTrois.\n"), [["Deux.", ""]]));
test("une tâche cochée est retirée puis ajoutée, sans le reste de la liste", () => {
  assert.deepEqual(comparer("- [ ] Un\n- [ ] Deux\n- [ ] Trois\n", "- [ ] Un\n- [x] Deux\n- [ ] Trois\n"), [["Deux", "Deux"]]);
});
test("un titre qui change de niveau est retiré puis ajouté", () => assert.deepEqual(comparer("## Portée\n\nTexte\n", "### Portée\n\nTexte\n"), [["Portée", "Portée"]]));

// Suites de modifications tirées au hasard, toujours les mêmes d'un essai à l'autre.
test("aucun écart n'est oublié, quels que soient les blocs", () => {
  const BLOCS = ["# Titre", "## Titre", "Un paragraphe avec **du gras**.", "Un paragraphe avec du gras.", "- Un\n- Deux", "- Un\n    - Sous\n- Deux", "- [ ] Tâche\n- [x] Fait", "1. Un\n2. Deux", "> Citation\n>\n> Suite", "> - Un", "| A | B |\n| --- | --- |\n| 1 | 2 |", "| A | C |\n| --- | --- |\n| 1 | 2 |\n| 3 | 4 |", "| A |\n| --- |\n| 1 |", "```js\nconst a = 1;\n```", "```\nconst b = 1;\n```", "---", "Voir [[Budget]] et ==ceci==."];
  let graine = 7;
  const tirer = (nombre) => (graine = (graine * 48271) % 2147483647) % nombre;
  const composer = () => Array.from({ length: 1 + tirer(5) }, () => BLOCS[tirer(BLOCS.length)]).join("\n\n");
  for (let i = 0; i < 400; i++) comparer(composer(), composer());
});
