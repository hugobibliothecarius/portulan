import assert from "node:assert/strict";
import test from "node:test";
import { ajouterJours, ajouterMois, deplacer, listerSemaines } from "../src/renderer/mois.js";

test("passe d'un mois ou d'une année à l'autre", () => {
  assert.equal(ajouterJours("2026-12-31", 1), "2027-01-01");
  assert.equal(ajouterJours("2028-03-01", -1), "2028-02-29");
  assert.equal(ajouterMois("2027-01-31", 1), "2027-02-28");
  assert.equal(ajouterMois("2027-01-15", -1), "2026-12-15");
  assert.equal(ajouterMois("2028-02-29", 12), "2029-02-28");
});

test("liste les semaines d'un mois, du dimanche au samedi", () => {
  const semaines = listerSemaines("2026-12-27");
  assert.equal(semaines.length, 5);
  assert.deepEqual([semaines[0][0], semaines[0][2], semaines[4][6]], ["2026-11-29", "2026-12-01", "2027-01-02"]);
  assert.equal(listerSemaines("2026-02-10").length, 4); // du dimanche 1er au samedi 28
  assert.equal(listerSemaines("2026-08-10").length, 6);
});

test("déplace la date avec le clavier", () => {
  assert.equal(deplacer("2026-12-30", "ArrowRight"), "2026-12-31");
  assert.equal(deplacer("2026-12-30", "ArrowDown"), "2027-01-06");
  assert.equal(deplacer("2026-12-30", "Home"), "2026-12-27");
  assert.equal(deplacer("2026-12-30", "End"), "2027-01-02");
  assert.equal(deplacer("2026-12-30", "PageDown"), "2027-01-30");
  assert.equal(deplacer("2026-12-30", "PageUp", true), "2025-12-30");
  assert.equal(deplacer("2026-12-30", "a"), undefined);
});
