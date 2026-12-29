// Vérifie la réunion de deux notes et la copie de la note retirée.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { conserverCopie, reunir, reunirProjet, suivreFusions } from "../src/server/fusions.js";

test("le texte est ajouté à la fin, sans son entête", () => {
  assert.equal(reunir("Un\n", "Deux"), "Un\n\nDeux\n");
  assert.equal(reunir("Un\n\n\n", "---\netat: En cours\n---\n\nDeux\n\n---\n\nTrois\n---\n"), "Un\n\nDeux\n\n---\n\nTrois\n---\n");
  assert.equal(reunir("Un", "\nDeux\n---\nTrois\n---\n"), "Un\n\nDeux\n---\nTrois\n---\n", "un filet n'est pas une entête");
  assert.equal(reunir("Un", "---\nDeux\n---\n\nTrois\n"), "Un\n\n---\nDeux\n---\n\nTrois\n", "un texte entre deux filets n'est pas une entête");
  assert.equal(reunir("", "Deux"), "Deux\n");
  for (const vide of ["", "\n", "---\netat: En cours\n---\n"]) assert.equal(reunir("Un\n", vide), "Un\n");
});

test("le texte va avant les sections du projet, et ses jalons et ressources rejoignent les leurs", () => {
  const projet = "---\netat: En cours\n---\nTexte.\n\n## Jalons\n\n- [ ] 2027-01-08 Salle\n\n## Documents\n\n- [Plan](Plan.md)\n";
  const note = "---\ndate: 2027-01-08\n---\nSuite.\n\n## Documents\n\n- [Plan](Plan.md)\n- [Atelier](Atelier.md)\n- [Site](https://exemple.org) : utile\n\n## Jalons\n\n- [x] Imprimer (attente : A)\n\n## Fin\n\nFin.\n";
  assert.equal(reunirProjet(projet, note, "Atelier"), "---\netat: En cours\n---\nTexte.\n\nSuite.\n\n## Fin\n\nFin.\n\n"
    + "## Jalons\n\n- [ ] 2027-01-08 Salle\n- [x] Imprimer (attente\u00a0: A)\n\n## Documents\n\n- [Plan](Plan.md)\n- [Site](https://exemple.org) : utile\n");
  assert.equal(reunirProjet("## Jalons\n\n- [ ] Un\n\n## Notes\n\nTexte\n", "Suite", "Atelier"), "## Jalons\n\n- [ ] Un\n\n## Notes\n\nTexte\n\nSuite\n");
  assert.equal(reunirProjet("", "Suite\n\n## Jalons\n\n- [ ] Un\n", "Atelier"), "Suite\n\n## Jalons\n\n- [ ] Un\n");
  assert.equal(reunirProjet("## Jalons\n\n- [ ] Un\n", "Suite", "Atelier"), "Suite\n\n## Jalons\n\n- [ ] Un\n");
  assert.equal(reunirProjet("Texte\n\n## Objectifs\n\n- [ ] Un\n", "Suite\n\n## Objectifs\n\n- [x] Deux\n", "Atelier"), "Texte\n\nSuite\n\n## Objectifs\n\n- [ ] Un\n- [x] Deux\n");
  for (const vide of ["", "---\netat: En cours\n---\n"]) assert.equal(reunirProjet(projet, vide, "Atelier"), projet);
});

test("une note est suivie après plusieurs fusions", () => {
  const fusions = { a: { cible: "b" }, b: { cible: "c" } };
  assert.deepEqual(["a", "b", "c", "toString"].map((id) => suivreFusions(fusions, id)), ["c", "c", "c", "toString"]);
});

test("deux copies du même nom sont conservées", (t) => {
  const corbeille = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(corbeille, { recursive: true }));
  for (const texte of ["Un", "Deux"]) conserverCopie(corbeille, "atelier/Plan", texte);
  const copies = readdirSync(join(corbeille, "atelier"));
  assert.deepEqual(copies.map((nom) => readFileSync(join(corbeille, "atelier", nom), "utf8")).sort(), ["Deux", "Un"]);
});
