// Vérifie l'activité des notes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lireEtat, lireEtatCommentaires, noterCommentaire, noterLecture, noterModification, oublierNote } from "../src/server/activite.js";

const creer = () => ({ modifications: {}, lectures: {} });

test("le nouveau texte dépend des lectures de chaque personne", () => {
  const activite = creer();
  const estNouveau = (personne) => lireEtat(activite, personne, "a1").nouveau;
  assert.deepEqual(lireEtat(activite, "alice", "a1"), { modification: null, nouveau: false }, "note jamais modifiée");
  noterModification(activite, "alice", "a1", "2026-12-22T10:00:00.000Z", ["alice", "chloe"]);
  assert.deepEqual(["alice", "benoit", "chloe"].map(estNouveau), [false, true, false], "Chloé avait la note ouverte");

  noterLecture(activite, "benoit", "a1", "2026-12-22T11:00:00.000Z");
  assert.equal(estNouveau("benoit"), false, "lue");
  noterModification(activite, "alice", "a1", "2026-12-22T12:00:00.000Z", ["alice"]);
  assert.equal(estNouveau("benoit"), true, "modifiée depuis la lecture");
});

test("un texte envoyé par une copie ne masque pas le texte des autres", () => {
  const activite = creer();
  const estNouveau = (personne) => lireEtat(activite, personne, "a1").nouveau;
  noterModification(activite, "alice", "a1", "2026-12-22T10:00:00.000Z", []);
  assert.equal(estNouveau("alice"), false, "Alice connaît son texte");
  noterModification(activite, "benoit", "a1", "2026-12-22T11:00:00.000Z", []);
  assert.equal(estNouveau("benoit"), true, "Benoît n'a pas lu le texte d'Alice");
});

test("un commentaire est nouveau pour les autres, sans changer la date de mise à jour", () => {
  const activite = creer(); // sans « commentaires », comme celle d'une version antérieure
  const estNouveau = (personne) => lireEtatCommentaires(activite, personne, "a1").nouveau;
  assert.equal(lireEtatCommentaires(activite, "alice", "a1"), null, "aucun commentaire");
  noterModification(activite, "alice", "a1", "2026-12-22T10:00:00.000Z", ["benoit"]);
  noterCommentaire(activite, "benoit", "a1", "2026-12-22T11:00:00.000Z", ["benoit", "chloe"]);
  assert.deepEqual(["alice", "benoit", "chloe"].map(estNouveau), [true, false, false], "Chloé avait la note ouverte");
  assert.deepEqual(lireEtat(activite, "alice", "a1"), { modification: { personne: "alice", date: "2026-12-22T10:00:00.000Z" }, nouveau: false });

  noterModification(activite, "alice", "a1", "2026-12-22T12:00:00.000Z", []);
  assert.equal(estNouveau("alice"), true, "un texte envoyé par une copie ne masque pas le commentaire");
  noterLecture(activite, "alice", "a1", "2026-12-22T13:00:00.000Z");
  assert.equal(estNouveau("alice"), false, "lu");
  oublierNote(activite, "a1");
  assert.equal(lireEtatCommentaires(activite, "alice", "a1"), null);
});
