// Vérifie le dossier qui reçoit les documents d'une note dans un autre logiciel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { situerDocuments } from "../src/shared/noms-dossiers.js";

test("Un mandat, une idée ou un contact a son dossier, archivé ou non", () => {
  assert.deepEqual(situerDocuments("Idées/Carte (2)/Carte"), { domaine: "Idées", nom: "Carte (2)" });
  assert.deepEqual(situerDocuments("Mandats/Archives/Formation/Formation"), { domaine: "Mandats/Archives", nom: "Formation" });
  assert.deepEqual(situerDocuments("Contacts/Archives (2)/Archives"), { domaine: "Contacts", nom: "Archives (2)" });
});

test("Les documents des autres notes vont dans un dossier commun", () => {
  assert.deepEqual(situerDocuments("Journal/2026/2026-12/Rencontre"), { domaine: "Journal/2026/2026-12" });
  for (const fichier of ["Ressources/Protocole", "Ressources/Archives/Protocole"]) assert.deepEqual(situerDocuments(fichier), { domaine: "Ressources" });
  assert.deepEqual(situerDocuments("Rencontre du groupe"), { domaine: "" });
  assert.deepEqual(situerDocuments("Idées/Carte"), { domaine: "Idées" }); // ajoutée par un autre logiciel, pas encore classée
});
