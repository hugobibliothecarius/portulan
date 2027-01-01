// Vérifie les commentaires et l'historique d'une note que les membres du groupe lisent sans y participer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { calculerEmpreinte } from "../src/server/acces.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerCommentaires, situerHistorique, situerRegistre } from "../src/server/fichiers-serveur.js";
import { listerOublies } from "../src/server/originaux.js";
import { ESPACE } from "../src/shared/espace.js";
import { commenterNote, demanderCommentaires, demanderNotifications, demanderProjets, demanderVersion, demanderVersions, envoyerVisible, modifierVisibilite, modifierVisibiliteProjet, partagerNote, retablirVersion, retirerMembre } from "../src/shared/projets.js";

const PORT = 4398;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const TEXTE = "---\ntype: idee\ncategorie: Atelier\n---\n\nPremière phrase.\n";

async function preparer(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Gagnon") }, projets: {} }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: [], retires: [] }));
  let serveur;
  async function demarrer() {
    serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
    let journal = "";
    serveur.stdout.on("data", (texte) => { journal += texte; });
    while (!journal.includes("Serveur prêt")) await attendre(20);
  }
  async function arreter() {
    serveur.kill();
    await once(serveur, "exit");
  }
  await demarrer();
  t.after(async () => {
    await arreter();
    rmSync(donnees, { recursive: true });
  });
  await modifierVisibilite(ADRESSE, "jeton-alice", { type: "idees", niveau: "note" });
  return { donnees, demarrer, arreter };
}
const lister = (qui) => demanderProjets(ADRESSE, `jeton-${qui}`);
const envoyer = (source, demande, qui = "benoit") => envoyerVisible(ADRESSE, `jeton-${qui}`, { source, type: "idees", nom: "Carte sonore", texte: TEXTE, niveau: "note", ...demande });
const lireVersions = async (qui, note) => (await demanderVersions(ADRESSE, `jeton-${qui}`, note)).versions;
const lireTextes = async (qui, note) => Promise.all((await lireVersions(qui, note)).map(async ({ version }) => (await demanderVersion(ADRESSE, `jeton-${qui}`, { ...note, version })).texte));
const commenter = (qui, note, demande) => commenterNote(ADRESSE, `jeton-${qui}`, note, { action: "ajouter", id: randomUUID(), ...demande });
const lireCommentaires = async (qui, note) => (await demanderCommentaires(ADRESSE, `jeton-${qui}`, note)).conversations?.map(({ commentaires }) => commentaires.map(({ nom, texte }) => `${nom} : ${texte}`));
const lireAvis = async (qui) => (await demanderNotifications(ADRESSE, `jeton-${qui}`)).notifications.map(({ projet, note, genre, nomNote }) => [projet, note, genre, ...(nomNote ? [nomNote] : [])]);
// Place où un membre lit la copie d'une note de Benoît.
async function trouverCopie(qui) {
  const { id: projet, notes: [note] } = (await lister(qui)).espacesVisibles.find(({ responsable }) => responsable === "Benoît Roy");
  return { projet, id: note.id };
}

test("les membres voient l'historique d'une note depuis qu'ils la lisent, sans pouvoir la restaurer", { timeout: 20_000 }, async (t) => {
  const { donnees } = await preparer(t);
  const source = randomUUID();
  await envoyer(source, { niveau: "titre" });
  const copie = await trouverCopie("chloe");
  assert.ok((await demanderVersions(ADRESSE, "jeton-chloe", copie)).erreur, "elle ne lit que le titre");
  await envoyer(source);
  await envoyer(source, { texte: `${TEXTE}Suite.\n` });
  await envoyer(source, { texte: `${TEXTE}Suite et fin.\n` });
  assert.deepEqual(await lireTextes("chloe", copie), [`${TEXTE}Suite et fin.\n`, TEXTE], "une séance forme une version");
  const [derniere] = await lireVersions("chloe", copie);
  assert.deepEqual(derniere.personnes, ["Benoît Roy"]);
  assert.equal((await demanderVersion(ADRESSE, "jeton-chloe", { ...copie, version: derniere.version })).retabli, undefined);
  assert.ok(await retablirVersion(ADRESSE, "jeton-chloe", { ...copie, version: derniere.version }));

  await envoyer(source, { niveau: "invisible" });
  assert.deepEqual(readdirSync(situerHistorique(donnees)).filter((nom) => nom === source), [], "le serveur ne conserve aucun texte que personne ne lit");
  await envoyer(source, { texte: "Nouveau départ." });
  assert.deepEqual(await lireTextes("chloe", await trouverCopie("chloe")), ["Nouveau départ."]);
});

test("un membre commente une note qu'il lit seulement, et son auteur lui répond", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  const source = randomUUID();
  const original = { projet: ESPACE, id: source };
  assert.ok((await demanderCommentaires(ADRESSE, "jeton-benoit", original)).erreur, "le serveur ne connaît pas la note");
  await envoyer(source);
  const copie = await trouverCopie("chloe");
  const conversation = randomUUID();
  assert.equal((await commenter("chloe", copie, { id: conversation, texte: "Une question" })).erreur, undefined);
  assert.deepEqual(await lireAvis("benoit"), [[ESPACE, source, "commentaire", "Idées/Carte sonore"]]);
  assert.deepEqual(await lireAvis("alice"), [], "les autres membres ne sont pas avisés de chaque commentaire");
  const [suivie] = (await lister("benoit")).suivies;
  assert.deepEqual([suivie.id, suivie.estLisible, suivie.commentaires.dernier.nom], [source, true, "Chloé Gagnon"]);
  assert.equal((await commenter("benoit", original, { conversation, texte: "@Alice Martin Une réponse", destinataires: ["alice"] })).erreur, undefined);
  assert.deepEqual([await lireAvis("chloe"), await lireAvis("alice")], [[[copie.projet, copie.id, "reponse"]], [[copie.projet, copie.id, "adresse"]]]);
  for (const [qui, note] of [["alice", copie], ["chloe", copie], ["benoit", original]]) assert.deepEqual(await lireCommentaires(qui, note), [["Chloé Gagnon : Une question", "Benoît Roy : @Alice Martin Une réponse"]]);
  assert.equal((await lister("chloe")).espacesVisibles[0].notes[0].commentaires.dernier.nom, "Benoît Roy");

  // Un lecteur résout et supprime seulement ce qu'il a écrit. L'auteur de la note en est le responsable.
  assert.equal((await commenter("alice", copie, { action: "resoudre", id: conversation })).statut, 403);
  assert.equal((await commenter("alice", copie, { action: "supprimer", id: conversation })).statut, 403);
  assert.equal((await commenter("benoit", original, { action: "resoudre", id: conversation })).erreur, undefined);

  // La note se ferme aux membres, puis se rouvre : l'auteur conserve les commentaires, et les membres les retrouvent.
  await envoyer(source, { niveau: "titre" });
  assert.ok((await demanderCommentaires(ADRESSE, "jeton-chloe", await trouverCopie("chloe"))).erreur);
  assert.deepEqual([(await lireCommentaires("benoit", original)).length, await lireAvis("chloe")], [1, []]);
  assert.equal((await lister("benoit")).suivies[0].estLisible, false);
  await envoyer(source);
  assert.equal((await lireCommentaires("chloe", await trouverCopie("chloe"))).length, 1);
});

test("l'identifiant de la note d'une autre personne ne donne accès à rien", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  const source = randomUUID();
  await envoyer(source);
  await commenter("chloe", await trouverCopie("chloe"), { texte: "Une question" });
  await envoyer(source, { nom: "Autre" }, "alice");
  const { id: projet, notes: [{ id }] } = (await lister("chloe")).espacesVisibles.find(({ responsable }) => responsable === "Alice Martin");
  assert.ok((await demanderCommentaires(ADRESSE, "jeton-chloe", { projet, id })).erreur);
  assert.ok((await demanderVersions(ADRESSE, "jeton-chloe", { projet, id })).erreur);
  assert.ok((await demanderCommentaires(ADRESSE, "jeton-alice", { projet: ESPACE, id: source })).erreur);
  assert.ok((await partagerNote(ADRESSE, "jeton-alice", { id: source, type: "idees", nom: "Autre", texte: "", niveau: "note", participants: { chloe: "lecture" } })).erreur);
  const { projet: partage } = await partagerNote(ADRESSE, "jeton-benoit", { id: source, type: "idees", nom: "Carte sonore", texte: TEXTE, niveau: "note", participants: { chloe: "lecture" } });
  assert.ok(partage);
  assert.ok((await demanderCommentaires(ADRESSE, "jeton-chloe", { projet, id })).erreur, "la note est maintenant sur le serveur");
});

test("une note partagée conserve l'historique et les commentaires que les membres avaient", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  const source = randomUUID();
  await envoyer(source);
  const copie = await trouverCopie("alice");
  await commenter("alice", copie, { texte: "Avant" });
  const { projet } = await partagerNote(ADRESSE, "jeton-benoit", { id: source, type: "idees", nom: "Carte sonore", texte: `${TEXTE}Suite.\n`, niveau: "note", participants: { chloe: "lecture" } });
  const note = { projet, id: source };
  assert.deepEqual((await lister("benoit")).suivies, []);
  assert.deepEqual((await lireVersions("benoit", note)).map(({ copie: estCopie, depart }) => [estCopie, depart]), [[undefined, false], [true, false]], "l'auteur a déjà la première sur son appareil");
  await commenter("chloe", note, { texte: "Après" });
  for (const [qui, place] of [["benoit", note], ["chloe", note], ["alice", copie]]) assert.deepEqual(await lireCommentaires(qui, place), [["Alice Martin : Avant"], ["Chloé Gagnon : Après"]]);
  assert.deepEqual(await lireTextes("alice", copie), [`${TEXTE}Suite.\n`, TEXTE]);
  assert.equal(await modifierVisibiliteProjet(ADRESSE, "jeton-benoit", { projet, niveau: "invisible" }), undefined);
  assert.equal((await lireVersions("chloe", note)).length, 2, "les participants conservent l'historique");
});

test("les commentaires d'une note supprimée, ou d'un membre retiré, quittent le serveur", { timeout: 20_000 }, async (t) => {
  const { donnees, demarrer, arreter } = await preparer(t);
  const source = randomUUID();
  await envoyer(source);
  await commenter("chloe", await trouverCopie("chloe"), { texte: "Une question" });
  await envoyer(source, { niveau: "invisible", supprimee: true });
  assert.equal((await lister("benoit")).suivies[0].estSupprimee, true);
  await envoyer(source, { niveau: "invisible" });
  assert.equal((await lister("benoit")).suivies[0].estSupprimee, undefined, "restaurée");
  await envoyer(source);

  // Un serveur plus ancien n'inscrivait pas l'original.
  await arreter();
  rmSync(situerRegistre(donnees, "originaux"));
  await demarrer();
  assert.equal((await lireCommentaires("chloe", await trouverCopie("chloe"))).length, 1);

  assert.equal(await retirerMembre(ADRESSE, "jeton-alice", { id: "benoit" }), undefined);
  assert.equal(existsSync(join(situerCommentaires(donnees), `${source}.json`)), false);
  assert.equal(existsSync(join(situerHistorique(donnees), source)), false);
  const originaux = { a: { auteur: "alice" }, b: { auteur: "benoit" }, c: { auteur: "alice", suppression: "2026-01-01T00:00:00.000Z" }, d: { auteur: "alice", suppression: new Date().toISOString() } };
  assert.deepEqual(listerOublies(originaux, (id) => id === "alice"), ["b", "c"]);
});
