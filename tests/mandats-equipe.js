// Vérifie les mandats de l'équipe sur le serveur : création, accès, classement d'un projet et mandat déjà écrit sur un ordinateur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { calculerEmpreinte } from "../src/server/acces.js";
import { classerProjet, creerMandat, creerNote, creerProjet, demanderMentions, demanderNote, demanderProjets, demanderRecherche, modifierAcces, nommerResponsable, renommerNote, supprimerNote } from "../src/shared/projets.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4372;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const REGISTRE = JSON.stringify({
  personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy") },
  projets: { guide: { nom: "Guide", responsable: "alice", membres: { alice: "modification" } } },
});
const TEXTE = `---
type: mandat
creation: 2026-12-24
etat: En attente
tags: [entrevues]
commentaire: Commentaire réservé
projet: "[[Guide]]"
---

Texte réservé.
`;

async function preparer(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  remplacerFichier(situerRegistre(donnees, "acces"), REGISTRE);
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => {
    serveur.kill();
    await once(serveur, "exit");
    rmSync(donnees, { recursive: true });
  });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  const id = randomUUID();
  const { projet: mandat } = await creerMandat(ADRESSE, "jeton-alice", { id, nom: "Histoire orale", texte: TEXTE });
  return { donnees, id, mandat };
}
const lister = (id) => demanderProjets(ADRESSE, `jeton-${id}`);
const lireProjets = async (id) => (await lister("alice")).mandats.find((mandat) => mandat.id === id).suivi.projets ?? [];

test("les membres du groupe voient un mandat dans la liste, et seuls ses participants l'ouvrent", { timeout: 15_000 }, async (t) => {
  const { donnees, id, mandat } = await preparer(t);
  const alice = await lister("alice");
  assert.deepEqual(alice.projets.map(({ nom }) => nom), ["Guide"], "un mandat n'est pas parmi les projets");
  assert.deepEqual(alice.mandats.map(({ nom, sorte, droit, estResponsable }) => [nom, sorte, droit, estResponsable]), [["Histoire orale", "mandat", "modification", true]]);
  const benoit = await lister("benoit");
  assert.deepEqual([benoit.mandats, benoit.autres.map(({ nom }) => nom)], [[], ["Guide"]]);
  const [{ modification, ...affiche }] = benoit.autresMandats;
  assert.match(modification.date, /^\d{4}-/);
  assert.deepEqual(Object.keys(modification), ["date"]);
  assert.deepEqual(affiche, {
    id: mandat, nom: "Histoire orale", sorte: "mandat", visibilite: "titre", droit: null, estResponsable: false, responsable: "Alice Martin",
    membres: [{ id: "alice", nom: "Alice Martin", droit: "modification" }],
    suivi: { etat: "En attente", motsCles: ["entrevues"], projets: ["Guide"] },
  });
  assert.doesNotMatch(JSON.stringify(benoit), /réservé/);
  assert.equal((await demanderNote(ADRESSE, "jeton-benoit", { projet: mandat, id })).refus, true);
  assert.deepEqual(await demanderRecherche(ADRESSE, "jeton-benoit", "réservé"), { notes: [] });
  assert.equal((await demanderRecherche(ADRESSE, "jeton-alice", "réservé")).notes[0].id, id);
  assert.ok((await demanderMentions(ADRESSE, "jeton-benoit", { projet: mandat, id })).erreur);

  assert.match(await modifierAcces(ADRESSE, "jeton-benoit", { projet: mandat, personnes: ["benoit"], droit: "lecture" }), /accès de ce mandat/);
  assert.equal(await modifierAcces(ADRESSE, "jeton-alice", { projet: mandat, personnes: ["benoit"], droit: "modification" }), undefined);
  assert.equal(await nommerResponsable(ADRESSE, "jeton-alice", { projet: mandat, responsable: "benoit" }), undefined);
  assert.equal(JSON.parse(readFileSync(situerRegistre(donnees, "projets"), "utf8"))[mandat].sorte, "mandat", "un changement d'accès n'en fait pas un projet");
  assert.equal((await lister("benoit")).mandats[0].estResponsable, true);
});

test("deux personnes ont chacune un mandat du même titre, et une même personne n'en a qu'un", { timeout: 15_000 }, async (t) => {
  const { id, mandat } = await preparer(t);
  const creer = (jeton, nom) => creerMandat(ADRESSE, `jeton-${jeton}`, { id: randomUUID(), nom, texte: "" });
  const autre = await creer("benoit", "Histoire orale");
  assert.equal(autre.nom, "Histoire orale");
  assert.notEqual(autre.projet, mandat);
  const alice = await lister("alice");
  assert.deepEqual([...alice.mandats, ...alice.autresMandats].map(({ nom, responsable }) => [nom, responsable]), [["Histoire orale", "Alice Martin"], ["Histoire orale", "Benoît Roy"]]);
  assert.match(await demanderNote(ADRESSE, "jeton-alice", { projet: mandat, id }).then(({ nom }) => nom), /Histoire orale/, "le mandat d'Alice ne change pas");

  assert.equal((await creer("benoit", "histoire orale")).erreur, "Vous avez déjà un mandat portant ce titre.");
  assert.match((await creer("benoit", "../x")).erreur, /caractères/);
  assert.ok((await creer("benoit", "Guide")).projet, "nom d'un projet");
  assert.ok((await creerProjet(ADRESSE, "jeton-benoit", { id: randomUUID(), nom: "Histoire orale", texte: "" })).projet);
  assert.deepEqual(await creerMandat(ADRESSE, "jeton-alice", { id, nom: "Histoire orale", texte: TEXTE }), { projet: mandat, nom: "Histoire orale" }, "la même demande ne crée qu'un mandat");
  assert.equal(await renommerNote(ADRESSE, "jeton-alice", { projet: mandat, id, nom: "GUIDE" }), undefined, "titre d'un mandat de Benoît");
  await creer("alice", "Mémoire");
  assert.equal(await renommerNote(ADRESSE, "jeton-alice", { projet: mandat, id, nom: "mémoire" }), "Vous avez déjà un mandat portant ce titre.");
  assert.match(await supprimerNote(ADRESSE, "jeton-alice", { projet: mandat, id }), /supprimée avec ce mandat, au bas de sa page « Réglages »/);
});

test("un mandat contient des ressources, que ses participants lisent selon leur accès, et qui se suppriment", { timeout: 15_000 }, async (t) => {
  const { id, mandat } = await preparer(t);
  const ressource = randomUUID();
  assert.equal((await creerNote(ADRESSE, "jeton-alice", { projet: mandat, id: ressource, nom: "Grille" })).nom, "Grille");
  assert.ok((await creerNote(ADRESSE, "jeton-benoit", { projet: mandat, id: randomUUID(), nom: "Autre" })).refus);
  assert.deepEqual((await lister("alice")).mandats[0].notes.map(({ nom }) => nom).sort(), ["Grille", "Histoire orale"]);
  assert.doesNotMatch(JSON.stringify(await lister("benoit")), /Grille/, "un membre qui ne participe pas au mandat ne connaît pas sa ressource");
  await modifierAcces(ADRESSE, "jeton-alice", { projet: mandat, personnes: ["benoit"], droit: "lecture" });
  assert.equal((await demanderNote(ADRESSE, "jeton-benoit", { projet: mandat, id: ressource })).nom, "Grille");
  assert.equal(await supprimerNote(ADRESSE, "jeton-alice", { projet: mandat, id: ressource }), undefined);
  assert.match(await supprimerNote(ADRESSE, "jeton-alice", { projet: mandat, id }), /supprimée avec ce mandat/);
  assert.equal((await lister("alice")).mandats[0].etat ?? (await lister("alice")).mandats[0].suivi.etat, "En attente", "le suivi vient de la note du mandat");
});

test("une personne ne devient pas responsable de deux mandats du même titre", { timeout: 15_000 }, async (t) => {
  const { mandat } = await preparer(t);
  await creerMandat(ADRESSE, "jeton-benoit", { id: randomUUID(), nom: "Histoire orale", texte: "" });
  await modifierAcces(ADRESSE, "jeton-alice", { projet: mandat, personnes: ["benoit"], droit: "modification" });
  assert.equal(await nommerResponsable(ADRESSE, "jeton-alice", { projet: mandat, responsable: "benoit" }), "Benoît Roy a déjà un mandat portant ce titre.");
  assert.equal((await lister("alice")).mandats.find(({ id }) => id === mandat).responsable, "Alice Martin");
});

test("un projet se classe dans les mandats où la personne peut écrire", { timeout: 15_000 }, async (t) => {
  const { mandat } = await preparer(t);
  const { projet: formation } = await creerMandat(ADRESSE, "jeton-alice", { id: randomUUID(), nom: "Formation", texte: "---\ntype: mandat\n---\n" });
  const { projet: balado } = await creerProjet(ADRESSE, "jeton-benoit", { id: randomUUID(), nom: "Balado", texte: "" });
  const classer = (jeton, demande) => classerProjet(ADRESSE, `jeton-${jeton}`, { ajouts: [], retraits: [], ...demande });
  assert.equal(await classer("alice", { projet: "guide", ajouts: [formation], retraits: [mandat] }), undefined);
  assert.deepEqual([await lireProjets(formation), await lireProjets(mandat)], [["Guide"], []]);
  assert.equal(await classer("alice", { projet: "guide", ajouts: [formation] }), undefined);
  assert.deepEqual(await lireProjets(formation), ["Guide"], "un projet n'est nommé qu'une fois");

  assert.equal(await classer("alice", { projet: balado, ajouts: [formation] }), "Accès refusé", "projet sans accès");
  assert.equal(await classer("benoit", { projet: balado, ajouts: [formation] }), "Accès refusé", "mandat sans accès");
  await modifierAcces(ADRESSE, "jeton-alice", { projet: formation, personnes: ["benoit"], droit: "lecture" });
  assert.equal(await classer("benoit", { projet: balado, ajouts: [formation] }), "Accès refusé", "mandat en lecture");
  await modifierAcces(ADRESSE, "jeton-alice", { projet: formation, personnes: ["benoit"], droit: "modification" });
  assert.equal(await classer("benoit", { projet: balado, ajouts: [formation] }), undefined);
  assert.deepEqual(await lireProjets(formation), ["Guide", "Balado"]);
  assert.equal(await classer("alice", { projet: formation, ajouts: [mandat] }), "Accès refusé", "un mandat ne se classe pas");
  assert.match(await classer("alice", { projet: "guide", ajouts: "x" }), /incomplète/);

  const { projets } = await lister("benoit");
  const note = projets.find(({ id }) => id === balado).notes[0].id;
  assert.equal(await renommerNote(ADRESSE, "jeton-benoit", { projet: balado, id: note, nom: "Balado des archives" }), undefined);
  assert.deepEqual(await lireProjets(formation), ["Guide", "Balado des archives"], "le mandat suit le nouveau nom du projet");
});

test("un mandat déjà écrit sur un ordinateur reçoit un numéro si la personne a déjà ce titre", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  const envoyer = (jeton, demande) => creerMandat(ADRESSE, `jeton-${jeton}`, { nom: "Histoire orale", texte: TEXTE, numero: true, ...demande });
  const id = randomUUID();
  const { projet, nom } = await envoyer("alice", { id });
  assert.equal(nom, "Histoire orale 2");
  assert.deepEqual(await envoyer("alice", { id }), { projet, nom }, "la même demande ne crée qu'un mandat");
  assert.equal((await envoyer("benoit", { id: randomUUID() })).nom, "Histoire orale", "titre d'un mandat d'Alice");
  assert.equal((await lister("alice")).mandats.length, 2);
});
