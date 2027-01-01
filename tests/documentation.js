// Vérifie que chaque page de la documentation existe en anglais et en français, et mène à la même page dans l'autre langue.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { posix } from "node:path";

const RACINE = new URL("../", import.meta.url);
const SEULE = "AGENTS.md"; // destiné aux agents IA, en français seulement
const lister = (dossier) => readdirSync(new URL(dossier, RACINE)).filter((nom) => nom.endsWith(".md") && nom !== SEULE).map((nom) => dossier + nom);
const anglaises = [...lister("./"), ...lister("docs/")].map(posix.normalize);
const francaises = lister("docs/fr/");

// Lit l'adresse du sélecteur, un lien Markdown ou, dans un README, un lien HTML centré. Rend null s'il est absent des premières lignes ou n'a pas la forme prévue.
function lireAutre(page, langue) {
  const lien = (nom) => `(?:\\[${nom}\\]\\((?<md>[^)]+)\\)|<a href="(?<html>[^"]+)">${nom}</a>)`;
  const forme = langue === "en" ? `English \\| ${lien("Français")}` : `${lien("English")} \\| Français`;
  const debut = readFileSync(new URL(page, RACINE), "utf8").split("\n").slice(0, 10);
  const trouve = debut.map((ligne) => ligne.match(new RegExp(`^(?:<p align="center">)?${forme}(?:</p>)?$`))).find(Boolean);
  return trouve ? posix.join(posix.dirname(page), trouve.groups.md ?? trouve.groups.html) : null;
}

for (const [pages, autres, langue, retour] of [[anglaises, francaises, "en", "fr"], [francaises, anglaises, "fr", "en"]]) {
  for (const page of pages) test(`sélecteur de langue : ${page}`, () => {
    const autre = lireAutre(page, langue);
    assert.ok(autres.includes(autre), `le sélecteur est absent ou mène à une page inexistante : ${autre}`);
    assert.equal(lireAutre(autre, retour), page, "l'autre page doit mener à celle-ci");
  });
}
