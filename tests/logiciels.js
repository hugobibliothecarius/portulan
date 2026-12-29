// Vérifie la fenêtre « À propos » : chaque dépendance de package.json y est nommée, avec la licence de sa copie installée.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { estPermise } from "../src/shared/liens.js";
import { lireAPropos, LOGICIELS } from "../src/main/logiciels.js";

const lire = (chemin) => JSON.parse(readFileSync(new URL(`../${chemin}`, import.meta.url), "utf8"));
const { version, license, dependencies } = lire("package.json");

test("la liste nomme chaque logiciel intégré, et aucun autre", () => {
  // esbuild assemble le code : il n'est pas dans l'application.
  assert.deepEqual(LOGICIELS.flatMap(({ paquets }) => paquets).sort(), [...Object.keys(dependencies), "electron"].sort());
});

test("chaque licence est celle du paquet installé", () => {
  for (const { nom, licence, paquets } of LOGICIELS) {
    for (const paquet of paquets) assert.equal(lire(`node_modules/${paquet}/package.json`).license, licence, `${nom} : ${paquet}`);
  }
});

// L'adresse suit celle du paquet installé, qui peut avoir une autre forme : « github:eemeli/yaml » ou « git+https://… ».
test("chaque logiciel a l'adresse de son code", () => {
  for (const { nom, adresse, paquets } of LOGICIELS) {
    assert.ok(estPermise(adresse) && adresse.startsWith("https://"), nom);
    if (paquets.length === 0) continue;
    const { repository } = lire(`node_modules/${paquets[0]}/package.json`);
    const [hote, compte] = (repository.url ?? repository).replace("github:", "https://github.com/").replace("git+", "").split("/").slice(2);
    assert.equal(adresse.split("/").slice(2, 4).join("/"), `${hote}/${compte}`, nom);
  }
});

test("les versions sont celles de package.json, et le système est nommé", () => {
  const lu = lireAPropos({ plateforme: "darwin", architecture: "arm64" });
  assert.deepEqual([lu.version, lu.licence, lu.systeme, lu.architecture], [version, license, "macOS", "ARM64"]);
  assert.equal(lu.logiciels.find(({ nom }) => nom === "Yjs").version, dependencies.yjs);
});

// Un logiciel copié dans le code n'a pas de dossier dans node_modules : ses avis sont dans LICENCES-TIERS.txt, installé avec l'application.
test("les logiciels copiés dans le code ont leur licence dans l'application", () => {
  const textes = readFileSync(new URL("../LICENCES-TIERS.txt", import.meta.url), "utf8");
  for (const { nom, version, auteur } of LOGICIELS.filter(({ paquets }) => paquets.length === 0)) {
    assert.ok(textes.includes(`${nom} ${version}`) && textes.includes(auteur), nom);
  }
});
