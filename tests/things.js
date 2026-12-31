// Vérifie le projet Things d'un projet. Things est remplacé par une fonction : aucun script n'est lancé.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirIntegrations } from "../src/main/dossiers-synchronises.js";
import { completer } from "../src/shared/listes-equipe.js";
import { CREER, decrireProjets, lireEtatThings, ouvrirThings, SUIVRE } from "../src/main/things.js";

const PROJET = { cle: "p1", nom: "Guide", echeance: "2027-01-31", etat: "open", domaines: ["Histoire orale", "Formation"] };

function preparer(t, { repondre = (script) => (script === CREER ? "A1b2" : ""), systeme = "darwin", estPresent = () => true } = {}) {
  const bases = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(bases, { recursive: true }));
  t.mock.method(console, "error", () => {});
  const appels = [];
  const executer = async (script, valeurs) => {
    appels.push([script === CREER ? "creer" : "suivre", ...valeurs]);
    return repondre(script, valeurs);
  };
  const ouvrir = () => ouvrirThings({ integrations: ouvrirIntegrations(bases), systeme, estPresent, executer });
  return { appels, ouvrir };
}

test("Un projet Things est créé seulement après l'activation, et son lien demeure sur l'appareil", async (t) => {
  const { appels, ouvrir } = preparer(t);
  assert.match(await ouvrir().creer(PROJET), /pas activé/);
  assert.equal(ouvrir().activer(true), "");
  assert.equal(await ouvrir().creer(PROJET), "");
  assert.deepEqual(appels, [["creer", "projet", "Guide", "2027-01-31", "Histoire orale", "Formation"]]);
  assert.deepEqual(ouvrir().lire(), { absence: "", estActif: true, liens: { p1: true } });
  assert.equal(ouvrir().adresser("p1"), "things:///show?id=A1b2");
  ouvrir().retirer("p1");
  assert.equal(ouvrir().adresser("p1"), undefined);
  assert.match(await ouvrir().creer(undefined), /introuvable/);
});

test("Things est disponible seulement sur un Mac où il est installé", async (t) => {
  assert.match(preparer(t, { systeme: "win32" }).ouvrir().activer(true), /seulement sur un Mac/);
  const { ouvrir, appels } = preparer(t, { estPresent: () => false });
  assert.match(ouvrir().activer(true), /pas installé/);
  assert.deepEqual(appels, []);
});

test("Seules les valeurs qui changent dans la note sont transmises", async (t) => {
  const { appels, ouvrir } = preparer(t);
  ouvrir().activer(true);
  await ouvrir().creer(PROJET);
  appels.length = 0;
  await ouvrir().suivre([PROJET, { ...PROJET, cle: "p2" }]);
  assert.deepEqual(appels, []);
  await ouvrir().suivre([{ ...PROJET, nom: "Manuel" }]);
  await ouvrir().suivre([{ ...PROJET, nom: "Manuel", echeance: "" }]);
  await ouvrir().suivre([{ ...PROJET, nom: "Manuel", echeance: "", etat: "completed" }]);
  assert.deepEqual(appels, [["suivre", "A1b2", "Manuel", "=", "="], ["suivre", "A1b2", "=", "", "="], ["suivre", "A1b2", "=", "=", "completed"]]);
  ouvrir().activer(false);
  await ouvrir().suivre([PROJET]);
  assert.equal(appels.length, 3);
  assert.equal(ouvrir().adresser("p1"), "things:///show?id=A1b2"); // les liens existants demeurent
});

test("Un projet qui contient une tâche à faire n'est pas terminé, et un refus n'est pas répété", async (t) => {
  const reponses = { suivre: "taches" };
  const { appels, ouvrir } = preparer(t, { repondre: (script) => (script === CREER ? "A1b2" : reponses.suivre) });
  const things = ouvrir();
  things.activer(true);
  await things.creer(PROJET);
  const termine = { ...PROJET, etat: "completed" };
  await things.suivre([termine]);
  await things.suivre([termine]);
  assert.equal(appels.length, 2);
  reponses.suivre = "";
  await ouvrir().suivre([termine]); // lancement suivant
  assert.deepEqual(appels.at(-1), ["suivre", "A1b2", "=", "=", "completed"]);
  await ouvrir().suivre([termine]);
  assert.equal(appels.length, 3);
});

test("Un refus de macOS est expliqué, et rien n'est inscrit", async (t) => {
  const { ouvrir } = preparer(t, { repondre: () => { throw new Error("Not authorized to send Apple events to Things3. (-1743)"); } });
  ouvrir().activer(true);
  assert.match(await ouvrir().creer(PROJET), /macOS refuse/);
  assert.deepEqual(ouvrir().lire().liens, {});
  const { ouvrir: autre } = preparer(t, { repondre: () => "" });
  autre().activer(true);
  assert.match(await autre().creer(PROJET), /pas répondu/);
});

test("L'état et le mandat d'un projet donnent l'état et le domaine de Things", () => {
  const listes = completer();
  assert.deepEqual(["En cours", undefined, "Terminé", "Annulé"].map((etat) => lireEtatThings({ etat }, listes)), ["open", "open", "completed", "canceled"]);
  const etats = [{ nom: "À faire", effet: "nouveau" }, { nom: "Fermé", effet: "archive", anciens: ["Terminé"] }, { nom: "Abandonné", effet: "archive", anciens: ["Annulé"] }];
  assert.deepEqual(["Fermé", "Abandonné"].map((etat) => lireEtatThings({ etat }, completer({ projets: { etats } }))), ["completed", "canceled"]);
  const projets = [{ id: "p1", nom: "Guide", suivi: { etat: "Annulé", echeance: "bientôt" } }, { id: "p2", nom: "Plan", suivi: { erreur: "Métadonnées illisibles, ligne 2" } }];
  const mandats = [{ titre: "Formation", projets: ["guide"] }, { titre: "Collections", projets: ["Plan"] }, { titre: "Histoire orale", projets: ["Guide"] }];
  assert.deepEqual(decrireProjets(projets, mandats, listes), [{ cle: "p1", nom: "Guide", echeance: "", etat: "canceled", domaines: ["Formation", "Histoire orale"] }]);
});

test("Aucune valeur n'est écrite dans un script", () => {
  for (const script of [CREER, SUIVRE]) assert.match(script, /^on run arguments\n/);
});
