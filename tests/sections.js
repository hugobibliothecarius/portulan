// Vérifie que toutes les sortes de notes ont les sections communes, dans le même ordre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SORTES } from "../src/shared/espace.js";
import { SECTIONS } from "../src/shared/note.js";
import { COMMUNES, listerSections, listerTitres, ORDRE, PROJET, PROPRES } from "../src/shared/sections.js";

const TOUTES = [PROJET, ...SORTES];

test("chaque sorte de note a ses sections, communes et propres, et aucune autre", () => {
  assert.deepEqual(Object.keys(PROPRES).sort(), TOUTES.toSorted());
  for (const sorte of TOUTES) assert.deepEqual(listerSections(sorte).sort(), [...COMMUNES, ...PROPRES[sorte]].sort(), sorte);
});

test("les sections de deux sortes de notes suivent le même ordre", () => {
  assert.equal(new Set(ORDRE).size, ORDRE.length);
  for (const sorte of TOUTES) {
    for (const autre of TOUTES) {
      const [a, b] = [[sorte, autre], [autre, sorte]].map(([une, deux]) => listerSections(une).filter((nom) => listerSections(deux).includes(nom)));
      assert.deepEqual(a, b, `${sorte} et ${autre}`);
    }
  }
});

test("l'ordre est celui de la colonne", () => {
  assert.deepEqual(listerSections(PROJET), ["description", "mots-cles", "objectifs", "jalons", "ressources", "emplacements", "responsable", "participants"]);
  assert.deepEqual(listerSections("Contacts"), ["description", "personnes", "projets", "journal", "mots-cles", "emplacements", "responsable", "participants"]);
  assert.deepEqual(listerSections("Idées"), ["description", "mots-cles", "ressources", "emplacements", "responsable", "participants"]);
});

test("une note de Journal, un mandat et une idée ont leurs ressources, et un contact ou une ressource n'en a pas", () => {
  assert.deepEqual(TOUTES.map((sorte) => [sorte, listerTitres(sorte)]), [
    [PROJET, ["Objectifs", "Jalons", "Ressources"]], ["Journal", ["Ressources"]], ["Mandats", ["Ressources"]], ["Ressources", []], ["Idées", ["Ressources"]], ["Contacts", []],
  ]);
  for (const sorte of TOUTES) assert.ok(listerTitres(sorte).every((titre) => SECTIONS.includes(titre)));
});

test("une ressource dit à quoi elle est associée, et une note contenue dans un projet ou un mandat aussi", () => {
  assert.ok(listerSections("Ressources").includes("association"));
  for (const sorte of [PROJET, "Mandats"]) {
    assert.ok(!listerSections(sorte).includes("association"), sorte);
    assert.equal(listerSections(sorte, true)[1], "association", sorte);
  }
  assert.ok(!listerSections("Mandats", true).includes("projets"), "les projets d'un mandat sont dans sa propre page");
});
