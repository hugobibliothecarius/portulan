// Vérifie la définition des espaces fournis : ce que les registres contiennent ne change pas, et le dossier ou le nom affiché peut être différent de la sorte.
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { ouvrirDossiers } from "../src/server/dossiers.js";
import { estSynchronisable } from "../src/shared/choix-synchronisation.js";
import { employerEspaces, FOURNIS, IDEES, JOURNAL, lireSortePage, nommerNature, nommerSorte, PROJETS, RESSOURCES, SORTES, trouverPage, trouverSorte, trouverType } from "../src/shared/espace.js";
import { listerTypes } from "../src/shared/niveaux.js";
import { AVEC_DOSSIER, situerDocuments } from "../src/shared/noms-dossiers.js";
import { completerNiveaux } from "../src/shared/visibilite.js";

test("les clés et les sortes déjà écrites dans les registres ne changent pas", () => {
  assert.deepEqual(FOURNIS.map(({ cle, sorte }) => [cle, sorte]), [["journal", "Journal"], ["projets", "Projets"], ["mandats", "Mandats"], ["ressources", "Ressources"], ["idees", "Idées"], ["contacts", "Contacts"]]);
  assert.deepEqual(SORTES, ["Journal", "Mandats", "Ressources", "Idées", "Contacts"]);
  assert.deepEqual(FOURNIS.map(({ cle }) => cle).filter(estSynchronisable), ["journal", "mandats", "ressources", "idees", "contacts"]);
  assert.deepEqual(FOURNIS.map(({ cle }) => trouverSorte(cle)), ["Journal", undefined, undefined, "Ressources", "Idées", "Contacts"]);
  assert.deepEqual(AVEC_DOSSIER, ["Mandats", "Idées", "Contacts"]);
  assert.deepEqual(listerTypes().map(([type]) => type).sort(), Object.keys(completerNiveaux()).sort()); // chaque espace a un niveau d'accès
  assert.deepEqual(["Mandats", "Projets", "Idées"].map(trouverType), [undefined, undefined, "idees"]);
});

test("chaque sorte de notes a sa page, et celle des projets n'est pas une sorte", () => {
  for (const sorte of SORTES) assert.equal(lireSortePage({ pathname: `/src/renderer/${trouverPage(sorte)}`, search: "" }), sorte);
  assert.equal(lireSortePage({ pathname: `/src/renderer/${trouverPage(PROJETS)}`, search: "" }), undefined);
});

test("un espace peut avoir un nom et un dossier différents de sa sorte", (t) => {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  const conserves = structuredClone(FOURNIS);
  t.after(() => {
    FOURNIS.forEach((domaine, rang) => Object.assign(domaine, conserves[rang]));
    employerEspaces();
    rmSync(racine, { recursive: true, force: true });
  });
  const autres = { [JOURNAL]: "Diary", [PROJETS]: "Projects", Mandats: "Areas", [RESSOURCES]: "Resources", [IDEES]: "Ideas" };
  for (const domaine of FOURNIS) domaine.nom = domaine.dossier = autres[domaine.sorte] ?? domaine.dossier;
  employerEspaces();
  assert.equal(nommerSorte(IDEES), "Ideas");
  assert.equal(nommerNature(IDEES), "Idée");

  const [textes, bases] = ["textes", "bases"].map((nom) => join(racine, nom));
  for (const dossier of [textes, bases]) mkdirSync(dossier);
  const liste = { projets: [{ id: "guide", nom: "Guide", notes: [] }], mandats: [{ id: "orale", nom: "Orale", sorte: "mandat", notes: [] }] };
  const ouvrir = () => ouvrirDossiers({ textes, bases, liste });
  const dossiers = ouvrir();
  assert.equal(dossiers.lireDossier("guide"), "Projects/Guide");
  assert.equal(dossiers.lireDossier("orale"), "Areas/Orale");
  dossiers.ecrire("Hors projets/Journal/2027-01-08", "Texte\n");
  dossiers.ecrire("Hors projets/Ressources/Aide", "---\narchive: true\n---\n");
  dossiers.suivre(liste);
  dossiers.ecrire("Hors projets/Idées/Carte", "[Aide](../Ressources/Aide.md)\n");
  for (const fichier of ["Ideas/Carte/Carte", "Diary/2027/2027-01/2027-01-08", "Resources/Archives/Aide"]) assert.ok(existsSync(join(textes, `${fichier}.md`)), fichier);
  assert.equal(readFileSync(join(textes, "Ideas/Carte/Carte.md"), "utf8"), "[Aide](../../Resources/Archives/Aide.md)\n");
  assert.equal(dossiers.lire("Hors projets/Idées/Carte"), "[Aide](../Ressources/Aide.md)\n");

  writeFileSync(join(textes, "Ideas", "Balado.md"), ""); // ajoutée par un autre logiciel
  assert.deepEqual(ouvrir().lister(IDEES).sort(), ["Idées/Balado", "Idées/Carte"]);
  assert.deepEqual(situerDocuments("Ideas/Carte/Carte", { [IDEES]: "Ideas" }), { domaine: "Ideas", nom: "Carte" });
  assert.deepEqual(situerDocuments("Resources/Archives/Aide", { [RESSOURCES]: "Resources" }), { domaine: "Resources" });
});
