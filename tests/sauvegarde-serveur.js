// Vérifie la sauvegarde automatique du serveur : contenu de l'archive, une par jour, 30 conservées, et rétablissement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync, zipSync } from "fflate";
import * as Y from "yjs";
import { conserverNote, remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre, situerTextes } from "../src/server/fichiers-serveur.js";
import { extraireDonnees, ouvrirSauvegardeServeur } from "../src/server/sauvegarde-serveur.js";

process.env.PORT = "4388"; // la reprise refuse de commencer si un serveur répond à ce port
const { choisirSauvegarde, reprendreDonnees } = await import("../src/server/installation.js");

const NOTES = {
  a1: ["guide/Guide de transcription", "---\ntype: projet\netat: En cours\n---\n[Plan](Plan.md) [Rencontre](../equipe/Rencontre.md)\n"],
  a2: ["guide/Plan", "# Plan\n"],
  b1: ["accueil/Accueil", "---\ntype: mandat\n---\n"],
  c1: ["equipe/Équipe", ""],
  c2: ["equipe/Rencontre", "Notes de la rencontre\n"],
  d1: ["partage/Journal/2026-12-22 Visite", "---\ndate: 2026-12-22\n---\nVisite\n"],
};
const PROJETS = [{ id: "guide", nom: "Guide de transcription", membres: {}, suivi: { type: ["projet"], etat: "En cours" } }, { id: "accueil", nom: "Accueil", sorte: "mandat", membres: {}, suivi: {} },
  { id: "equipe", nom: "Équipe", sorte: "equipe", membres: {}, suivi: {} }, { id: "partage", nom: "Note partagée", sorte: "partagee", membres: {}, suivi: {} }];

function preparer(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const [donnees, archives] = [join(racine, "donnees"), join(racine, "archives")];
  mkdirSync(archives);
  const ecrireNote = (id, texte) => {
    const document = new Y.Doc();
    document.getText("contenu").insert(0, texte);
    conserverNote(situerTextes(donnees), id, Y.encodeStateAsUpdate(document));
  };
  for (const [id, [, texte]] of Object.entries({ ...NOTES, chiffree: ["", "contenu chiffré"] })) ecrireNote(id, texte);
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: {}, projets: {} }));
  remplacerFichier(situerRegistre(donnees, "notes"), JSON.stringify(Object.fromEntries([...Object.keys(NOTES), "chiffree"].map((id) => [id, {}]))));
  remplacerFichier(join(donnees, "registres", "port"), "4322");
  remplacerFichier(join(donnees, "corbeille", "suppressions.json"), "{}");
  remplacerFichier(join(donnees, "copies", "2026-12-01", "acces.json"), "{}");
  remplacerFichier(join(donnees, "notes/personnelles/alice/notes.json"), JSON.stringify({ choix: { journal: true }, revision: 8, notes: { x: { revision: 7, nom: "Journal/Privé", date: "" }, y: { revision: 8, etat: "supprimee" } } }));
  remplacerFichier(join(donnees, "notes/personnelles/alice/x.md"), "texte privé");
  remplacerFichier(join(donnees, "notes/personnelles/alice/annexes/x/commentaires.json"), JSON.stringify({ fin: "", contenu: "texte privé" }));
  let dossier = archives;
  const ouvrir = () => ouvrirSauvegardeServeur({
    donnees, lireDossier: () => dossier, attendre: async (action) => action(),
    decrire: () => ({ liste: { equipe: { nom: "Archives orales" }, projets: PROJETS }, notes: Object.fromEntries(Object.entries(NOTES).map(([id, [note]]) => [id, note])) }),
  });
  return { racine, donnees, archives, ecrireNote, ouvrir, choisir: (autre) => { dossier = autre; } };
}
const lireArchive = (chemin) => Object.fromEntries(Object.entries(unzipSync(readFileSync(chemin))).map(([nom, contenu]) => [nom, Buffer.from(contenu)]));

test("l'archive contient les données internes et les notes en .md, sans les notes hors projet des membres", async (t) => {
  const { archives, donnees, ouvrir } = preparer(t);
  await ouvrir().sauvegarder();
  const [nom] = readdirSync(archives);
  assert.match(nom, /^Archives orales \d{4}-\d{2}-\d{2}\.zip$/);
  const contenu = lireArchive(join(archives, nom));
  assert.deepEqual(Object.keys(contenu).filter((chemin) => chemin.startsWith("notes/")).sort(), [
    "notes/Archives orales.md", "notes/Journal/2026/2026-12/2026-12-22 Visite.md", "notes/Mandats/Accueil/Accueil.md",
    "notes/Projets/Guide de transcription/Guide de transcription.md", "notes/Projets/Guide de transcription/Plan.md", "notes/Rencontre.md",
  ]);
  assert.match(contenu["notes/Projets/Guide de transcription/Guide de transcription.md"].toString(), /\[Plan\]\(Plan\.md\) \[Rencontre\]\(\.\.\/\.\.\/Rencontre\.md\)/, "les liens mènent aux fichiers de l'archive");
  const internes = Object.keys(contenu).filter((chemin) => chemin.startsWith("donnees/"));
  for (const chemin of ["registres/acces.json", "registres/notes.json", "notes/textes/a1.yjs", "notes/textes/chiffree.yjs", "corbeille/suppressions.json"]) assert.ok(internes.includes(`donnees/${chemin}`), chemin);
  assert.ok(!internes.some((chemin) => /port|sauvegarde|copies/.test(chemin)));
  assert.ok(!Object.values(contenu).some((texte) => /texte privé|Journal\/Privé/.test(texte.toString())));
  assert.deepEqual(JSON.parse(contenu["donnees/notes/personnelles/alice/notes.json"]), { choix: { journal: true }, revision: 1_000_008, notes: { y: { revision: 8, etat: "supprimee" } } });
  assert.deepEqual(readdirSync(donnees).sort(), ["copies", "corbeille", "notes", "registres"], "aucun fichier provisoire");
});

test("l'archive du jour est remplacée si les données changent, et 30 sont conservées", async (t) => {
  t.mock.timers.enable({ apis: ["Date"], now: new Date("2026-11-01T12:00:00") });
  const { archives, ecrireNote, ouvrir } = preparer(t);
  writeFileSync(join(archives, "Archives orales 2026-01-01.zip"), "d'un autre serveur");
  let sauvegarde = ouvrir();
  await sauvegarde.sauvegarder();
  const premiere = readFileSync(join(archives, "Archives orales 2026-11-01.zip"));
  await sauvegarde.sauvegarder();
  assert.deepEqual(readFileSync(join(archives, "Archives orales 2026-11-01.zip")), premiere);
  for (let jour = 0; jour < 35; jour += 1) {
    ecrireNote("a2", `# Plan ${jour}\n`);
    await sauvegarde.sauvegarder();
    assert.equal(readdirSync(archives).filter((nom) => nom.includes(new Date().toLocaleDateString("sv-SE"))).length, 1);
    t.mock.timers.tick(24 * 60 * 60_000);
    if (jour === 20) sauvegarde = ouvrir(); // redémarrage
  }
  const noms = readdirSync(archives);
  assert.equal(noms.length, 31, "30 archives, et celle d'un autre serveur");
  assert.ok(noms.includes("Archives orales 2026-01-01.zip"));
  assert.equal(noms.at(-1), "Archives orales 2026-12-05.zip");
  await sauvegarde.sauvegarder();
  assert.equal(readdirSync(archives).length, 31, "aucune archive sans changement");
});

test("un dossier absent est signalé, puis la sauvegarde reprend", async (t) => {
  const { racine, archives, donnees, ouvrir, choisir } = preparer(t);
  const sauvegarde = ouvrir();
  choisir(undefined);
  await sauvegarde.sauvegarder();
  assert.deepEqual(sauvegarde.lire(), { estChoisie: false, estChiffree: false });
  choisir(join(racine, "disque"));
  await sauvegarde.sauvegarder();
  assert.deepEqual(ouvrir().lire(), { estChoisie: true, estChiffree: false, probleme: "introuvable" });
  assert.equal(existsSync(join(racine, "disque")), false, "un disque absent n'est pas remplacé par un dossier");
  choisir(archives);
  await sauvegarde.sauvegarder();
  const { probleme, date } = sauvegarde.lire();
  assert.deepEqual([probleme, typeof date, existsSync(join(donnees, "registres/sauvegarde.json"))], [undefined, "string", true]);
});

test("une archive rétablit les données, et une archive abîmée est refusée", async (t) => {
  const { racine, archives, donnees, ouvrir } = preparer(t);
  await ouvrir().sauvegarder();
  const archive = join(archives, readdirSync(archives)[0]);
  const nouveau = join(racine, "nouveau");
  mkdirSync(nouveau);
  await reprendreDonnees(archive, nouveau);
  assert.deepEqual(readFileSync(join(nouveau, "notes/textes/a1.yjs")), readFileSync(join(donnees, "notes/textes/a1.yjs")));
  assert.deepEqual(readdirSync(join(nouveau, "registres")).sort(), ["acces.json", "notes.json"]);

  const contenu = unzipSync(readFileSync(archive));
  const essayer = (change) => {
    const abimee = join(racine, "abimee.zip");
    writeFileSync(abimee, zipSync({ ...contenu, ...change }));
    return () => extraireDonnees(abimee, join(racine, "vide"));
  };
  assert.throws(essayer({ "donnees/registres/acces.json": Buffer.from("{}") }), /abîmée : donnees\/registres\/acces\.json/);
  assert.throws(essayer({ "empreintes.txt": Buffer.from("") }), /pas une sauvegarde|abîmée/);
  const { createHash } = await import("node:crypto");
  assert.throws(essayer({ "donnees/notes/../../a": Buffer.from("x"), "empreintes.txt": Buffer.from(`${createHash("sha256").update("x").digest("hex")}  donnees/notes/../../a\n`) }), /Fichier inconnu/);
  const lot = Buffer.from(JSON.stringify({ "../notes.json": "{}" }));
  assert.throws(essayer({ "donnees/notes/personnelles/alice/annexes.json": lot, "empreintes.txt": Buffer.from(`${createHash("sha256").update(lot).digest("hex")}  donnees/notes/personnelles/alice/annexes.json\n`) }), /Fichier inconnu/);
  writeFileSync(join(racine, "tronquee.zip"), readFileSync(archive).subarray(0, 500));
  assert.throws(() => extraireDonnees(join(racine, "tronquee.zip"), join(racine, "vide")), /abîmé/);
  assert.equal(existsSync(join(racine, "vide")), false);
});

test("le dossier choisi à l'installation est hors des données et accessible au service", (t) => {
  const { racine, donnees, archives } = preparer(t);
  assert.equal(choisirSauvegarde(archives, "/var/lib/portulan-recherche", "darwin").endsWith(join("archives", "portulan-recherche")), true);
  assert.throws(() => choisirSauvegarde(join(donnees, "notes"), donnees, "darwin"), /dans les données/);
  assert.throws(() => choisirSauvegarde(join(racine, "absent"), donnees, "darwin"), /introuvable/);
  if (process.platform === "linux") assert.throws(() => choisirSauvegarde(archives, "/var/lib/portulan", "linux"), /n'a pas accès/);
});
