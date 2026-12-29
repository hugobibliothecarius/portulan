// Vérifie la conservation des erreurs de l'application : un fichier par jour, 14 jours, sans texte de note ni jeton.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirErreurs } from "../src/main/erreurs.js";

function preparer(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const dossier = join(racine, "erreurs");
  const etat = { date: new Date(2026, 11, 25, 13, 28, 5) };
  const erreurs = ouvrirErreurs({ dossier, secrets: ["jeton-secret", undefined], lireDate: () => etat.date });
  return { dossier, etat, erreurs, lire: (nom) => readFileSync(join(dossier, nom), "utf8") };
}

test("une erreur est écrite avec sa date, son heure et sa place dans le code", (t) => {
  const { erreurs, lire } = preparer(t);
  erreurs.noter("Archive non créée :", new Error("disque plein"));
  const [premiere, appel] = lire("2026-12-25.log").split("\n");
  assert.equal(premiere, "2026-12-25 13:28:05 Archive non créée : disque plein");
  assert.match(appel, /^\s+at .*erreurs\.js/);
});

test("aucun dossier n'est créé avant la première erreur, sauf si la personne l'ouvre", (t) => {
  const { erreurs, dossier } = preparer(t);
  assert.equal(erreurs.lireDerniere(), undefined);
  assert.equal(existsSync(dossier), false);
  assert.equal(erreurs.preparer(), dossier);
  assert.equal(existsSync(dossier), true);
  assert.equal(erreurs.lireDerniere(), undefined);
});

test("la dernière erreur est lue, même si les fichiers les plus récents sont vides", (t) => {
  const { erreurs, dossier, etat } = preparer(t);
  erreurs.noter("Première");
  etat.date = new Date(2026, 11, 25, 14, 0, 0);
  erreurs.noter("Seconde :", new Error("détail"));
  writeFileSync(join(dossier, "2026-12-26.log"), "");
  assert.deepEqual(erreurs.lireDerniere(), { date: etat.date.toISOString(), texte: "Seconde : détail" });
});

test("les 14 derniers fichiers sont conservés, et un autre fichier du dossier n'est pas touché", (t) => {
  const { erreurs, dossier, etat } = preparer(t);
  writeFileSync(join(erreurs.preparer(), "a-moi.txt"), "");
  for (let jour = 1; jour <= 20; jour += 1) {
    etat.date = new Date(2026, 11, jour);
    erreurs.noter(`Erreur ${jour}`);
  }
  const noms = readdirSync(dossier).sort();
  assert.equal(noms.length, 15);
  assert.equal(noms[0], "2026-12-07.log");
  assert.equal(noms.at(-1), "a-moi.txt");
});

test("la même erreur répétée est écrite une fois par minute", (t) => {
  const { erreurs, etat, lire } = preparer(t);
  const nombre = () => lire("2026-12-25.log").match(/Boucle/g).length;
  erreurs.noter("Boucle");
  erreurs.noter("Boucle");
  assert.equal(nombre(), 1);
  etat.date = new Date(etat.date.getTime() + 60_000);
  erreurs.noter("Boucle");
  assert.equal(nombre(), 2);
});

test("ni un jeton ni le contenu d'un fichier n'est écrit", (t) => {
  const { erreurs, lire } = preparer(t);
  let json;
  try { JSON.parse("Texte privé de la note"); } catch (erreur) { json = erreur; }
  erreurs.noter("Fichier illisible :", json);
  erreurs.noter("Jeton jeton-secret refusé");
  erreurs.noter("En-tête :", new Error("Clé en double à la ligne 2 :\n\ntitre: Texte privé"));
  erreurs.noter("Objet :", { texte: "Texte privé" });
  const contenu = lire("2026-12-25.log");
  assert.doesNotMatch(contenu, /privé|jeton-secret/);
  assert.match(contenu, /Fichier illisible : .*JSON non valide/);
  assert.match(contenu, /Jeton \[masqué\] refusé/);
});

test("une erreur impossible à écrire n'arrête pas l'application", (t) => {
  const { dossier } = preparer(t);
  writeFileSync(dossier, "");
  assert.doesNotThrow(() => ouvrirErreurs({ dossier }).noter("Erreur"));
});
