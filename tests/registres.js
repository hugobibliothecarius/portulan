// Vérifie la lecture des fichiers internes : absents, vides ou illisibles.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lireRegistre } from "../src/main/registres.js";

function preparer(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  return { dossier, chemin: join(dossier, "creations.json"), journal: t.mock.method(console, "error", () => {}).mock };
}

test("un fichier absent est vide, sans erreur ni nouveau fichier", (t) => {
  const { dossier, chemin, journal } = preparer(t);
  assert.deepEqual(lireRegistre(chemin), {});
  assert.deepEqual(readdirSync(dossier), []);
  assert.equal(journal.callCount(), 0);
});

test("un fichier lisible est lu et demeure en place", (t) => {
  const { dossier, chemin, journal } = preparer(t);
  for (const [texte, attendu] of [['{"a":1}', { a: 1 }], ["[1]", [1]], ["null", {}]]) {
    writeFileSync(chemin, texte);
    assert.deepEqual(lireRegistre(chemin), attendu);
  }
  assert.deepEqual(readdirSync(dossier), ["creations.json"]);
  assert.equal(journal.callCount(), 0);
});

test("un fichier abîmé est conservé à côté, et l'erreur est notée une seule fois", (t) => {
  const { dossier, chemin, journal } = preparer(t);
  writeFileSync(chemin, 'Compte rendu"');
  assert.deepEqual(lireRegistre(chemin), {});
  assert.deepEqual(lireRegistre(chemin), {}, "deuxième lecture");
  const [copie, ...autres] = readdirSync(dossier);
  assert.deepEqual(autres, []);
  assert.match(copie, /^creations\.json\.illisible-\d+$/);
  assert.equal(readFileSync(join(dossier, copie), "utf8"), 'Compte rendu"');
  assert.equal(journal.callCount(), 1);
  assert.match(journal.calls[0].arguments[0], new RegExp(copie));
  assert.doesNotMatch(journal.calls[0].arguments.join(" "), /Compte rendu/, "le journal ne cite pas le contenu");
});

test("un fichier que le système ne laisse pas lire demeure en place, et l'erreur est transmise", (t) => {
  const { dossier, chemin, journal } = preparer(t);
  mkdirSync(chemin); // sa lecture échoue, comme un accès refusé
  assert.throws(() => lireRegistre(chemin), { code: "EISDIR" });
  assert.deepEqual(readdirSync(dossier), ["creations.json"]);
  assert.equal(journal.callCount(), 0);
});
