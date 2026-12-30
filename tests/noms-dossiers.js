// Vérifie le dossier qui reçoit les documents d'une note dans un autre logiciel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SORTES } from "../src/shared/espace.js";
import { situerDocuments as situer } from "../src/shared/noms-dossiers.js";

const DOSSIERS = { ...Object.fromEntries(SORTES.map((sorte) => [sorte, sorte])), "espace-0a1b2c3d": "Fournisseurs" };
const situerDocuments = (fichier) => situer(fichier, DOSSIERS);

test("Un mandat, une idée ou un contact a son dossier, archivé ou non", () => {
  assert.deepEqual(situerDocuments("Idées/Carte (2)/Carte"), { domaine: "Idées", nom: "Carte (2)" });
  assert.deepEqual(situerDocuments("Mandats/Archives/Formation/Formation"), { domaine: "Mandats/Archives", nom: "Formation" });
  assert.deepEqual(situerDocuments("Contacts/Archives (2)/Archives"), { domaine: "Contacts", nom: "Archives (2)" });
});

test("Les documents des autres notes vont dans un dossier commun", () => {
  assert.deepEqual(situerDocuments("Journal/2026/2026-12/Rencontre"), { domaine: "Journal/2026/2026-12" });
  for (const fichier of ["Ressources/Protocole", "Ressources/Archives/Protocole"]) assert.deepEqual(situerDocuments(fichier), { domaine: "Ressources" });
  assert.deepEqual(situerDocuments("Fournisseurs/Archives/Papeterie"), { domaine: "Fournisseurs" });
  assert.deepEqual(situerDocuments("Rencontre du groupe"), { domaine: "" });
  assert.deepEqual(situerDocuments("Idées/Carte"), { domaine: "Idées" }); // ajoutée par un autre logiciel, pas encore classée
});
