import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { adresserActivite, adresserProjet, adresserReglages, adresserSection, REGLAGES, REGLAGES_EQUIPE } from "../src/shared/adresses.js";
import { adresserAutreSection, adresserEspaceRegle, choisirSection, lireEspace, lireSection } from "../src/renderer/section-affichee.js";

const lireRecherche = (adresse) => adresse.slice(adresse.indexOf("?"));
const listerCles = (page) => [...readFileSync(new URL(`../src/renderer/${page}`, import.meta.url), "utf8").matchAll(/<section[^>]* data-section="([^"]+)"/g)].map(([, cle]) => cle);

test("L'adresse donne la section, et un avis d'erreur mène à celle de l'activité", () => {
  assert.equal(lireSection(""), undefined);
  assert.equal(lireSection(lireRecherche(adresserSection(REGLAGES, "raccourcis"))), "raccourcis");
  for (const type of ["synchronisation", "sauvegarde"]) assert.ok(listerCles(REGLAGES).includes(lireSection(lireRecherche(adresserActivite(type)))), type);
  assert.equal(lireSection(lireRecherche(adresserReglages(adresserProjet("budget"), "historique"))), "historique");
});
test("Une autre section conserve la note affichée, mais non l'activité demandée", () => {
  assert.equal(adresserAutreSection("?id=budget&note=n1&reglages=oui", "acces"), "?id=budget&note=n1&reglages=oui&section=acces");
  assert.equal(adresserAutreSection("?section=sauvegarde&activite=sauvegarde", "apparence"), "?section=apparence");
});
test("Un espace a sa propre adresse, dans la section « Espaces », et le menu revient à la liste", () => {
  const adresse = adresserEspaceRegle("projets");
  assert.deepEqual([lireSection(adresse), lireEspace(adresse)], ["espaces", "projets"]);
  assert.ok(listerCles(REGLAGES_EQUIPE).includes("espaces"));
  assert.equal(lireEspace("?section=espaces"), undefined);
  assert.equal(adresserAutreSection(adresse, "espaces"), "?section=espaces");
});
test("Une section absente est remplacée par la première", () => {
  assert.equal(choisirSection(["acces", "historique"], "historique"), "historique");
  assert.equal(choisirSection(["acces", "historique"], "zone-dangereuse"), "acces");
  assert.equal(choisirSection(["acces", "historique"], undefined), "acces");
});
test("Chaque section des pages « Réglages » a une clé différente", () => {
  for (const page of [REGLAGES, REGLAGES_EQUIPE]) {
    const cles = listerCles(page);
    assert.equal(new Set(cles).size, cles.length);
    assert.equal(readFileSync(new URL(`../src/renderer/${page}`, import.meta.url), "utf8").match(/<section(?![^>]*id="absence")/g).length, cles.length, page);
  }
});
