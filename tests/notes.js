// Vérifie les règles de nom d'une note.
import { test } from "node:test";
import assert from "node:assert/strict";
import { choisirTitre, estCheminValide, verifierNouveauNom } from "../src/shared/notes.js";

test("un chemin reste dans le dossier du projet, sur tous les systèmes", () => {
  for (const chemin of ["atelier/plan", "atelier/notes/Idées d'été", "budget/2027", "atelier/Plan #2"]) {
    assert.equal(estCheminValide(chemin), true, chemin);
  }
  for (const chemin of ["plan", "atelier/", "atelier/../plan", "atelier/..\\..\\plan", "/atelier/plan", "atelier/C:plan", "atelier/plan."]) {
    assert.equal(estCheminValide(chemin), false, chemin);
  }
});

test("une nouvelle note a un nom accepté et libre", () => {
  assert.equal(verifierNouveauNom("2026-12-22 Rencontre", ["Plan"]), "");
  assert.equal(verifierNouveauNom("", []), "Le titre est vide.");
  assert.equal(verifierNouveauNom("plan", ["Plan"]), "Une note a déjà ce titre.");
  assert.equal(verifierNouveauNom("E\u0301te\u0301", ["Été"]), "Une note a déjà ce titre.", "accents décomposés de macOS");
  assert.equal(verifierNouveauNom("é".repeat(101), []), "Ce titre est trop long.");
  for (const nom of ["notes/plan", "Quoi ?", ".cache", "Plan #2", "Plan [final]"]) assert.match(verifierNouveauNom(nom, []), /^Un titre ne peut pas/, nom);
  assert.equal(verifierNouveauNom("", [], "nom"), "Le nom est vide.", "fiche de Contacts");
});

test("un titre déjà pris reçoit la date, puis un numéro", () => {
  assert.equal(choisirTitre("Rencontre", "2027-01-08", ["Bilan"]), "Rencontre");
  assert.equal(choisirTitre("Rencontre", "2027-01-08", ["rencontre"]), "Rencontre 2027-01-08");
  assert.equal(choisirTitre("Rencontre", "2027-01-08", ["Rencontre", "Rencontre 2027-01-08"]), "Rencontre 2027-01-08 2");
});
