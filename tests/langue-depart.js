// Vérifie la langue de l'application au lancement : l'anglais à la première ouverture, puis le choix de la personne.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { situerRegistre } from "../src/server/fichiers-internes.js";
import { trouverLangue } from "../src/main/langue-depart.js";

const FRANCAIS = ["fr-CA", "en-CA"];
const GROUPE = { alice: { affiche: "ws://127.0.0.1:1", serveurs: [{ adresse: "ws://127.0.0.1:1" }] } };

function preparer(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  mkdirSync(join(donnees, "registres"));
  return { donnees, ecrire: (nom, contenu) => writeFileSync(situerRegistre(donnees, nom), typeof contenu === "string" ? contenu : JSON.stringify(contenu)) };
}

test("la première ouverture est en anglais, quelle que soit la langue du système", (t) => {
  const { donnees, ecrire } = preparer(t);
  for (const preferees of [FRANCAIS, ["en-CA"], ["de-DE"], []]) assert.equal(trouverLangue({ donnees, preferees }), "en");
  ecrire("reglages", { theme: "sombre" });
  ecrire("serveurs", { alice: { serveurs: [] } }); // la personne a quitté son dernier groupe
  assert.equal(trouverLangue({ donnees, preferees: FRANCAIS }), "en");
});

test("la langue choisie prévaut, avec ou sans groupe", (t) => {
  const { donnees, ecrire } = preparer(t);
  ecrire("reglages", { langue: "fr" });
  assert.equal(trouverLangue({ donnees, preferees: ["en-CA"] }), "fr");
  ecrire("reglages", { langue: "en" });
  ecrire("serveurs", GROUPE);
  assert.equal(trouverLangue({ donnees, preferees: FRANCAIS }), "en");
});

test("un groupe ouvert avec une version précédente ne change pas de langue", (t) => {
  const { donnees, ecrire } = preparer(t);
  ecrire("serveurs", GROUPE);
  assert.equal(trouverLangue({ donnees, preferees: FRANCAIS }), "fr");
  assert.equal(trouverLangue({ donnees, preferees: ["de-DE"] }), "en");
  ecrire("reglages", { langue: "de" });
  assert.equal(trouverLangue({ donnees, preferees: FRANCAIS }), "fr");
  ecrire("serveurs", "{"); // un fichier abîmé n'arrête pas le lancement ici
  assert.equal(trouverLangue({ donnees, preferees: FRANCAIS }), "en");
  assert.equal(trouverLangue({ donnees, preferees: FRANCAIS, estConfigure: true }), "fr");
});
