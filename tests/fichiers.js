// Vérifie qu'une note affichée par plusieurs pages a un seul lien vers son fichier .md, dans un dossier temporaire et sans serveur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import * as Y from "yjs";
import { relierFichier } from "../src/main/fichier.js";
import { ouvrirFichiers } from "../src/main/fichiers.js";

function preparer(t, modifiable = true) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  const pages = new Set();
  const fichiers = ouvrirFichiers((chemin, surModification) =>
    relierFichier(join(dossier, `${chemin}.md`), join(dossier, "bases", `${chemin}.yjs`), surModification));
  t.after(() => {
    for (const page of pages) fichiers.detacher(page);
    rmSync(dossier, { recursive: true });
  });

  // Joue le rôle d'une page : sa note écrit le fichier après chaque modification reçue ou tapée.
  function ouvrirPage(page, chemin = "note") {
    pages.add(page);
    const note = new Y.Doc();
    const texte = note.getText("contenu");
    const copies = [];
    let ecritures = 0;
    const ecrire = () => {
      ecritures += 1;
      fichiers.ecrire("a", page, texte.toString(), Y.encodeStateAsUpdate(note));
    };
    const appliquer = ({ etat, copie }) => {
      if (copie) copies.push(copie);
      if (etat) Y.applyUpdate(note, etat);
      setImmediate(ecrire); // la page attend une demi-seconde
    };
    fichiers.relier("a", chemin, page, appliquer);
    const relire = () => appliquer(fichiers.ouvrir("a", page, modifiable, Y.encodeStateAsUpdate(note)));
    relire();
    return { taper: (position, ajout) => { texte.insert(position, ajout); ecrire(); }, texte, copies, relire, compter: () => ecritures, lire: () => texte.toString() };
  }
  const chemin = (nom) => join(dossier, `${nom}.md`);
  return { dossier, fichiers, ouvrirPage, chemin, lire: (nom = "note") => readFileSync(chemin(nom), "utf8") };
}

test("deux pages d'une même note échangent leur texte sans le doubler", async (t) => {
  const { ouvrirPage, lire } = preparer(t);
  const premiere = ouvrirPage(1);
  premiere.taper(0, "Un");
  const seconde = ouvrirPage(2);
  await attendre(50);
  assert.equal(seconde.lire(), "Un");
  seconde.taper(2, " deux");
  premiere.taper(0, "Zéro ");
  await attendre(400); // plus que le délai de surveillance du fichier
  for (const texte of [premiere.lire(), seconde.lire(), lire()]) assert.equal(texte, "Zéro Un deux");
  assert.ok(premiere.compter() + seconde.compter() < 15, "les écritures cessent");
});

test("deux textes écrits en même temps sont réunis dans le fichier", async (t) => {
  const { ouvrirPage, lire } = preparer(t);
  const [premiere, seconde] = [ouvrirPage(1), ouvrirPage(2)];
  await attendre(20);
  premiere.texte.insert(0, "A");
  seconde.taper(0, "B");
  premiere.taper(1, "C");
  await attendre(50);
  assert.equal(premiere.lire(), seconde.lire());
  assert.equal(lire(), premiere.lire());
  assert.equal(lire().length, 3);
});

test("une modification d'un autre logiciel arrive une seule fois dans chaque page", async (t) => {
  const { ouvrirPage, chemin, lire } = preparer(t);
  const pages = [ouvrirPage(1), ouvrirPage(2)];
  pages[0].taper(0, "Un\n");
  await attendre(50);
  writeFileSync(chemin("note"), "Un\nExterne\n");
  await attendre(500);
  for (const texte of [...pages.map((page) => page.lire()), lire()]) assert.equal(texte, "Un\nExterne\n");
});

test("en lecture seule, une modification d'un autre logiciel donne une seule copie", async (t) => {
  const { ouvrirPage, chemin, dossier } = preparer(t, false);
  const pages = [ouvrirPage(1), ouvrirPage(2)];
  await attendre(50);
  writeFileSync(chemin("note"), "Externe");
  await attendre(500);
  assert.equal(readdirSync(dossier).filter((nom) => nom.includes("copie")).length, 1);
  assert.deepEqual(pages.map(({ copies }) => copies.length), [1, 1], "chaque page l'annonce");
});

test("un nouveau nom s'applique aux deux pages, et la surveillance cesse avec la dernière", async (t) => {
  const { fichiers, ouvrirPage, chemin, dossier, lire } = preparer(t);
  const [premiere, seconde] = [ouvrirPage(1), ouvrirPage(2)];
  premiere.taper(0, "Un");
  await attendre(50);
  renameSync(chemin("note"), chemin("plan"));
  renameSync(join(dossier, "bases", "note.yjs"), join(dossier, "bases", "plan.yjs"));
  fichiers.relier("a", "plan", 1, () => {});
  premiere.relire();
  assert.deepEqual([fichiers.estReliee("a", 1, "plan"), fichiers.estReliee("a", 2, "plan"), fichiers.estReliee("a", 3)], [true, true, false]);
  seconde.relire();
  seconde.taper(2, " deux");
  assert.equal(lire("plan"), "Un deux");
  assert.equal(existsSync(chemin("note")), false);
  fichiers.detacher(1);
  assert.equal(fichiers.estOuverte("a"), true);
  fichiers.detacher(2);
  assert.equal(fichiers.estOuverte("a"), false);
});

test("le fichier d'une note supprimée n'est pas recréé par une page encore ouverte", (t) => {
  const { fichiers, dossier, ouvrirPage } = preparer(t);
  const page = ouvrirPage(1);
  ouvrirPage(2);
  page.taper(0, "Texte");
  assert.deepEqual(fichiers.retirer("a"), [1, 2]);
  rmSync(join(dossier, "note.md"), { force: true });
  page.taper(0, "Suite");
  assert.deepEqual([existsSync(join(dossier, "note.md")), fichiers.estOuverte("a"), fichiers.retirer("a")], [false, false, []]);
});
