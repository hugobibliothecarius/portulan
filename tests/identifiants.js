// Vérifie les identifiants des notes.
import { test } from "node:test";
import assert from "node:assert/strict";
import { inscrireNote, lireDocument, nommerDocument, trouverIdentifiant } from "../src/server/identifiants.js";

const identifiants = {};
const plan = inscrireNote(identifiants, "atelier", "plan");
const autre = inscrireNote(identifiants, "budget", "plan");

test("une note est trouvée dans son projet, sans égard aux majuscules ni à la forme des accents", () => {
  assert.equal(trouverIdentifiant(identifiants, "atelier", "Plan"), plan);
  assert.equal(trouverIdentifiant(identifiants, "budget", "plan"), autre);
  assert.equal(trouverIdentifiant(identifiants, "atelier", "idées"), null);
});

test("un nom de document inconnu ou d'un autre projet est refusé", () => {
  assert.equal(lireDocument(identifiants, nommerDocument(identifiants, plan)), plan);
  for (const document of ["atelier/plan", `budget/${plan}`, `atelier/${plan}/x`, "atelier/toString", "atelier", ""]) {
    assert.equal(lireDocument(identifiants, document), null, document);
  }
});
