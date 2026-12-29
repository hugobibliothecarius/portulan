// Vérifie l'affichage d'une priorité et d'une échéance que l'application ne connaît pas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decrirePriorite, nommerPriorite } from "../src/renderer/priorites.js";
import { evaluer, preparerProjets } from "../src/shared/tableau.js";

const aujourdhui = "2026-12-22";
const PROJETS = [
  { nom: "Budget", suivi: { echeance: "2026-12-21", priorite: 1 } },
  { nom: "Numérisation", suivi: { echeance: "2027-01-15", priorite: 3 } },
  { nom: "Écriture", suivi: {} },
];

test("une priorité et une échéance inconnues sont affichées telles quelles, et ne donnent aucun retard", () => {
  const projet = { nom: "Site", suivi: { etat: "Suspendu", echeance: "15 février", priorite: "7" } };
  assert.deepEqual(evaluer(projet, aujourdhui), { etat: "Suspendu", delai: "" });
  assert.deepEqual([nommerPriorite("7"), nommerPriorite("Haute"), nommerPriorite("0"), nommerPriorite(2)], ["7", "Haute", "0", "2 Interne"]);
  assert.deepEqual([decrirePriorite("7"), decrirePriorite("Haute")], [undefined, undefined]);
  const choix = { portee: "tous", nom: "Alice", colonne: "priorite", croissant: true, aujourdhui };
  assert.deepEqual(preparerProjets([projet, ...PROJETS], { ...choix, filtre: "" }).map(({ nom }) => nom), ["Budget", "Numérisation", "Site", "Écriture"]);
  assert.deepEqual(preparerProjets([projet, ...PROJETS], { ...choix, filtre: "priorité:7" }).map(({ nom }) => nom), ["Site"]);
});
