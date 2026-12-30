// Vérifie l'avertissement à la fermeture de l'application pendant une importation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { creerRetenue } from "../src/main/fermeture.js";

// reponses : celles de la personne, dans l'ordre.
function preparer({ estEnCours = true, reponses = [] } = {}) {
  const suivi = { estEnCours, questions: 0, fermetures: 0 };
  const retenir = creerRetenue({ estEnCours: () => suivi.estEnCours, demander: async () => reponses[suivi.questions++], quitter: () => { suivi.fermetures += 1; } });
  return { suivi, retenir };
}
const repondre = () => new Promise((suite) => { setImmediate(suite); });

test("sans importation, l'application se ferme sans question", () => {
  const { suivi, retenir } = preparer({ estEnCours: false });
  assert.deepEqual([retenir(), suivi.questions], [false, 0]);
});

test("pendant une importation, « Poursuivre » conserve l'application ouverte, et la prochaine fermeture pose de nouveau la question", async () => {
  const { suivi, retenir } = preparer({ reponses: [false, false] });
  assert.deepEqual([retenir(), retenir(), suivi.questions], [true, true, 1], "une seule question à la fois");
  await repondre();
  assert.deepEqual([retenir(), suivi.questions, suivi.fermetures], [true, 2, 0]);
});

test("pendant une importation, « Fermer » ferme l'application, même si l'importation continue", async () => {
  const { suivi, retenir } = preparer({ reponses: [true] });
  assert.equal(retenir(), true);
  await repondre();
  assert.deepEqual([suivi.fermetures, retenir(), suivi.questions], [1, false, 1]);
});

test("une importation qui se termine pendant la question ne ferme pas l'application", async () => {
  const { suivi, retenir } = preparer({ reponses: [false] });
  retenir();
  suivi.estEnCours = false;
  assert.equal(retenir(), true, "la question attend encore");
  await repondre();
  assert.deepEqual([retenir(), suivi.fermetures], [false, 0]);
});
