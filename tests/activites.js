// Vérifie la liste des activités de l'appareil : réunion, erreurs, conservation pendant 14 jours.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { remplacerFichier } from "../src/server/conservation.js";
import { ouvrirActivites } from "../src/main/activites.js";
import { situerRegistre } from "../src/server/fichiers-internes.js";

function preparer(t) {
  const bases = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(bases, { recursive: true }));
  const etat = { date: new Date(2026, 11, 26, 9, 0), changements: 0 };
  const ouvrir = () => ouvrirActivites({ bases, lireDate: () => etat.date, surChangement: () => { etat.changements += 1; } });
  const avancer = (minutes) => { etat.date = new Date(etat.date.getTime() + minutes * 60_000); };
  return { bases, etat, ouvrir, avancer, activites: ouvrir() };
}
const resumer = (activites) => activites.lire().map(({ action, elements }) => [action, ...elements]);

test("les envois d'une même heure sont réunis en une ligne, sans répéter une note", (t) => {
  const { activites, avancer, ouvrir } = preparer(t);
  activites.noter("synchronisation", "envoyees", ["Balade"]);
  avancer(10);
  activites.noter("synchronisation", "recues", ["Bornes"]);
  avancer(10);
  activites.noter("synchronisation", "envoyees", ["Carte", "Balade"]);
  assert.deepEqual(resumer(activites), [["envoyees", "Carte", "Balade"], ["recues", "Bornes"]]);
  avancer(61);
  activites.noter("synchronisation", "envoyees", ["Balade"]);
  assert.deepEqual(resumer(activites), [["envoyees", "Balade"], ["envoyees", "Carte", "Balade"], ["recues", "Bornes"]]);
  assert.deepEqual(resumer(ouvrir()), resumer(activites), "conservées après la fermeture de l'application");
});

test("l'archive du jour, remplacée chaque heure, garde une seule ligne", (t) => {
  const { activites, avancer } = preparer(t);
  activites.noter("sauvegarde", "archive", ["Portulan 2026-12-26.zip"]);
  avancer(300);
  activites.noter("sauvegarde", "archive", ["Portulan 2026-12-26.zip"]);
  avancer(1440);
  activites.noter("sauvegarde", "archive", ["Portulan 2026-12-27.zip"]);
  assert.deepEqual(resumer(activites), [["archive", "Portulan 2026-12-27.zip"], ["archive", "Portulan 2026-12-26.zip"]]);
});

test("une erreur demeure en tête avec l'heure du dernier essai, puis devient résolue", (t) => {
  const { activites, avancer, etat } = preparer(t);
  activites.signaler("synchronisation", [{ raison: "Refus", elements: ["Balade", "Carte"] }]);
  activites.signaler("sauvegarde", [{ raison: "Emplacement introuvable", elements: [] }]);
  avancer(5);
  activites.signaler("synchronisation", [{ raison: "Refus", elements: ["Carte"] }]);
  assert.deepEqual(resumer(activites), [["echec", "Carte"], ["echec"]]);
  assert.equal(activites.lire()[0].date, etat.date.toISOString());
  activites.resoudre("synchronisation");
  assert.deepEqual(resumer(activites), [["resolue", "Carte"], ["echec"]], "l'autre erreur demeure");
  const { changements } = etat;
  activites.resoudre("synchronisation");
  activites.noter("synchronisation", "envoyees", []);
  assert.equal(etat.changements, changements, "rien à annoncer");
});

test("une activité est conservée 14 jours", (t) => {
  const { activites, avancer } = preparer(t);
  activites.noter("synchronisation", "envoyees", ["Balade"]);
  avancer(14 * 1440 - 1);
  assert.equal(activites.lire().length, 1);
  avancer(1);
  assert.equal(activites.lire().length, 0);
  activites.noter("synchronisation", "recues", ["Carte"]);
  assert.deepEqual(resumer(activites), [["recues", "Carte"]]);
});

test("un fichier abîmé donne une liste vide", (t) => {
  const { bases, ouvrir } = preparer(t);
  remplacerFichier(situerRegistre(bases, "activites"), "{ abîmé");
  const activites = ouvrir();
  assert.deepEqual(activites.lire(), []);
  activites.noter("synchronisation", "recues", ["Carte"]);
  assert.equal(JSON.parse(readFileSync(situerRegistre(bases, "activites"), "utf8")).length, 1);
});
