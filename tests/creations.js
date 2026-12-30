// Vérifie les notes créées sans serveur, conservées sur l'ordinateur jusqu'à son retour.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { remplacerFichier } from "../src/server/conservation.js";
import { ouvrirCreations } from "../src/main/creations.js";
import { situerRegistre } from "../src/server/fichiers-internes.js";

const LISTE = {
  nom: "Alice",
  projets: [
    { id: "atelier", nom: "Atelier", droit: "modification", notes: [{ id: "1", nom: "Plan" }] },
    { id: "budget", nom: "Budget", droit: "lecture", notes: [] },
  ],
};

function preparer(t) {
  const bases = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(bases, { recursive: true }));
  return { bases, ouvrir: (serveur = "ws://a") => ouvrirCreations(bases, serveur) };
}

test("une note créée sans serveur est dans la liste, même après un redémarrage, jusqu'à sa création par le serveur", (t) => {
  const { ouvrir } = preparer(t);
  assert.equal(ouvrir().ajouter("2", { projet: "atelier", nom: "Compte rendu" }, LISTE), "");
  const lireNotes = (creations, liste = LISTE) => creations.completer(liste).projets[0].notes.map(({ id, nom }) => [id, nom]);
  assert.deepEqual(lireNotes(ouvrir()), [["1", "Plan"], ["2", "Compte rendu"]]);
  assert.deepEqual(lireNotes(ouvrir("ws://b")), [["1", "Plan"]], "un autre serveur");

  const creee = structuredClone(LISTE);
  creee.projets[0].notes.push({ id: "2", nom: "Compte rendu 2" });
  assert.deepEqual(lireNotes(ouvrir(), creee).length, 2, "déjà dans la liste du serveur");
  ouvrir().retirer("2");
  assert.deepEqual(ouvrir().lister(), []);
  assert.deepEqual(ouvrir().completer({ erreur: "Hors ligne" }).projets, undefined, "aucune liste reçue");
});

test("la description d'une note créée par une version précédente est conservée jusqu'à l'envoi au serveur", (t) => {
  const { bases, ouvrir } = preparer(t);
  remplacerFichier(situerRegistre(bases, "creations"), JSON.stringify({ "ws://a": { 2: { projet: "atelier", nom: "Compte rendu", description: "Du 8" } } }));
  assert.equal(ouvrir().lister()[0].description, "Du 8");
  assert.equal(ouvrir().completer(LISTE).projets[0].notes[1].description, "Du 8");
});

test("sans serveur, le dernier droit connu et les noms déjà pris s'appliquent", (t) => {
  const { ouvrir } = preparer(t);
  const creations = ouvrir();
  const ajouter = (projet, nom) => creations.ajouter("2", { projet, nom }, creations.completer(LISTE));
  assert.equal(ajouter("budget", "a"), "Accès refusé");
  assert.equal(ajouter("inconnu", "a"), "Accès refusé");
  for (const nom of ["plan", "Atelier"]) assert.equal(ajouter("atelier", nom), "Une note a déjà ce titre.");
  assert.notEqual(ajouter("atelier", "../a"), "");
  assert.equal(ajouter("atelier", "Suite"), "");
  assert.equal(ajouter("atelier", "suite"), "Une note a déjà ce titre.");
});

test("un fichier abîmé n'empêche pas l'ouverture de l'application, et une nouvelle note ne l'efface pas", (t) => {
  const { bases, ouvrir } = preparer(t);
  const chemin = situerRegistre(bases, "creations");
  remplacerFichier(chemin, "{ abîmé");
  assert.deepEqual(ouvrir().lister(), []);
  ouvrir().ajouter("2", { projet: "atelier", nom: "Compte rendu" }, LISTE);
  assert.equal(ouvrir().lister().length, 1);
  const copie = readdirSync(dirname(chemin)).find((nom) => nom.includes(".illisible-"));
  assert.equal(readFileSync(join(dirname(chemin), copie), "utf8"), "{ abîmé");
});

test("une note du groupe créée sans serveur a déjà son type et sa date dans la liste", (t) => {
  const { ouvrir } = preparer(t);
  const liste = { ...LISTE, espaceEquipe: { id: "equipe", nom: "Équipe", droit: "modification", notes: [{ id: "e", nom: "Équipe" }] } };
  const proprietes = { type: "rencontre", date: "2027-01-08", responsables: ["Alice"] };
  assert.equal(ouvrir().ajouter("9", { projet: "equipe", nom: "Rencontre", proprietes }, liste), "");
  const creee = ouvrir().completer(liste).espaceEquipe.notes.at(-1);
  assert.deepEqual([creee.nom, creee.type, creee.date, creee.responsables], ["Rencontre", "rencontre", "2027-01-08", ["Alice"]]);
});
