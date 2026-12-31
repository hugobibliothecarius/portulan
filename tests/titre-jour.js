// Vérifie le titre affiché d'une note du jour : « Carnet de bord — 27 déc. », alors que son fichier conserve la date.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decrire, partagerMois } from "../src/renderer/journal-liste.js";
import { classerNotes } from "../src/shared/note.js";
import { retenirSupprimees, reunirSupprimees } from "../src/shared/suppressions-liste.js";
import { reglerFormatDate } from "../src/shared/tableau.js";
import { decrireTitre, nommerTitre, nommerTitreComplet, nommerType } from "../src/shared/types.js";

const JOUR = { nom: "Journal/2026-12-27", type: "" };

test("seule une note du jour a le titre « Carnet de bord », sans année", () => {
  assert.equal(nommerTitre(JOUR), "Carnet de bord — 27 déc.");
  assert.equal(nommerTitre({ nom: "Journal/2025-01-01" }), "Carnet de bord — 1er janv.");
  assert.deepEqual([JOUR, { nom: "Journal/2025-12-27" }].map((note) => decrireTitre(note).precision), ["2026", "2025"]);
  assert.equal(nommerTitreComplet(JOUR), "Carnet de bord — 27 déc. (2026)");
  assert.equal(decrireTitre(JOUR).fin, "2026-12-27");
  const autres = [{ nom: "Journal/2026-12-27", type: "rencontre" }, { nom: "Journal/2026-12-27 Bilan" }, { nom: "2026-12-27" }, { nom: "Idées/2026-12-27" }, { nom: "Journal/Comité" }];
  assert.deepEqual(autres.map(nommerTitre), ["2026-12-27", "2026-12-27 Bilan", "2026-12-27", "2026-12-27", "Comité"]);
  assert.deepEqual(autres.map(nommerTitreComplet), autres.map(nommerTitre));
});

test("une note du jour a le type « Carnet de bord », sans propriété", () => {
  assert.equal(nommerType("2026-12-27", ""), "Carnet de bord");
  assert.equal(nommerType("2026-12-27", "journal"), "Carnet de bord", "propriété écrite par un autre logiciel");
});

test("triées par nom, les notes du jour suivent leur date et non le texte affiché", () => {
  const notes = ["2026-02-10", "2026-01-30", "2026-03-02"].map((nom) => decrire({ id: nom, nom: `Journal/${nom}`, date: nom, motsCles: [], projets: [] }));
  const [{ notes: triees }] = partagerMois(notes, { annee: "2026", colonne: "nom", croissant: true, filtre: "", ouverts: {} }, "2026-12-27");
  assert.deepEqual(triees.map(({ id }) => id), ["2026-01-30", "2026-02-10", "2026-03-02"]);
});

test("un lien se trouve par le titre affiché ou par la date, et désigne le fichier", () => {
  const projets = [{ id: "Hors projets", nom: "Journal", notes: [JOUR, { nom: "Journal/2025-12-27" }, { nom: "Journal/Comité" }] }];
  for (const cherche of ["carnet de bord", "27 déc", "2026-12-27"]) {
    const [{ notes }] = classerNotes(projets, { projet: "", note: "", cherche });
    assert.ok(notes.some(({ nom, precision }) => nom === JOUR.nom && precision === "2026"), cherche);
  }
});

test("la corbeille nomme la note avec son année, et la trouve par sa date", () => {
  const notes = reunirSupprimees({ nom: "Alice Martin" }, [{ id: "1", ...JOUR, date: "2026-12-27T15:00:00.000Z" }]);
  assert.deepEqual(notes.map(({ titre, type }) => [titre, type]), [["Carnet de bord — 27 déc. (2026)", "Carnet de bord"]]);
  for (const filtre of ["2026-12-27", "carnet de bord"]) assert.equal(retenirSupprimees(notes, filtre).length, 1, filtre);
});

test("le titre d'une note du jour est le même, quel que soit le format des dates", (t) => {
  t.after(() => reglerFormatDate());
  for (const cle of ["long", "chiffres"]) {
    reglerFormatDate(cle);
    assert.equal(nommerTitreComplet(JOUR), "Carnet de bord — 27 déc. (2026)");
  }
});
