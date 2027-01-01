// Vérifie les droits et la conservation des notes. Le test démarre son propre serveur,
// avec un dossier de données temporaire : le dossier donnees/ n'est pas touché.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { calculerEmpreinte } from "../src/server/acces.js";
import { cheminNote, remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4399;
const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
const REGISTRE = situerRegistre(dossier, "acces");
const DELAI_REGISTRE = 1_500; // le serveur vérifie le registre chaque seconde
let serveur;

function ecrireRegistre(membresAtelier, membresBudget = { alice: "lecture" }, responsable = "alice") {
  remplacerFichier(REGISTRE, JSON.stringify({
    personnes: {
      alice: { nom: "Alice", empreinte: calculerEmpreinte("jeton-alice") },
      benoit: { nom: "Benoît", empreinte: calculerEmpreinte("jeton-benoit") },
      chloe: { nom: "Chloé", empreinte: calculerEmpreinte("jeton-chloe") }, // membre d'aucun projet
    },
    projets: {
      atelier: { nom: "Atelier", responsable, membres: membresAtelier },
      budget: { nom: "Budget", membres: membresBudget },
    },
  }));
}

async function demarrer() {
  serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], {
    env: { ...process.env, PORT, DONNEES: dossier },
  });
  await once(serveur.stdout, "data"); // premier message : le serveur est prêt
}

// Arrête le serveur et attend la fin de ses écritures.
async function arreter() {
  serveur.kill();
  await once(serveur, "exit");
}

before(async () => {
  ecrireRegistre({ alice: "modification", benoit: "lecture" });
  await demarrer();
}, { timeout: 10_000 });

after(async () => {
  await arreter();
  rmSync(dossier, { recursive: true });
});

// Demande l'identifiant d'une note, comme le fait l'application à son ouverture.
const demanderNote = (jeton, projet, nom) => fetch(`http://127.0.0.1:${PORT}/notes`, {
  method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ projet, nom }),
});

// Nom de document d'une note, créée au besoin par une personne qui en a le droit dans tous les projets.
const identifiants = new Map();
async function identifier(note) {
  const [projet, ...nom] = note.split("/");
  if (!identifiants.has(note)) {
    const reponse = await demanderNote("jeton-alice", projet, nom.join("/"));
    identifiants.set(note, reponse.ok ? `${projet}/${(await reponse.json()).id}` : note);
  }
  return identifiants.get(note);
}

// Se connecte à une note. Retourne le droit annoncé par le serveur et le texte partagé.
// L'adresse « ?copie » est celle d'une copie sans affichage.
async function ouvrir(t, jeton, note, adresse = "") {
  const document = new Y.Doc();
  const connexion = new HocuspocusProvider({
    url: `ws://127.0.0.1:${PORT}${adresse}`, name: await identifier(note), document, token: jeton,
  });
  t.after(() => connexion.destroy());
  let fermetures = 0;
  let annonces = 0; // renommages annoncés par le serveur
  connexion.on("stateless", () => { annonces += 1; });
  connexion.on("close", () => { fermetures += 1; });
  const droit = await new Promise((repondre) => {
    connexion.on("authenticated", ({ scope }) => repondre(scope));
    connexion.on("authenticationFailed", () => repondre("refus"));
  });
  if (droit !== "refus" && !connexion.synced) await new Promise((recu) => connexion.on("synced", recu));
  return { droit, connexion, texte: document.getText("contenu"), fermer: () => connexion.destroy(), fermetures: () => fermetures, annonces: () => annonces };
}

const cas = [
  ["jeton-alice", "atelier/plan", "read-write"],
  ["jeton-benoit", "atelier/plan", "readonly"],
  ["jeton-alice", "budget/Budget", "readonly"],
  ["jeton-benoit", "budget/Budget", "refus"],
  ["jeton-alice", "inconnu/plan", "refus"],
  ["jeton-alice", "plan", "refus"],
  ["autre-jeton", "atelier/plan", "refus"],
];
for (const [jeton, note, attendu] of cas) {
  test(`${jeton}, ${note} : ${attendu}`, { timeout: 5_000 }, async (t) => {
    assert.equal((await ouvrir(t, jeton, note)).droit, attendu);
  });
}

test("le serveur annonce qui écrit, sous son vrai nom, et jamais qui lit", { timeout: 8_000 }, async (t) => {
  const [alice, autreAlice, benoit] = await Promise.all([ouvrir(t, "jeton-alice", "atelier/plan"), ouvrir(t, "jeton-alice", "atelier/plan"), ouvrir(t, "jeton-benoit", "atelier/plan")]);
  const lireAutres = ({ connexion }) => [...connexion.awareness.getStates()].filter(([fenetre]) => fenetre !== connexion.awareness.clientID).map(([, etat]) => etat).filter((etat) => Object.keys(etat).length > 0);
  benoit.connexion.setAwarenessField("ecriture", "AQID"); // Benoît est en lecture seule
  await attendre(300);
  assert.deepEqual(lireAutres(alice), []);
  alice.connexion.setAwarenessField("nom", "Benoît");
  alice.connexion.setAwarenessField("ecriture", "AQID");
  await attendre(300);
  for (const fenetre of [benoit, autreAlice]) assert.deepEqual(lireAutres(fenetre), [{ ecriture: "AQID", personne: "alice", nom: "Alice" }]);
  alice.connexion.setAwarenessField("ecriture", null);
  await attendre(300);
  assert.deepEqual(lireAutres(benoit), []);
});

// Demande la liste des projets, avec ou sans jeton.
const demanderProjets = (jeton) => fetch(`http://127.0.0.1:${PORT}/projets`, {
  headers: jeton ? { Authorization: `Bearer ${jeton}` } : {},
});

test("le serveur transmet à chaque personne ses projets seulement", { timeout: 5_000 }, async () => {
  const reponse = await demanderProjets("jeton-benoit");
  assert.equal(reponse.status, 200);
  const { nom, projets, version } = await reponse.json();
  assert.equal(nom, "Benoît");
  assert.equal(version, JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")).version);
  assert.deepEqual(projets.map((p) => [p.nom, p.droit]), [["Atelier", "lecture"]]);
});

test("la liste des projets est refusée sans jeton valide", { timeout: 5_000 }, async () => {
  assert.equal((await demanderProjets("autre-jeton")).status, 401);
  assert.equal((await demanderProjets()).status, 401);
});

test("un registre illisible ne donne ni ne retire aucun accès", { timeout: 15_000 }, async (t) => {
  const benoit = await ouvrir(t, "jeton-benoit", "atelier/plan");
  const alice = await ouvrir(t, "jeton-alice", "atelier/plan");
  const registre = readFileSync(REGISTRE, "utf8");
  try {
    for (const abime of ["", "{ abîmé", "{}", '{ "personnes": {}, "projets": { "atelier": {} } }']) {
      writeFileSync(REGISTRE, abime);
      await attendre(DELAI_REGISTRE);
      assert.deepEqual([benoit.fermetures(), alice.fermetures()], [0, 0], "aucune connexion fermée");
      assert.equal((await demanderProjets("jeton-alice")).status, 200);
      assert.equal((await ouvrir(t, "jeton-benoit", "budget/Budget")).droit, "refus");
    }
  } finally {
    writeFileSync(REGISTRE, registre);
  }
});

test("le suivi vient de la note de projet, ouverte ou fermée", { timeout: 10_000 }, async (t) => {
  const suiviAtelier = async () => (await (await demanderProjets("jeton-benoit")).json()).projets[0].suivi;
  assert.deepEqual(await suiviAtelier(), {}, "note jamais écrite");

  const note = await ouvrir(t, "jeton-alice", "atelier/Atelier");
  note.texte.insert(0, "---\netat: En cours\npriorite: 2\n---\n");
  await attendre(300);
  assert.deepEqual(await suiviAtelier(), { etat: "En cours", priorite: 2 }, "note ouverte");

  note.fermer();
  await arreter(); // le redémarrage oblige le serveur à relire le disque
  await demarrer();
  assert.deepEqual(await suiviAtelier(), { etat: "En cours", priorite: 2 }, "note fermée");
});

test("le serveur transmet les notes, leur dernier auteur et le nouveau texte", { timeout: 15_000 }, async (t) => {
  const lireNote = async (jeton, nom) => {
    const { projets } = await (await demanderProjets(jeton)).json();
    return projets[0].notes.find((note) => note.nom === nom);
  };
  const alice = await ouvrir(t, "jeton-alice", "atelier/nouvelle");
  assert.equal(await lireNote("jeton-alice", "nouvelle"), undefined, "ouverte, mais encore vide");
  alice.texte.insert(0, "Bonjour");
  await attendre(300);
  assert.equal((await lireNote("jeton-benoit", "nouvelle")).modification.nom, "Alice");
  assert.equal((await lireNote("jeton-benoit", "nouvelle")).nouveau, true, "Benoît n'a pas ouvert la note");
  assert.equal((await lireNote("jeton-alice", "nouvelle")).nouveau, false, "Alice a écrit le texte");
  alice.fermer();

  await arreter(); // l'activité doit survivre à un redémarrage
  await demarrer();
  assert.equal((await lireNote("jeton-benoit", "nouvelle")).nouveau, true, "après un redémarrage");

  await ouvrir(t, "jeton-benoit", "atelier/nouvelle");
  await attendre(300);
  const { modification, nouveau } = await lireNote("jeton-benoit", "nouvelle");
  assert.equal(nouveau, false, "Benoît a ouvert la note");
  assert.equal(modification.nom, "Alice", "une lecture n'est pas une modification");
});

test("le serveur transmet la date de la dernière ouverture d'un projet, propre à chaque personne", { timeout: 10_000 }, async (t) => {
  const lireProjet = async (jeton) => (await (await demanderProjets(jeton)).json()).projets[0];
  const plan = await ouvrir(t, "jeton-alice", "atelier/plan");
  plan.texte.insert(0, "Bonjour");
  await attendre(300);
  const lirePlan = async () => (await lireProjet("jeton-benoit")).notes.find(({ nom }) => nom === "plan");
  const [avant, visiteAlice] = [(await lireProjet("jeton-benoit")).visite, (await lireProjet("jeton-alice")).visite];

  await copier(t, "jeton-benoit", "atelier/Atelier");
  await attendre(300);
  assert.equal((await lireProjet("jeton-benoit")).visite, avant, "copié, mais pas ouvert");

  await ouvrir(t, "jeton-benoit", "atelier/Atelier");
  await attendre(300);
  const { visite } = await lireProjet("jeton-benoit");
  assert.ok(visite > avant && visite > (await lirePlan()).modification.date);
  assert.equal((await lirePlan()).nouveau, true, "la note reste à lire dans « Ressources »");
  assert.equal((await lireProjet("jeton-alice")).visite, visiteAlice, "Alice n'a pas ouvert la note de projet");

  plan.texte.insert(0, "Encore. ");
  await attendre(300);
  assert.ok((await lirePlan()).modification.date > visite, "texte ajouté depuis la visite");
});

const copier = (t, jeton, note) => ouvrir(t, jeton, note, "/?copie");

test("une copie a les mêmes droits qu'une fenêtre", { timeout: 10_000 }, async (t) => {
  for (const [jeton, note, attendu] of cas) {
    assert.equal((await copier(t, jeton, note)).droit, attendu, `${jeton}, ${note}`);
  }
  const alice = await ouvrir(t, "jeton-alice", "atelier/copie-lecture");
  const benoit = await copier(t, "jeton-benoit", "atelier/copie-lecture");
  benoit.texte.insert(0, "INTERDIT");
  await attendre(300);
  assert.equal(alice.texte.toString(), "", "une copie en lecture n'écrit rien");
});

test("une copie ne marque pas la note comme lue", { timeout: 15_000 }, async (t) => {
  const lireNote = async (jeton) => {
    const { projets } = await (await demanderProjets(jeton)).json();
    return projets[0].notes.find((note) => note.nom === "copiée");
  };
  const alice = await ouvrir(t, "jeton-alice", "atelier/copiée");
  alice.texte.insert(0, "Bonjour");
  await attendre(300);
  const benoit = await copier(t, "jeton-benoit", "atelier/copiée");
  assert.equal(benoit.texte.toString(), "Bonjour");
  assert.equal((await lireNote("jeton-benoit")).nouveau, true, "copiée, mais pas ouverte");

  alice.texte.insert(0, "Suite. ");
  await attendre(300);
  assert.equal(benoit.texte.toString(), "Suite. Bonjour");
  assert.equal((await lireNote("jeton-benoit")).nouveau, true, "copie en cours pendant la modification");
  alice.fermer();

  // La copie d'Alice envoie un texte écrit sans serveur.
  const copie = await copier(t, "jeton-alice", "atelier/copiée");
  copie.texte.insert(0, "Hors ligne. ");
  await attendre(300);
  assert.equal(benoit.texte.toString(), "Hors ligne. Suite. Bonjour");
  assert.equal((await lireNote("jeton-alice")).nouveau, false, "Alice connaît son texte");
  assert.equal((await lireNote("jeton-benoit")).nouveau, true);
});

test("la date d'enregistrement change avec le texte seulement", { timeout: 15_000 }, async (t) => {
  const lireDate = async () => {
    const { projets } = await (await demanderProjets("jeton-benoit")).json();
    return projets[0].notes.find((note) => note.nom === "datée")?.enregistrement;
  };
  const alice = await ouvrir(t, "jeton-alice", "atelier/datée");
  alice.texte.insert(0, "Un");
  await attendre(300);
  assert.equal(await lireDate(), null, "pas encore sur le disque");
  await attendre(2_500);
  const premiere = await lireDate();
  assert.ok(premiere);

  const copie = await copier(t, "jeton-benoit", "atelier/datée");
  copie.fermer();
  await attendre(2_500);
  assert.equal(await lireDate(), premiere, "une copie ne change pas la date");

  alice.texte.insert(0, "Deux");
  await attendre(2_500);
  assert.ok(await lireDate() > premiere);
});

// L'entête est écrit par les membres : seul le registre donne un droit.
test("être responsable dans l'entête ne donne aucun droit", { timeout: 10_000 }, async (t) => {
  const alice = await ouvrir(t, "jeton-alice", "atelier/Atelier");
  const inscrire = async (nom) => {
    alice.texte.delete(0, alice.texte.length);
    alice.texte.insert(0, `---\nresponsable: ${nom}\n---\n`);
    await attendre(300);
    const { projets } = await (await demanderProjets("jeton-alice")).json();
    assert.deepEqual(projets[0].suivi.responsables, [nom], "le serveur a reçu l'entête");
  };

  for (const nom of ["Chloé", "chloe"]) {
    await inscrire(nom);
    assert.deepEqual((await (await demanderProjets("jeton-chloe")).json()).projets, [], "aucun projet dans la liste");
    for (const note of ["Atelier", "nouvelle", "sous-dossier/document"]) {
      const { droit, texte } = await ouvrir(t, "jeton-chloe", `atelier/${note}`);
      assert.equal(droit, "refus");
      assert.equal(texte.toString(), "", "aucun texte reçu");
    }
  }

  await inscrire("Benoît");
  assert.equal((await ouvrir(t, "jeton-benoit", "atelier/Atelier")).droit, "readonly", "Benoît reste en lecture");
});

test("une personne ne reçoit pas les notes d'un projet dont elle n'est pas membre", { timeout: 5_000 }, async (t) => {
  const alice = await ouvrir(t, "jeton-alice", "atelier/confidentielle");
  alice.texte.insert(0, "Texte réservé");
  await attendre(300);
  assert.match(await (await demanderProjets("jeton-benoit")).text(), /confidentielle/, "Benoît est membre");
  const reponse = await (await demanderProjets("jeton-chloe")).text();
  const { nom, projets } = JSON.parse(reponse);
  assert.deepEqual([nom, projets], ["Chloé", []]);
  assert.doesNotMatch(reponse, /confidentielle|Texte réservé/);
});

test("une note de projet abîmée ne bloque pas la liste", { timeout: 5_000 }, async () => {
  writeFileSync(cheminNote(join(dossier, "notes", "textes"), (await identifier("budget/Budget")).split("/")[1]), "contenu abîmé");
  const { projets } = await (await demanderProjets("jeton-alice")).json();
  assert.deepEqual(projets.map((p) => [p.nom, p.suivi.erreur]), [["Atelier", undefined], ["Budget", "Métadonnées illisibles"]]);
});

test("le serveur refuse l'écriture d'une personne en lecture", { timeout: 5_000 }, async (t) => {
  const alice = await ouvrir(t, "jeton-alice", "atelier/ecriture");
  const benoit = await ouvrir(t, "jeton-benoit", "atelier/ecriture");
  alice.texte.insert(0, "Bonjour");
  await attendre(300);
  assert.equal(benoit.texte.toString(), "Bonjour", "Benoît reçoit le texte");

  // Aucune interface ici : seul le serveur peut bloquer cette écriture.
  benoit.texte.insert(0, "INTERDIT ");
  await attendre(300);
  assert.equal(alice.texte.toString(), "Bonjour", "Alice ne reçoit rien");
  const temoin = await ouvrir(t, "jeton-alice", "atelier/ecriture");
  assert.equal(temoin.texte.toString(), "Bonjour", "le serveur n'a rien conservé");
});

test("une note est relue après un redémarrage du serveur", { timeout: 10_000 }, async (t) => {
  const avant = await ouvrir(t, "jeton-alice", "atelier/durable");
  avant.texte.insert(0, "Texte à conserver");
  await attendre(300); // moins que le délai d'écriture : l'arrêt doit tout écrire
  avant.fermer();
  await arreter();
  await demarrer();
  const apres = await ouvrir(t, "jeton-alice", "atelier/durable");
  assert.equal(apres.texte.toString(), "Texte à conserver");
});

test("un fichier illisible n'est pas remplacé par une note vide", { timeout: 5_000 }, async (t) => {
  const name = await identifier("atelier/abimee");
  const chemin = cheminNote(join(dossier, "notes", "textes"), name.split("/")[1]);
  writeFileSync(chemin, "contenu abîmé");
  const document = new Y.Doc();
  document.getText("contenu").insert(0, "Texte d'Alice");
  const connexion = new HocuspocusProvider({
    url: `ws://127.0.0.1:${PORT}`, name, document, token: "jeton-alice",
  });
  t.after(() => connexion.destroy());
  await attendre(3_000); // plus que le délai d'écriture du serveur
  assert.equal(connexion.synced, false);
  assert.equal(readFileSync(chemin, "utf8"), "contenu abîmé");
});

test("seule une personne qui a le droit « modification » crée une note", { timeout: 5_000 }, async () => {
  const codes = [];
  for (const [jeton, projet, nom] of [
    ["autre-jeton", "atelier", "essai"], ["jeton-chloe", "atelier", "essai"], ["jeton-chloe", "inconnu", "essai"],
    ["jeton-benoit", "atelier", "essai"], ["jeton-alice", "atelier", "../essai"], ["jeton-alice", "atelier", 'a"b'],
    ["jeton-alice", "atelier", 12], ["jeton-alice", "atelier", "essai"], ["jeton-benoit", "atelier", "Essai"],
  ]) codes.push((await demanderNote(jeton, projet, nom)).status);
  assert.deepEqual(codes, [401, 403, 403, 404, 403, 400, 400, 200, 200]);
  assert.equal((await demanderNote("jeton-alice", "budget", "autre")).status, 404, "Alice y est en lecture");
  assert.equal((await demanderNote("jeton-alice", "budget", "Budget")).status, 200, "la note de projet s'ouvre toujours");
  const lire = async (jeton, nom) => (await demanderNote(jeton, "atelier", nom)).json();
  assert.deepEqual(await lire("jeton-benoit", "Essai"), await lire("jeton-alice", "essai"), "une seule note");
});

const renommer = async (jeton, projet, id, nom, description) => {
  const reponse = await fetch(`http://127.0.0.1:${PORT}/noms`, {
    method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ projet, id, nom, description }),
  });
  return [reponse.status, (await reponse.json()).erreur];
};
const lireId = async (note) => (await identifier(note)).split("/")[1];

test("seule une personne qui a le droit « modification » renomme une note", { timeout: 5_000 }, async (t) => {
  const note = await ouvrir(t, "jeton-alice", "atelier/brouillon");
  note.texte.insert(0, "Bonjour");
  (await ouvrir(t, "jeton-alice", "atelier/bilan")).texte.insert(0, "Bilan");
  await attendre(300);
  const [id, projet, budget] = await Promise.all(["atelier/brouillon", "atelier/Atelier", "budget/Budget"].map(lireId));
  const refus = [];
  for (const [jeton, ...demande] of [
    ["autre-jeton", "atelier", id, "a"], ["jeton-chloe", "atelier", id, "a"], ["jeton-benoit", "atelier", id, "a"],
    ["jeton-alice", "budget", budget, "a"], ["jeton-alice", "budget", id, "a"], ["jeton-alice", "atelier", "inconnu", "a"],
    ["jeton-alice", "atelier", id, 12], ["jeton-benoit", "atelier", projet, "a"], ["jeton-alice", "atelier", projet, "bilan"], ["jeton-alice", "atelier", projet, "BUDGET"],
    ["jeton-alice", "atelier", id, "Bilan"], ["jeton-alice", "atelier", id, "ATELIER"], ["jeton-alice", "atelier", id, "../a"], ["jeton-alice", "atelier", id, ""],
  ]) refus.push((await renommer(jeton, ...demande))[0]);
  assert.deepEqual(refus, [401, 403, 403, 403, 403, 403, 400, 403, 400, 400, 400, 400, 400, 400]);
  assert.equal((await (await demanderNote("jeton-alice", "atelier", "brouillon")).json()).id, id, "le nom n'a pas changé");
});

test("une note renommée conserve son texte, et les liens la suivent", { timeout: 15_000 }, async (t) => {
  const alice = await ouvrir(t, "jeton-alice", "atelier/avant");
  alice.texte.insert(0, "Texte");
  const ouverte = await ouvrir(t, "jeton-alice", "atelier/liens-ouverts");
  ouverte.texte.insert(0, "Voir [avant](avant.md) et [[avant]].");
  const fermee = await ouvrir(t, "jeton-alice", "atelier/liens-fermes");
  fermee.texte.insert(0, "- [Le plan](avant.md)");
  await ouvrir(t, "jeton-alice", "atelier/jamais-écrite"); // ne retient pas son nom
  await attendre(300);
  fermee.fermer();
  await attendre(300);
  const lireNotes = async () => (await (await demanderProjets("jeton-benoit")).json()).projets[0].notes;
  const trouver = async (nom) => (await lireNotes()).find((note) => note.nom === nom);
  const { modification } = await trouver("liens-fermes");

  const id = await lireId("atelier/avant");
  assert.deepEqual(await renommer("jeton-alice", "atelier", id, "Après l'été"), [200, undefined]);
  await attendre(300);
  assert.equal(ouverte.texte.toString(), "Voir [Après l'été](Apr%C3%A8s%20l'%C3%A9t%C3%A9.md) et [[Après l'été]].");
  assert.equal(ouverte.annonces(), 1, "la fenêtre est prévenue");
  assert.equal((await trouver("Après l'été")).id, id);
  assert.equal(await trouver("avant"), undefined);
  assert.deepEqual((await trouver("liens-fermes")).modification, modification, "un lien corrigé n'est pas une modification");

  alice.texte.insert(5, " suivi"); // la connexion ouverte avant le renommage reste valide
  await attendre(300);
  await arreter();
  await demarrer();
  const { nom } = await (await demanderNote("jeton-benoit", "atelier", "après l'été")).json();
  assert.equal(nom, "Après l'été", "après un redémarrage");
  assert.equal((await ouvrir(t, "jeton-benoit", "atelier/avant")).texte.toString(), "Texte suivi", "même identifiant");
  assert.equal((await ouvrir(t, "jeton-benoit", "atelier/liens-fermes")).texte.toString(), "- [Le plan](Apr%C3%A8s%20l'%C3%A9t%C3%A9.md)");
});

test("la description d'une note est écrite avec son titre, par une personne qui a le droit « modification »", { timeout: 10_000 }, async (t) => {
  const note = await ouvrir(t, "jeton-alice", "atelier/devis");
  note.texte.insert(0, "Texte");
  const projet = await ouvrir(t, "jeton-alice", "atelier/Atelier");
  await attendre(300);
  const id = await lireId("atelier/devis");
  const lireDescription = async () => (await (await demanderProjets("jeton-benoit")).json()).projets[0].notes.find((autre) => autre.id === id).description;
  const lireLigne = () => projet.texte.toString().split("\n").find((ligne) => /devis/i.test(ligne));

  assert.equal(await lireDescription(), "");
  assert.equal((await renommer("jeton-benoit", "atelier", id, "devis", "Refusée"))[0], 403, "droit « lecture »");
  assert.equal((await renommer("jeton-alice", "atelier", id, "devis", 12))[0], 400);
  assert.equal(lireLigne(), undefined, "aucun refus n'écrit dans la note de projet");

  assert.deepEqual(await renommer("jeton-alice", "atelier", id, "Devis final", "Imprimeur\n retenu"), [200, undefined]);
  await attendre(300);
  assert.equal(lireLigne(), "- [Devis final](Devis%20final.md) : Imprimeur retenu");
  assert.equal(await lireDescription(), "Imprimeur retenu");

  await renommer("jeton-alice", "atelier", id, "Devis final"); // sans description : elle ne change pas
  assert.equal(await lireDescription(), "Imprimeur retenu");
  await renommer("jeton-alice", "atelier", id, "Devis final", "");
  await attendre(300);
  assert.equal(lireLigne(), "- [Devis final](Devis%20final.md)", "la ligne reste, sans description");
});

test("un projet renommé conserve ses notes et ses droits, sans changement dans le registre", { timeout: 15_000 }, async (t) => {
  const projet = await ouvrir(t, "jeton-alice", "atelier/Atelier");
  projet.texte.insert(0, "Projet. ");
  const texte = projet.texte.toString();
  const lien = await ouvrir(t, "jeton-alice", "atelier/lien-projet");
  lien.texte.insert(0, "[Atelier](Atelier.md) et [[Atelier]]");
  await attendre(300);
  const avant = readFileSync(REGISTRE, "utf8");
  const id = await lireId("atelier/Atelier");
  assert.deepEqual(await renommer("jeton-alice", "atelier", id, "Atelier d'écriture"), [200, undefined]);
  assert.deepEqual(await renommer("jeton-alice", "atelier", id, "atelier d'écriture"), [200, undefined], "majuscule");
  await attendre(300);
  assert.equal(lien.texte.toString(), "[atelier d'écriture](atelier%20d'%C3%A9criture.md) et [[atelier d'écriture]]");
  assert.ok(projet.annonces() >= 2);

  const lire = async () => (await (await demanderProjets("jeton-benoit")).json()).projets.map(({ id: projet, nom, droit }) => [projet, nom, droit]);
  await arreter();
  await demarrer();
  assert.deepEqual(await lire(), [["atelier", "atelier d'écriture", "lecture"]]);
  assert.equal(readFileSync(REGISTRE, "utf8"), avant);
  ecrireRegistre({ alice: "modification", benoit: "lecture" });
  await attendre(DELAI_REGISTRE);
  assert.deepEqual(await lire(), [["atelier", "atelier d'écriture", "lecture"]], "registre relu");
  assert.deepEqual(await (await demanderNote("jeton-alice", "atelier", "atelier d'écriture")).json(), { id, nom: "atelier d'écriture" });
  assert.equal((await ouvrir(t, "jeton-benoit", "atelier/Atelier")).texte.toString(), texte, "même texte");
  assert.deepEqual(await renommer("jeton-alice", "atelier", id, "Atelier"), [200, undefined]);
});

test("seul le responsable renomme un projet", { timeout: 10_000 }, async (t) => {
  await ouvrir(t, "jeton-alice", "atelier/Atelier");
  const id = await lireId("atelier/Atelier");
  t.after(() => ecrireRegistre({ alice: "modification", benoit: "lecture" }));
  for (const responsable of ["benoit", null]) {
    ecrireRegistre({ alice: "modification", benoit: "modification" }, undefined, responsable);
    assert.deepEqual(await renommer("jeton-alice", "atelier", id, "Autre nom"), [403, "Seul le responsable peut modifier le titre d'un projet."]);
  }
  ecrireRegistre({ alice: "modification", benoit: "modification" }, undefined, "benoit");
  assert.deepEqual(await renommer("jeton-benoit", "atelier", id, "Autre nom"), [200, undefined]);
  assert.deepEqual(await renommer("jeton-benoit", "atelier", id, "Atelier"), [200, undefined]);
});

const creer = async (jeton, demande) => {
  const reponse = await fetch(`http://127.0.0.1:${PORT}/creations`, {
    method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ projet: "atelier", id: randomUUID(), ...demande }),
  });
  const { nom, erreur } = await reponse.json();
  return [reponse.status, nom ?? erreur];
};

test("seule une personne qui a le droit « modification » crée une nouvelle note, sous un nom libre", { timeout: 5_000 }, async (t) => {
  (await ouvrir(t, "jeton-alice", "atelier/Rapport")).texte.insert(0, "Texte");
  await attendre(300);
  const connu = await lireId("budget/Budget");
  const refus = [];
  for (const [jeton, demande] of [
    ["autre-jeton", { nom: "a" }], ["jeton-chloe", { nom: "a" }], ["jeton-benoit", { nom: "a" }], ["jeton-alice", { projet: "budget", nom: "a" }],
    ["jeton-alice", { id: connu, nom: "a" }], ["jeton-alice", { id: "../a", nom: "a" }], ["jeton-alice", { nom: 12 }],
    ["jeton-alice", { nom: "rapport" }], ["jeton-alice", { nom: "Atelier" }], ["jeton-alice", { nom: "b/a" }], ["jeton-alice", { nom: "b/a", numero: true }],
  ]) refus.push((await creer(jeton, demande))[0]);
  assert.deepEqual(refus, [401, 403, 403, 403, 403, 400, 400, 400, 400, 400, 400]);
});

test("une nouvelle note est dans la liste, même vide, et reçoit un numéro si son nom a été pris hors ligne", { timeout: 8_000 }, async (t) => {
  const projet = await ouvrir(t, "jeton-benoit", "atelier/Atelier");
  const id = randomUUID();
  assert.deepEqual(await creer("jeton-alice", { id, nom: "Rencontre", description: "Notes\ndu 8" }), [200, "Rencontre"]);
  assert.deepEqual(await creer("jeton-alice", { id, nom: "Rencontre", numero: true }), [200, "Rencontre"], "même demande");
  assert.deepEqual(await creer("jeton-alice", { nom: "rencontre", numero: true }), [200, "rencontre 2"]);
  assert.deepEqual(await creer("jeton-alice", { nom: "Rencontre", numero: true }), [200, "Rencontre 3"]);
  await attendre(300);
  assert.match(projet.texte.toString(), /## Ressources\n\n- \[Rencontre\]\(Rencontre\.md\) : Notes du 8\n/, "en tête de la section");
  assert.ok(projet.annonces() >= 3, "les fenêtres du projet sont prévenues");

  await arreter();
  await demarrer();
  const { notes } = (await (await demanderProjets("jeton-benoit")).json()).projets[0];
  const note = notes.find((autre) => autre.id === id);
  assert.deepEqual([note.nom, note.modification.nom, note.nouveau], ["Rencontre", "Alice", true]);
  assert.ok(note.enregistrement, "elle est copiée d'avance");
});

const fusionner = async (jeton, demande) => (await fetch(`http://127.0.0.1:${PORT}/fusions`, {
  method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ projet: "atelier", ...demande }),
})).status;

test("seule une personne qui a le droit « modification » fusionne deux notes", { timeout: 5_000 }, async (t) => {
  for (const nom of ["fusion-a", "fusion-b", "rencontres/fusion-c"]) (await ouvrir(t, "jeton-alice", `atelier/${nom}`)).texte.insert(0, "Texte");
  await attendre(300);
  const [id, cible, ailleurs, projet, budget] = await Promise.all(["atelier/fusion-a", "atelier/fusion-b", "atelier/rencontres/fusion-c", "atelier/Atelier", "budget/Budget"].map(lireId));
  const refus = [];
  for (const [jeton, demande] of [
    ["autre-jeton", { id, cible }], ["jeton-chloe", { id, cible }], ["jeton-benoit", { id, cible }], ["jeton-alice", { projet: "budget", id, cible }],
    ["jeton-alice", { id, cible: budget }], ["jeton-alice", { id: budget, cible }], ["jeton-alice", { id, cible: "inconnu" }],
    ["jeton-alice", { id, cible: 12 }], ["jeton-alice", { id, cible: id }], ["jeton-alice", { id: projet, cible }], ["jeton-alice", { id, cible: ailleurs }],
  ]) refus.push(await fusionner(jeton, demande));
  assert.deepEqual(refus, [401, 403, 403, 403, 403, 403, 403, 400, 400, 400, 400]);
});

test("une note fusionnée est remplacée par l'autre, et la corbeille conserve sa copie", { timeout: 15_000 }, async (t) => {
  const premiere = await ouvrir(t, "jeton-alice", "atelier/Réunion");
  premiere.texte.insert(0, "Texte d'Alice\n");
  const seconde = await ouvrir(t, "jeton-alice", "atelier/Réunion 2");
  seconde.texte.insert(0, "---\ndate: 2027-01-08\n---\nTexte de Benoît\n");
  const liens = await ouvrir(t, "jeton-alice", "atelier/liens-fusion");
  liens.texte.insert(0, "[[Réunion 2]] et [suite](R%C3%A9union%202.md)");
  const projet = await ouvrir(t, "jeton-alice", "atelier/Atelier");
  projet.texte.insert(projet.texte.length, "\n\n- [Réunion 2](R%C3%A9union%202.md) : du 8\n");
  await attendre(300);
  const [cible, id] = await Promise.all(["atelier/Réunion", "atelier/Réunion 2"].map(lireId));
  assert.equal(await fusionner("jeton-alice", { id, cible }), 200);
  await attendre(3_000); // plus que le délai d'écriture du serveur
  assert.equal(premiere.texte.toString(), "Texte d'Alice\n\nTexte de Benoît\n");
  assert.equal(liens.texte.toString(), "[[Réunion]] et [suite](R%C3%A9union.md)");
  assert.match(projet.texte.toString(), /\[Réunion\]\(R%C3%A9union\.md\) : du 8/);
  assert.equal(seconde.fermetures(), 1);

  await arreter();
  await demarrer();
  const demander = async (jeton) => (await fetch(`http://127.0.0.1:${PORT}/notes`, {
    method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ projet: "atelier", id }),
  })).json();
  assert.deepEqual(await demander("jeton-benoit"), { id: cible, nom: "Réunion" }, "la note retirée mène à l'autre");
  assert.deepEqual(await demander("jeton-chloe"), { erreur: "Accès refusé" });
  const { notes, fusions } = (await (await demanderProjets("jeton-benoit")).json()).projets[0];
  assert.deepEqual([notes.some((note) => note.id === id), fusions.map((fusion) => fusion.id)], [false, [id]]);
  assert.equal(existsSync(join(dossier, "notes", "textes", `${id}.yjs`)), false);
  assert.equal(existsSync(join(dossier, "notes", "textes", "null.yjs")), false);
  const [copie] = readdirSync(join(dossier, "corbeille", "atelier"));
  assert.match(copie, /^Réunion 2 \(\d{4}-/u);
  assert.equal(readFileSync(join(dossier, "corbeille", "atelier", copie), "utf8"), "---\ndate: 2027-01-08\n---\nTexte de Benoît\n");
});

const transmettre = async (jeton, chemin, contenu) => {
  const reponse = await fetch(`http://127.0.0.1:${PORT}${chemin}`, { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify(contenu) });
  return { code: reponse.status, ...await reponse.json() };
};

const lireNotifications = async (jeton) => (await (await fetch(`http://127.0.0.1:${PORT}/notifications`, { headers: { Authorization: `Bearer ${jeton}` } })).json()).notifications;

test("les commentaires d'une note sont transmis à ses membres, sans changer la note", { timeout: 15_000 }, async (t) => {
  const alice = await ouvrir(t, "jeton-alice", "atelier/commentée");
  alice.texte.insert(0, "Texte");
  await attendre(3_000); // plus que le délai d'écriture du serveur
  const id = await lireId("atelier/commentée");
  const commenter = (jeton, demande) => transmettre(jeton, "/commenter", { projet: "atelier", id, demande });
  const lireNote = async (jeton) => (await (await demanderProjets(jeton)).json()).projets[0].notes.find((note) => note.id === id);
  const avant = await lireNote("jeton-alice");
  assert.equal(avant.commentaires, null);

  const premier = { action: "ajouter", id: randomUUID(), texte: "Une question\u0001".padEnd(5_000, "\u0001") };
  assert.equal((await commenter("jeton-benoit", premier)).code, 200, "une personne en lecture seule commente");
  assert.equal((await commenter("jeton-benoit", premier)).conversations.length, 1, "demande reçue deux fois");
  await attendre(200);
  assert.equal(alice.annonces(), 1, "la fenêtre ouverte est prévenue une seule fois");
  alice.fermer();
  await attendre(200);
  assert.equal((await commenter("jeton-benoit", { action: "ajouter", id: randomUUID(), conversation: premier.id, texte: "Suite" })).code, 200);
  const apres = await lireNote("jeton-alice");
  assert.deepEqual([apres.modification, apres.enregistrement, apres.nouveau], [avant.modification, avant.enregistrement, false], "la note reste la même");
  assert.deepEqual([apres.commentaires.nouveau, apres.commentaires.dernier.nom], [true, "Benoît"]);
  assert.equal((await lireNote("jeton-benoit")).commentaires.nouveau, false);

  for (const [jeton, demande, code] of [
    ["autre-jeton", { projet: "atelier", id }, 401], ["jeton-chloe", { projet: "atelier", id }, 403], ["jeton-alice", { projet: "budget", id }, 403],
    ["jeton-alice", { projet: "atelier", id: "../acces" }, 403], ["jeton-alice", { projet: "atelier" }, 400],
  ]) {
    assert.equal((await transmettre(jeton, "/commentaires", demande)).code, code);
    assert.equal((await transmettre(jeton, "/commenter", { ...demande, demande: premier })).code, code);
  }
  assert.equal((await commenter("jeton-alice", undefined)).code, 400);

  await arreter();
  await demarrer();
  const { conversations } = await transmettre("jeton-alice", "/commentaires", { projet: "atelier", id });
  assert.deepEqual(conversations[0].commentaires.map(({ nom }) => nom), ["Benoît", "Benoît"]);
  assert.equal((await lireNote("jeton-alice")).commentaires.nouveau, true, "conservé après un redémarrage");
});

test("les commentaires d'une note fusionnée rejoignent l'autre note", { timeout: 10_000 }, async (t) => {
  for (const nom of ["commentée 1", "commentée 2"]) (await ouvrir(t, "jeton-alice", `atelier/${nom}`)).texte.insert(0, nom);
  await attendre(300);
  const [id, cible] = await Promise.all(["atelier/commentée 1", "atelier/commentée 2"].map(lireId));
  const demande = { action: "ajouter", id: randomUUID(), texte: "À conserver" };
  await transmettre("jeton-benoit", "/commenter", { projet: "atelier", id, demande });
  assert.equal(await fusionner("jeton-alice", { id, cible }), 200);
  const lire = async (note) => (await transmettre("jeton-alice", "/commentaires", { projet: "atelier", id: note })).conversations.map((conversation) => conversation.id);
  assert.deepEqual([await lire(cible), await lire(id)], [[demande.id], [demande.id]], "l'ancien identifiant mène à la note conservée");
  const retard = await transmettre("jeton-benoit", "/commenter", { projet: "atelier", id, demande: { action: "ajouter", id: randomUUID(), texte: "Écrit hors ligne" } });
  assert.equal(retard.conversations.length, 2);
  assert.deepEqual((await lireNotifications("jeton-alice")).filter(({ note }) => note === cible).length, 2, "les notifications suivent aussi");
});

test("les commentaires d'une note supprimée reviennent avec elle", { timeout: 15_000 }, async (t) => {
  const alice = await ouvrir(t, "jeton-alice", "atelier/À retrouver");
  alice.texte.insert(0, "Texte");
  await attendre(300);
  const note = { projet: "atelier", id: await lireId("atelier/À retrouver") };
  const demande = { action: "ajouter", id: randomUUID(), texte: "À vérifier", destinataires: ["alice", "chloe"] };
  assert.deepEqual((await transmettre("jeton-benoit", "/commenter", { ...note, demande })).conversations[0].commentaires[0].destinataires, ["Alice"], "Chloé n'est pas participante");
  assert.deepEqual((await lireNotifications("jeton-alice")).filter(({ id }) => id === demande.id).map(({ genre, noms, texte, lue }) => [genre, noms, texte, lue]), [["adresse", ["Benoît"], "À vérifier", false]]);
  assert.deepEqual([await lireNotifications("jeton-benoit"), await lireNotifications("jeton-chloe")].map((liste) => liste.some(({ id }) => id === demande.id)), [false, false], "ni l'auteur, ni une personne sans accès");
  assert.equal((await transmettre("jeton-alice", "/suppressions", note)).code, 200);
  assert.equal((await transmettre("jeton-alice", "/commentaires", note)).code, 403);
  assert.equal((await lireNotifications("jeton-alice")).some(({ id }) => id === demande.id), false);
  assert.equal((await transmettre("jeton-alice", "/restaurations", note)).code, 200);
  assert.equal((await transmettre("jeton-alice", "/commentaires", note)).conversations[0].id, demande.id);
  const { projets } = await (await demanderProjets("jeton-alice")).json();
  assert.equal(projets[0].notes.find(({ id }) => id === note.id).commentaires.dernier.nom, "Benoît");

  const [avis] = await lireNotifications("jeton-alice");
  assert.equal(avis.id, demande.id, "la notification revient aussi");
  const { notifications: [lue] } = await transmettre("jeton-alice", "/notifications", { action: "lire", conversations: [avis] });
  assert.deepEqual(lue, { ...avis, lue: true });
  assert.equal((await transmettre("jeton-alice", "/notifications", { action: "lire" })).code, 400);
  await arreter();
  await demarrer();
  assert.deepEqual((await lireNotifications("jeton-alice"))[0], lue, "conservée après un redémarrage");
});

test("une note est ajoutée à la note de projet, et sa ligne quitte « Ressources »", { timeout: 15_000 }, async (t) => {
  const projet = await ouvrir(t, "jeton-alice", "atelier/Atelier");
  const initial = projet.texte.toString();
  t.after(() => { projet.texte.delete(0, projet.texte.length); projet.texte.insert(0, initial); });
  projet.texte.delete(0, projet.texte.length);
  projet.texte.insert(0, "Texte\n\n## Documents\n\n- [Annexe](Annexe.md)\n- [Plan](Plan.md)\n");
  (await ouvrir(t, "jeton-alice", "atelier/Annexe")).texte.insert(0, "Suite, voir [[Annexe]]\n");
  await attendre(300);
  const [id, cible] = await Promise.all(["atelier/Annexe", "atelier/Atelier"].map(lireId));
  assert.equal(await fusionner("jeton-alice", { id, cible }), 200);
  await attendre(300);
  assert.equal(projet.texte.toString(), "Texte\n\nSuite, voir [[Atelier]]\n\n## Documents\n\n- [Plan](Plan.md)\n");
});

const supprimer = (jeton, demande) => envoyer("/suppressions", jeton, { projet: "atelier", ...demande });

test("seule une personne qui a le droit « modification » supprime une note, et jamais la note de projet", { timeout: 5_000 }, async (t) => {
  (await ouvrir(t, "jeton-alice", "atelier/à garder")).texte.insert(0, "Texte");
  await attendre(300);
  const [id, projet, budget] = await Promise.all(["atelier/à garder", "atelier/Atelier", "budget/Budget"].map(lireId));
  const refus = [];
  for (const [jeton, demande] of [
    ["autre-jeton", { id }], ["jeton-chloe", { id }], ["jeton-benoit", { id }], ["jeton-alice", { projet: "budget", id: budget }],
    ["jeton-alice", { id: budget }], ["jeton-alice", { id: "inconnu" }], ["jeton-alice", { id: 12 }], ["jeton-alice", { id: projet }],
  ]) refus.push((await supprimer(jeton, demande))[0]);
  assert.deepEqual(refus, [401, 403, 403, 403, 403, 403, 400, 400]);
  assert.equal((await envoyer("/notes", "jeton-alice", { projet: "atelier", id }))[0], 200, "la note existe encore");
});

test("une note supprimée va dans la corbeille, quitte « Ressources », et ses liens ne la créent pas de nouveau", { timeout: 15_000 }, async (t) => {
  const note = await ouvrir(t, "jeton-alice", "atelier/Esquisse");
  note.texte.insert(0, "Texte à supprimer\n");
  const liens = await ouvrir(t, "jeton-alice", "atelier/liens-suppression");
  liens.texte.insert(0, "Voir [[Esquisse]].");
  const projet = await ouvrir(t, "jeton-alice", "atelier/Atelier");
  const initial = projet.texte.toString();
  t.after(() => { projet.texte.delete(0, projet.texte.length); projet.texte.insert(0, initial); });
  projet.texte.delete(0, projet.texte.length);
  projet.texte.insert(0, "Texte, voir [[Esquisse]]\n\n## Documents\n\n- [Esquisse](Esquisse.md) : première version\n- [Plan](Plan.md)\n");
  await attendre(300);
  const id = await lireId("atelier/Esquisse");
  assert.deepEqual(await supprimer("jeton-alice", { id }), [200, {}]);
  assert.deepEqual(await supprimer("jeton-alice", { id }), [200, {}], "la même demande, reçue deux fois");
  await attendre(3_000); // plus que le délai d'écriture du serveur
  assert.equal(projet.texte.toString(), "Texte, voir [[Esquisse]]\n\n## Documents\n\n- [Plan](Plan.md)\n");
  assert.equal(liens.texte.toString(), "Voir [[Esquisse]].");
  assert.equal(note.fermetures(), 1);

  await arreter();
  await demarrer();
  const supprimee = [410, { erreur: "Cette note a été supprimée" }];
  for (const demande of [{ id }, { nom: "Esquisse" }, { nom: "esquisse" }]) {
    assert.deepEqual(await envoyer("/notes", "jeton-alice", { projet: "atelier", ...demande }), supprimee);
    assert.equal((await envoyer("/notes", "jeton-chloe", { projet: "atelier", ...demande }))[0], 403, "sans accès au projet, rien n'est révélé");
  }
  assert.equal((await envoyer("/creations", "jeton-alice", { projet: "atelier", id, nom: "Esquisse" }))[0], 403, "un identifiant supprimé n'est jamais repris");
  const { notes, suppressions } = (await (await demanderProjets("jeton-benoit")).json()).projets[0];
  assert.deepEqual([notes.some((autre) => autre.id === id), suppressions.map((suppression) => suppression.id)], [false, [id]]);
  assert.equal(existsSync(join(dossier, "notes", "textes", `${id}.yjs`)), false);
  const copie = readdirSync(join(dossier, "corbeille", "atelier")).find((nom) => nom.startsWith("Esquisse ("));
  assert.equal(readFileSync(join(dossier, "corbeille", "atelier", copie), "utf8"), "Texte à supprimer\n");

  const nouvelle = randomUUID();
  assert.equal((await envoyer("/creations", "jeton-alice", { projet: "atelier", id: nouvelle, nom: "Esquisse" }))[0], 200, "une nouvelle note peut prendre ce nom");
  assert.equal((await envoyer("/notes", "jeton-alice", { projet: "atelier", nom: "Esquisse" }))[1].id, nouvelle);
});

const restaurer = (jeton, id, projet = "atelier") => envoyer("/restaurations", jeton, { projet, id });
const lireSuppressions = async (jeton) => (await (await demanderProjets(jeton)).json()).projets.find(({ id }) => id === "atelier").suppressions;

test("seul le responsable supprime définitivement une note de projet, avec son historique, ses commentaires et sa copie", { timeout: 25_000 }, async (t) => {
  (await ouvrir(t, "jeton-alice", "atelier/À effacer")).texte.insert(0, "Texte à effacer");
  await attendre(3_000); // plus que le délai d'écriture du serveur
  const id = await lireId("atelier/À effacer");
  const effacer = (jeton, note = id) => envoyer("/effacements", jeton, { projet: "atelier", id: note });
  await transmettre("jeton-alice", "/commenter", { projet: "atelier", id, demande: { action: "ajouter", id: randomUUID(), texte: "À vérifier", destinataires: [] } });
  assert.equal((await effacer("jeton-alice"))[0], 410, "la note n'est pas supprimée");
  assert.equal((await supprimer("jeton-alice", { id }))[0], 200);
  const corbeille = join(dossier, "corbeille");
  const contenir = () => readdirSync(corbeille, { recursive: true }).filter((chemin) => chemin.includes(id) || chemin.includes("À effacer")).length;
  assert.ok(contenir() >= 3);
  assert.deepEqual([(await effacer("jeton-benoit"))[0], (await effacer("jeton-chloe"))[0], (await effacer("autre-jeton"))[0], (await effacer("jeton-alice", 12))[0]], [403, 403, 401, 400]);
  const decrite = (await lireSuppressions("jeton-alice")).find((suppression) => suppression.id === id);
  assert.equal(typeof decrite.effacable, "boolean");
  assert.deepEqual([await effacer("jeton-alice"), await effacer("jeton-alice")].map(([code]) => code), [200, 200], "la même demande, reçue deux fois");
  assert.equal(contenir(), 0);
  assert.equal((await restaurer("jeton-alice", id))[0], 410);
  assert.deepEqual(Object.keys((await lireSuppressions("jeton-alice")).find((suppression) => suppression.id === id)).sort(), ["empreinte", "id"], "la note est encore connue comme supprimée");
});

test("une note supprimée est restaurée avec son identifiant, son texte, son historique et sa ligne dans « Ressources »", { timeout: 25_000 }, async (t) => {
  const note = await ouvrir(t, "jeton-alice", "atelier/Parcours");
  note.texte.insert(0, "---\ntype: rencontre\ndate: 2026-01-05\ntags: [carte]\n---\nVoir [[Étapes]].\n");
  const etapes = await ouvrir(t, "jeton-alice", "atelier/Étapes");
  etapes.texte.insert(0, "Texte");
  const projet = await ouvrir(t, "jeton-alice", "atelier/Atelier");
  const initial = projet.texte.toString();
  t.after(() => { projet.texte.delete(0, projet.texte.length); projet.texte.insert(0, initial); });
  projet.texte.delete(0, projet.texte.length);
  projet.texte.insert(0, "Texte\n\n## Ressources\n\n- [Parcours](Parcours.md) : première version\n");
  await attendre(3_000); // plus que le délai d'écriture du serveur
  const [id, autre] = await Promise.all(["atelier/Parcours", "atelier/Étapes"].map(lireId));
  const lireVersions = async () => (await envoyer("/historique", "jeton-alice", { projet: "atelier", id }))[1].versions?.length;
  const versions = await lireVersions();
  assert.ok(versions > 0);
  const ancienne = Y.encodeStateAsUpdate(note.document ?? note.texte.doc); // copie d'un ordinateur hors ligne

  assert.equal((await supprimer("jeton-alice", { id }))[0], 200);
  const [decrite] = (await lireSuppressions("jeton-alice")).filter((suppression) => suppression.id === id);
  assert.deepEqual([decrite.nom, decrite.personne, decrite.type, decrite.motsCles], ["Parcours", "Alice", "rencontre", ["carte"]]);
  assert.ok(Date.now() - new Date(decrite.date) < 10_000, "date de la suppression, et non celle écrite dans la note");
  const [enLecture] = (await lireSuppressions("jeton-benoit")).filter((suppression) => suppression.id === id);
  assert.deepEqual(Object.keys(enLecture).sort(), ["empreinte", "id"], "sans le droit de restaurer, rien d'autre n'est révélé");
  assert.equal((await restaurer("jeton-benoit", id))[0], 403);
  assert.equal((await restaurer("jeton-chloe", id))[0], 403);

  await arreter(); // la note est restaurée même après un redémarrage
  await demarrer();
  assert.equal((await envoyer("/noms", "jeton-alice", { projet: "atelier", id: autre, nom: "Haltes" }))[0], 200);
  assert.deepEqual(await restaurer("jeton-alice", id), [200, { id, nom: "Parcours" }]);
  assert.deepEqual(await restaurer("jeton-alice", id), [200, { id, nom: "Parcours" }], "la même demande, reçue deux fois");
  const relue = await ouvrir(t, "jeton-alice", "atelier/Parcours");
  const attendu = "---\ntype: rencontre\ndate: 2026-01-05\ntags: [carte]\n---\nVoir [[Haltes]].\n";
  assert.equal(relue.texte.toString(), attendu, "le lien suit la note renommée entre-temps");
  Y.applyUpdate(relue.texte.doc, ancienne);
  await attendre(300);
  assert.equal(relue.texte.toString(), attendu, "une ancienne copie ne double pas le texte");
  assert.ok(await lireVersions() >= versions);
  const projetRelu = await ouvrir(t, "jeton-alice", "atelier/Atelier"); // l'autre fenêtre attend sa reconnexion
  assert.equal(projetRelu.texte.toString(), "Texte\n\n## Ressources\n\n- [Parcours](Parcours.md) : première version\n");
  assert.equal((await lireSuppressions("jeton-alice")).some((suppression) => suppression.id === id), false);
  assert.equal(existsSync(join(dossier, "corbeille", "notes", `${id}.yjs`)), false);
});

test("une note restaurée reçoit un numéro si son titre est pris", { timeout: 10_000 }, async (t) => {
  const projet = await ouvrir(t, "jeton-alice", "atelier/Atelier");
  const initial = projet.texte.toString();
  t.after(() => { projet.texte.delete(0, projet.texte.length); projet.texte.insert(0, initial); });
  const id = randomUUID();
  await envoyer("/creations", "jeton-alice", { projet: "atelier", id, nom: "Grille", description: "première" });
  await supprimer("jeton-alice", { id });
  await envoyer("/creations", "jeton-alice", { projet: "atelier", id: randomUUID(), nom: "grille" });
  assert.deepEqual(await restaurer("jeton-alice", id), [200, { id, nom: "Grille 2" }]);
  await attendre(300);
  assert.ok(projet.texte.toString().includes("- [Grille 2](Grille%202.md) : première"));
});

test("après 90 jours, le texte et l'historique d'une note supprimée sont effacés", { timeout: 10_000 }, async (t) => {
  const note = await ouvrir(t, "jeton-alice", "atelier/Périmée");
  note.texte.insert(0, "Texte à effacer\n");
  await attendre(300);
  const id = await lireId("atelier/Périmée");
  await supprimer("jeton-alice", { id });
  await arreter();
  const corbeille = join(dossier, "corbeille");
  const chemin = join(corbeille, "suppressions.json");
  const suppressions = JSON.parse(readFileSync(chemin, "utf8"));
  const { copie, empreinte } = suppressions[id];
  const fichiers = [join(corbeille, "notes", `${id}.yjs`), join(corbeille, copie), join(corbeille, "historique", id)];
  assert.deepEqual(fichiers.map((fichier) => existsSync(fichier)), [true, true, true]);
  suppressions[id].date = new Date(Date.now() - 91 * 86_400_000).toISOString();
  const [avant, copieAvant] = [randomUUID(), join(corbeille, "atelier", "Avant (2026-01-01).md")]; // suppression d'une version antérieure, sans date
  suppressions[avant] = { projet: "atelier", nom: "Avant", empreinte: "x" };
  writeFileSync(copieAvant, "Texte");
  writeFileSync(chemin, JSON.stringify(suppressions));
  await demarrer();
  assert.deepEqual(fichiers.map((fichier) => existsSync(fichier)), [false, false, false]);
  assert.deepEqual(JSON.parse(readFileSync(chemin, "utf8"))[id], { projet: "atelier", nom: "Périmée", empreinte, responsable: "alice" });
  assert.equal(existsSync(copieAvant), true);
  for (const supprimee of [id, avant]) assert.deepEqual(await restaurer("jeton-alice", supprimee), [410, { erreur: "Cette note ne peut plus être restaurée" }]);
  assert.equal((await envoyer("/notes", "jeton-alice", { projet: "atelier", id }))[0], 410, "un lien dit encore que la note a été supprimée");
});

test("à la demande, une suppression retire les liens dans les notes que la personne peut modifier seulement", { timeout: 20_000 }, async (t) => {
  t.after(() => ecrireRegistre({ alice: "modification", benoit: "lecture" }));
  ecrireRegistre({ alice: "modification", benoit: "lecture" }, { alice: "modification" });
  await attendre(DELAI_REGISTRE);
  (await ouvrir(t, "jeton-alice", "atelier/Référence")).texte.insert(0, "Texte");
  const sources = await Promise.all(["atelier/liens-retires", "budget/liens-conserves"].map((nom) => ouvrir(t, "jeton-alice", nom)));
  sources[0].texte.insert(0, "Voir [[Référence]] et [la note](R%C3%A9f%C3%A9rence.md).");
  sources[1].texte.insert(0, "Voir [la note](../atelier/R%C3%A9f%C3%A9rence.md).");
  await attendre(300);
  const id = await lireId("atelier/Référence");
  ecrireRegistre({ alice: "modification", benoit: "lecture" });
  await attendre(DELAI_REGISTRE);
  assert.equal((await supprimer("jeton-alice", { id, liens: true }))[0], 200);
  await attendre(500);
  assert.equal(sources[0].texte.toString(), "Voir Référence et la note.");
  const relue = await ouvrir(t, "jeton-alice", "budget/liens-conserves");
  assert.equal(relue.texte.toString(), "Voir [la note](../atelier/R%C3%A9f%C3%A9rence.md).");
});

test("une note qui a reçu une fusion, puis supprimée, l'est aussi pour l'ancienne note", { timeout: 5_000 }, async (t) => {
  for (const nom of ["suite-a", "suite-b"]) (await ouvrir(t, "jeton-alice", `atelier/${nom}`)).texte.insert(0, "Texte");
  await attendre(300);
  const [id, cible] = await Promise.all(["atelier/suite-a", "atelier/suite-b"].map(lireId));
  assert.equal(await fusionner("jeton-alice", { id, cible }), 200);
  assert.equal((await supprimer("jeton-alice", { id: cible }))[0], 200);
  assert.equal((await envoyer("/notes", "jeton-alice", { projet: "atelier", id }))[0], 410);
});

const demanderMentions = async (jeton, projet, id) => {
  const reponse = await fetch(`http://127.0.0.1:${PORT}/mentions`, {
    method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify({ projet, id }),
  });
  return [reponse.status, (await reponse.json()).mentions];
};

test("les mentions d'une note viennent des autres notes, ouvertes ou fermées", { timeout: 5_000 }, async (t) => {
  (await ouvrir(t, "jeton-alice", "atelier/tarifs")).texte.insert(0, "Moi-même : [[tarifs]]");
  (await ouvrir(t, "jeton-alice", "atelier/devis")).texte.insert(0, "Les tarifs, sans lien.");
  const compte = await ouvrir(t, "jeton-alice", "atelier/compte rendu");
  compte.texte.insert(0, "Revoir les [tarifs](tarifs.md) lundi.");
  await attendre(300);
  const id = await lireId("atelier/tarifs");
  const attendues = [{ projet: { id: "atelier", nom: "Atelier" }, id: await lireId("atelier/compte rendu"), nom: "compte rendu", passages: [{ avant: "Revoir les ", titre: "tarifs", apres: " lundi." }] }];
  assert.deepEqual(await demanderMentions("jeton-benoit", "atelier", id), [200, attendues], "note ouverte, personne en lecture");
  compte.fermer();
  await attendre(300);
  assert.deepEqual(await demanderMentions("jeton-benoit", "atelier", id), [200, attendues], "note fermée");
});

const envoyer = async (chemin, jeton, demande) => {
  const reponse = await fetch(`http://127.0.0.1:${PORT}${chemin}`, { method: "POST", headers: { Authorization: `Bearer ${jeton}` }, body: JSON.stringify(demande) });
  return [reponse.status, await reponse.json()];
};

test("la recherche et les mots-clés viennent seulement des notes accessibles à la personne", { timeout: 5_000 }, async (t) => {
  const releve = await ouvrir(t, "jeton-alice", "atelier/relevé");
  releve.texte.insert(0, "---\ntype: consigne\ntags: [mesures]\n---\nTexte zirconium.");
  const lire = async (jeton) => (await (await demanderProjets(jeton)).json()).projets.flatMap(({ notes }) => notes).find(({ nom }) => nom === "relevé");
  await attendre(300);
  const id = await lireId("atelier/relevé");
  const trouvee = { projet: "atelier", id, passage: { avant: "Texte ", titre: "zirconium", apres: "." } };
  assert.deepEqual(await envoyer("/recherche", "jeton-benoit", { recherche: "zirconium" }), [200, { notes: [trouvee] }], "personne en lecture");
  assert.deepEqual(await envoyer("/recherche", "jeton-chloe", { recherche: "zirconium" }), [200, { notes: [] }], "personne sans projet");
  assert.deepEqual(await envoyer("/recherche", "jeton-chloe", { recherche: "#mesures" }), [200, { notes: [] }]);
  assert.equal((await envoyer("/recherche", "autre-jeton", { recherche: "zirconium" }))[0], 401);
  for (const recherche of [undefined, 12, "a".repeat(501)]) assert.equal((await envoyer("/recherche", "jeton-alice", { recherche }))[0], 400);

  assert.deepEqual([(await lire("jeton-benoit")).type, (await lire("jeton-benoit")).motsCles], ["consigne", ["mesures"]], "note ouverte");
  releve.texte.delete(0, releve.texte.length);
  releve.texte.insert(0, "---\ntags: [relu]\n---\n");
  await attendre(300);
  assert.deepEqual((await lire("jeton-benoit")).motsCles, ["relu"]);
  releve.fermer();
  await attendre(300);
  assert.deepEqual((await lire("jeton-benoit")).motsCles, ["relu"], "note fermée");
});

test("une personne inscrite crée un projet, dont elle est responsable et seul membre", { timeout: 5_000 }, async (t) => {
  const avant = readFileSync(REGISTRE, "utf8");
  const demande = { id: randomUUID(), nom: "Carte sonore", texte: "---\netat: À commencer\n---\n" };
  assert.deepEqual(await envoyer("/creations-projets", "jeton-chloe", demande), [200, { projet: "carte-sonore", nom: "Carte sonore" }]);
  assert.deepEqual(await envoyer("/creations-projets", "jeton-chloe", demande), [200, { projet: "carte-sonore", nom: "Carte sonore" }], "même demande : un seul projet");
  assert.deepEqual((await envoyer("/creations-projets", "jeton-alice", demande))[0], 403, "l'identifiant ne donne aucun accès");
  const lister = async (jeton) => (await (await demanderProjets(jeton)).json()).projets.filter(({ id }) => id.startsWith("carte-sonore"));
  const [projet] = await lister("jeton-chloe");
  assert.deepEqual([projet.nom, projet.droit, projet.estResponsable, projet.membres, projet.suivi], ["Carte sonore", "modification", true, [{ id: "chloe", nom: "Chloé", droit: "modification" }], { etat: "À commencer" }]);
  assert.deepEqual(await lister("jeton-alice"), []);
  identifiants.set("carte-sonore", `carte-sonore/${demande.id}`);
  assert.equal((await ouvrir(t, "jeton-chloe", "carte-sonore")).droit, "read-write");
  assert.equal((await ouvrir(t, "jeton-alice", "carte-sonore")).droit, "refus");

  const refuser = async (jeton, nouvelle) => (await envoyer("/creations-projets", jeton, { id: randomUUID(), nom: "Autre", texte: "", ...nouvelle }))[0];
  assert.equal(await refuser("autre-jeton"), 401);
  assert.equal(await refuser("jeton-chloe", { nom: "carte SONORE" }), 400, "nom déjà pris");
  assert.equal(await refuser("jeton-chloe", { nom: "a/b" }), 400);
  assert.equal(await refuser("jeton-chloe", { id: "../a" }), 400);
  assert.equal(await refuser("jeton-benoit", { nom: "Carte sonore" }), 400, "un nom est unique dans tout le groupe, même sans accès au projet");
  assert.equal(readFileSync(REGISTRE, "utf8"), avant, "acces.json n'est jamais modifié");
});

test("les mentions sont refusées à une personne sans accès au projet", { timeout: 5_000 }, async () => {
  const [plan, budget] = await Promise.all(["atelier/plan", "budget/Budget"].map(lireId));
  const reponses = [];
  for (const [jeton, projet, id] of [
    ["autre-jeton", "atelier", plan], ["jeton-chloe", "atelier", plan], ["jeton-benoit", "budget", budget],
    ["jeton-benoit", "atelier", budget], ["jeton-alice", "atelier", "inconnu"], ["jeton-alice", "atelier", 12],
  ]) reponses.push(await demanderMentions(jeton, projet, id));
  assert.deepEqual(reponses, [401, 403, 403, 403, 403, 400].map((code) => [code, undefined]));
});

test("le nom d'une note ne permet plus de s'y connecter", { timeout: 5_000 }, async (t) => {
  identifiants.set("ancienne application", "atelier/plan");
  assert.equal((await ouvrir(t, "jeton-alice", "ancienne application")).droit, "refus");
});

test("le serveur ne démarre pas si le registre des titres ou celui des accès manque", { timeout: 5_000 }, async (t) => {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  mkdirSync(join(donnees, "notes", "textes"), { recursive: true });
  writeFileSync(join(donnees, "notes", "textes", "note.yjs"), "");
  const demarrer = async () => {
    const essai = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT: PORT + 1, DONNEES: donnees } });
    let message = "";
    essai.stderr.on("data", (partie) => { message += partie; });
    assert.deepEqual(await once(essai, "close"), [1, null]);
    return message;
  };
  assert.match(await demarrer(), /registre des accès manque/);
  mkdirSync(join(donnees, "registres"));
  writeFileSync(join(donnees, "registres", "acces.json"), readFileSync(REGISTRE));
  assert.match(await demarrer(), /registre des titres manque/);
});

test("un droit retiré s'applique à la connexion suivante, sans redémarrage", { timeout: 5_000 }, async (t) => {
  ecrireRegistre({ alice: "modification" });
  assert.equal((await ouvrir(t, "jeton-benoit", "atelier/plan")).droit, "refus");
});

test("une fenêtre ouverte ne reçoit plus rien après le retrait du droit", { timeout: 8_000 }, async (t) => {
  ecrireRegistre({ alice: "modification", benoit: "lecture" });
  const alice = await ouvrir(t, "jeton-alice", "atelier/retrait");
  const benoit = await ouvrir(t, "jeton-benoit", "atelier/retrait");
  ecrireRegistre({ alice: "modification" });
  await attendre(DELAI_REGISTRE);
  alice.texte.insert(0, "Texte réservé");
  await attendre(300);
  assert.equal(benoit.texte.toString(), "");
  assert.deepEqual([benoit.fermetures(), alice.fermetures()], [1, 0], "la connexion d'Alice reste ouverte");
});

test("une fenêtre ouverte n'écrit plus après le passage en lecture", { timeout: 8_000 }, async (t) => {
  ecrireRegistre({ alice: "modification", benoit: "modification" });
  const alice = await ouvrir(t, "jeton-alice", "atelier/passage");
  const benoit = await ouvrir(t, "jeton-benoit", "atelier/passage");
  ecrireRegistre({ alice: "modification", benoit: "lecture" });
  await attendre(DELAI_REGISTRE);
  benoit.texte.insert(0, "INTERDIT");
  await attendre(300);
  assert.equal(alice.texte.toString(), "");
  assert.deepEqual([benoit.fermetures(), alice.fermetures()], [1, 0]);
  assert.equal((await ouvrir(t, "jeton-benoit", "atelier/passage")).droit, "readonly");
});

test("un jeton remplacé ferme la fenêtre ouverte avec l'ancien jeton", { timeout: 8_000 }, async (t) => {
  ecrireRegistre({ alice: "modification", benoit: "lecture" });
  const benoit = await ouvrir(t, "jeton-benoit", "atelier/plan");
  const registre = readFileSync(REGISTRE, "utf8");
  writeFileSync(REGISTRE, registre.replace(calculerEmpreinte("jeton-benoit"), calculerEmpreinte("nouveau-jeton")));
  await attendre(DELAI_REGISTRE);
  assert.equal(benoit.fermetures(), 1);
  assert.equal((await ouvrir(t, "jeton-benoit", "atelier/plan")).droit, "refus");
  assert.equal((await ouvrir(t, "nouveau-jeton", "atelier/plan")).droit, "readonly");
});

test("un lien d'un autre projet compte et suit le renommage, sans rien révéler à une personne sans accès", { timeout: 10_000 }, async (t) => {
  ecrireRegistre({ alice: "modification", benoit: "modification" }, { alice: "modification", chloe: "modification" });
  await attendre(DELAI_REGISTRE);
  (await ouvrir(t, "jeton-alice", "atelier/salles")).texte.insert(0, "Trois salles.");
  const chloe = await ouvrir(t, "jeton-chloe", "budget/dépenses");
  chloe.texte.insert(0, "Selon les [salles](../atelier/salles.md).");
  await attendre(300);
  const id = await lireId("atelier/salles");
  const mention = { projet: { id: "budget", nom: "Budget" }, id: await lireId("budget/dépenses"), nom: "dépenses", passages: [{ avant: "Selon les ", titre: "salles", apres: "." }] };
  assert.deepEqual(await demanderMentions("jeton-alice", "atelier", id), [200, [mention]]);
  assert.deepEqual(await demanderMentions("jeton-benoit", "atelier", id), [200, []], "Benoît n'est pas membre de Budget");

  assert.deepEqual(await renommer("jeton-alice", "atelier", id, "locaux"), [200, undefined]);
  await attendre(300);
  assert.equal(chloe.texte.toString(), "Selon les [locaux](../atelier/locaux.md).");
});

const demanderVersions = async (jeton, id, projet = "atelier") => {
  const [code, { versions }] = await envoyer("/historique", jeton, { projet, id });
  return [code, versions?.map(({ personnes, depart }) => (depart ? "départ" : personnes.join(", ")))];
};
const lireTextes = async (id) => {
  const [, { versions }] = await envoyer("/historique", "jeton-alice", { projet: "atelier", id });
  return Promise.all(versions.map(async ({ version }) => (await envoyer("/versions", "jeton-alice", { projet: "atelier", id, version }))[1]));
};

test("l'historique est offert à toute personne qui a accès à la note, et refusé aux autres", { timeout: 12_000 }, async (t) => {
  ecrireRegistre({ alice: "modification", benoit: "modification" });
  await attendre(DELAI_REGISTRE);
  const alice = await ouvrir(t, "jeton-alice", "atelier/séance");
  const benoit = await ouvrir(t, "jeton-benoit", "atelier/séance");
  alice.texte.insert(0, "Bonjour");
  await attendre(200);
  benoit.texte.insert(7, " à tous");
  await attendre(3_000); // plus que le délai d'écriture du serveur
  ecrireRegistre({ alice: "modification", benoit: "lecture" });
  await attendre(DELAI_REGISTRE);

  const id = await lireId("atelier/séance");
  assert.deepEqual(await demanderVersions("jeton-benoit", id), [200, ["Alice, Benoît"]], "personne en lecture");
  const [, { versions: [{ version }] }] = await envoyer("/historique", "jeton-benoit", { projet: "atelier", id });
  assert.deepEqual(await envoyer("/versions", "jeton-benoit", { projet: "atelier", id, version }), [200, { texte: "Bonjour à tous", precedent: null, conversations: [], exclusions: [] }]);
  assert.equal((await envoyer("/retablissements", "jeton-benoit", { projet: "atelier", id, version }))[0], 403, "personne en lecture");

  const budget = await lireId("budget/Budget");
  const refus = [];
  for (const [jeton, demande] of [
    ["autre-jeton", { projet: "atelier", id }], ["jeton-chloe", { projet: "atelier", id }], ["jeton-alice", { projet: "budget", id }],
    ["jeton-benoit", { projet: "budget", id: budget }], ["jeton-alice", { projet: "atelier", id: "../notes" }], ["jeton-alice", { projet: "atelier", id: 12 }],
  ]) {
    refus.push(await Promise.all(["/historique", "/versions", "/retablissements"].map(async (route) => (await envoyer(route, jeton, { ...demande, version }))[0])));
  }
  assert.deepEqual(refus, [401, 403, 403, 403, 403, 400].map((code) => [code, code, code]));
  for (const inconnue of ["../../acces", "2027-01-08T14-00-00-000Z", undefined]) {
    for (const route of ["/versions", "/retablissements"]) {
      assert.equal((await envoyer(route, "jeton-alice", { projet: "atelier", id, version: inconnue }))[0], 404);
    }
  }
});

test("une version rétablie remplace le texte, au nom de la personne, avec les noms actuels des notes", { timeout: 12_000 }, async (t) => {
  ecrireRegistre({ alice: "modification", benoit: "modification" });
  await attendre(DELAI_REGISTRE);
  (await ouvrir(t, "jeton-alice", "atelier/salle")).texte.insert(0, "Au 2e étage.");
  const alice = await ouvrir(t, "jeton-alice", "atelier/visite");
  alice.texte.insert(0, "Voir [salle](salle.md) à 9 h.");
  await attendre(300);
  const [id, salle] = await Promise.all(["atelier/visite", "atelier/salle"].map(lireId));
  assert.equal((await renommer("jeton-alice", "atelier", salle, "local"))[0], 200); // la correction du lien termine la séance
  await attendre(300);
  alice.texte.delete(0, alice.texte.length);
  alice.texte.insert(0, "Visite annulée.");
  await attendre(300);
  const [, { versions }] = await envoyer("/historique", "jeton-benoit", { projet: "atelier", id });
  const { version } = versions.at(-1);
  const [, { exclusions, ...lue }] = await envoyer("/versions", "jeton-benoit", { projet: "atelier", id, version });
  assert.equal(exclusions.length, 1, "les commentaires écrits depuis la version suivante n'en font pas partie");
  assert.deepEqual(lue, { conversations: [], texte: "Voir [salle](salle.md) à 9 h.", precedent: null, retabli: "Voir [local](local.md) à 9 h." });

  assert.deepEqual(await envoyer("/retablissements", "jeton-benoit", { projet: "atelier", id, version }), [200, {}]);
  await attendre(300);
  assert.equal(alice.texte.toString(), "Voir [local](local.md) à 9 h.", "fenêtre ouverte d'une autre personne");
  assert.deepEqual(await demanderVersions("jeton-alice", id), [200, ["Benoît", "Alice", "", "Alice"]]);
  assert.deepEqual((await lireTextes(id))[1].texte, "Visite annulée.", "le texte remplacé reste dans l'historique");

  assert.equal((await envoyer("/retablissements", "jeton-benoit", { projet: "atelier", id, version }))[0], 200);
  assert.equal((await demanderVersions("jeton-alice", id))[1].length, 4, "la note a déjà ce texte : aucune version de plus");
});

test("une correction de liens forme une version sans nom, et une fusion porte celui de la personne", { timeout: 12_000 }, async (t) => {
  ecrireRegistre({ alice: "modification", benoit: "modification" });
  await attendre(DELAI_REGISTRE);
  (await ouvrir(t, "jeton-alice", "atelier/horaire")).texte.insert(0, "Le 8.");
  assert.equal((await creer("jeton-benoit", { nom: "annexe horaire" }))[0], 200); // seul le responsable de la note retirée la fusionne
  (await ouvrir(t, "jeton-benoit", "atelier/annexe horaire")).texte.insert(0, "Suite.");
  (await ouvrir(t, "jeton-alice", "atelier/renvoi")).texte.insert(0, "Voir [horaire](horaire.md).");
  await attendre(300); // moins que le délai d'écriture : le texte de la séance est conservé avant la correction
  const [id, annexe, renvoi] = await Promise.all(["atelier/horaire", "atelier/annexe horaire", "atelier/renvoi"].map(lireId));
  assert.equal((await renommer("jeton-alice", "atelier", id, "agenda"))[0], 200);
  assert.deepEqual(await demanderVersions("jeton-alice", renvoi), [200, ["", "Alice"]]);
  assert.deepEqual((await lireTextes(renvoi)).map(({ texte, precedent }) => ({ texte, precedent })), [
    { texte: "Voir [agenda](agenda.md).", precedent: "Voir [horaire](horaire.md)." }, { texte: "Voir [horaire](horaire.md).", precedent: null },
  ]);

  assert.equal(await fusionner("jeton-benoit", { id: annexe, cible: id }), 200);
  assert.deepEqual(await demanderVersions("jeton-alice", id), [200, ["Benoît", "Alice"]]);
  assert.equal((await demanderVersions("jeton-alice", annexe))[0], 403, "la note retirée n'a plus d'historique dans l'application");
  assert.equal(readdirSync(join(dossier, "corbeille", "historique", annexe)).length, 1);
  assert.equal(existsSync(join(dossier, "notes", "historique", annexe)), false);
  const noms = JSON.parse(readFileSync(join(dossier, "notes", "historique", "noms.json"), "utf8")).slice(-2);
  assert.deepEqual(noms.map(({ note, ancien, nouveau }) => [note, ancien, nouveau]), [[id, "horaire", "agenda"], [annexe, "annexe horaire", "agenda"]]);
});

test("les versions restent après un redémarrage, et une note chiffrée n'en conserve aucune", { timeout: 20_000 }, async (t) => {
  const avant = await ouvrir(t, "jeton-alice", "atelier/salaires");
  avant.texte.insert(0, "Premier");
  await attendre(300); // moins que le délai d'écriture : l'arrêt doit tout écrire
  avant.fermer();
  await arreter();
  await demarrer();
  const id = await lireId("atelier/salaires");
  const apres = await ouvrir(t, "jeton-alice", "atelier/salaires");
  apres.texte.insert(7, " et second");
  await attendre(3_000);
  assert.deepEqual((await lireTextes(id)).map(({ texte }) => texte), ["Premier et second", "Premier"]);
  apres.fermer();

  await arreter();
  const notes = JSON.parse(readFileSync(situerRegistre(dossier, "notes"), "utf8"));
  remplacerFichier(situerRegistre(dossier, "notes"), JSON.stringify({ ...notes, [id]: { ...notes[id], chiffree: true } }));
  await demarrer();
  assert.equal(existsSync(join(dossier, "notes", "historique", id)), false, "effacées au démarrage");
  (await ouvrir(t, "jeton-alice", "atelier/salaires")).texte.insert(0, "Encore ");
  await attendre(3_000);
  assert.equal(existsSync(join(dossier, "notes", "historique", id)), false);
  assert.deepEqual(await demanderVersions("jeton-alice", id), [200, []]);
});

test("un contributeur fusionne seulement une note dont il est responsable", { timeout: 8_000 }, async () => {
  ecrireRegistre({ alice: "modification", benoit: "modification" });
  await attendre(DELAI_REGISTRE);
  const [alice, benoit] = [randomUUID(), randomUUID()];
  assert.equal((await creer("jeton-alice", { id: alice, nom: "Fusion d'Alice" }))[0], 200);
  assert.equal((await creer("jeton-benoit", { id: benoit, nom: "Fusion de Benoît" }))[0], 200);
  assert.equal(await fusionner("jeton-benoit", { id: alice, cible: benoit }), 403);
  assert.equal(await fusionner("jeton-benoit", { id: benoit, cible: alice }), 200);
  ecrireRegistre({ alice: "modification", benoit: "lecture" });
  await attendre(DELAI_REGISTRE);
});
