// Vérifie l'espace des notes de l'équipe sur le serveur : création au démarrage, accès de tous les membres, note principale protégée et liste.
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
import { classerProjet, creerNote, demanderMentions, demanderNote, demanderProjets, effacerNote, modifierAcces, nommerResponsable, renommerNote, restaurerNote, retirerMembre, supprimerNote } from "../src/shared/projets.js";
import { listerResponsables } from "../src/server/invitation.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4392;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const PERSONNES = { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy") };
const REGISTRE = { personnes: PERSONNES, projets: { equipe: { nom: "Équipe", responsable: "alice", membres: { alice: "modification" } } } }; // un projet a déjà ce nom

const lister = (id) => demanderProjets(ADRESSE, `jeton-${id}`);
async function lancer(donnees) {
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  return async () => {
    serveur.kill();
    await once(serveur, "exit");
  };
}
async function preparer(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify(REGISTRE));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: [], retires: [] }));
  let arreter = await lancer(donnees);
  t.after(async () => {
    await arreter();
    rmSync(donnees, { recursive: true });
  });
  return { donnees, async relancer() {
    await arreter();
    arreter = await lancer(donnees);
  } };
}

test("l'espace du groupe est créé une seule fois, hors des projets, et tous les membres y écrivent", { timeout: 15_000 }, async (t) => {
  const { donnees, relancer } = await preparer(t);
  const { projets, autres, mandats, espaceEquipe } = await lister("alice");
  assert.deepEqual([projets, autres, mandats].map((liste) => liste.map(({ id }) => id)), [["equipe"], [], []]);
  assert.match(espaceEquipe.id, /^equipe-[\da-f]{6}$/, "un projet a déjà l'identifiant « equipe »");
  assert.deepEqual(espaceEquipe.membres.map(({ nom, droit }) => [nom, droit]), [["Alice Martin", "modification"], ["Benoît Roy", "modification"]]);
  assert.deepEqual([espaceEquipe.droit, espaceEquipe.estResponsable, espaceEquipe.responsable, espaceEquipe.participe], ["modification", false, null, undefined], "le propriétaire est un participant comme les autres");
  assert.deepEqual(espaceEquipe.notes.map(({ nom }) => nom), ["Équipe"], "la note principale existe, même vide");
  assert.deepEqual(listerResponsables(donnees).map(({ id }) => id), ["equipe"], "la commande « responsables » ne nomme pas cet espace");

  await relancer();
  const apres = (await lister("benoit")).espaceEquipe;
  assert.deepEqual([apres.id, apres.notes.map(({ id }) => id)], [espaceEquipe.id, espaceEquipe.notes.map(({ id }) => id)]);

  // Une personne ajoutée au registre y a accès sans autre geste.
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ ...REGISTRE, personnes: { ...PERSONNES, chloe: personne("chloe", "Chloé Gagnon") } }));
  assert.equal((await lister("chloe")).espaceEquipe.droit, "modification");
  assert.deepEqual(JSON.parse(readFileSync(situerRegistre(donnees, "projets"), "utf8"))[espaceEquipe.id], { nom: "Équipe", sorte: "equipe", membres: {} });
});

test("un membre crée, renomme et supprime une note du groupe, mais ne touche pas à la note principale", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  const { id: projet, notes: [principale] } = (await lister("alice")).espaceEquipe;
  const id = randomUUID();
  assert.deepEqual(await creerNote(ADRESSE, "jeton-benoit", { projet, id, nom: "Rencontre de groupe" }), { id, nom: "Rencontre de groupe" });
  assert.match((await creerNote(ADRESSE, "jeton-benoit", { projet, id: randomUUID(), nom: "équipe" })).erreur, /déjà ce titre/);
  assert.equal(await renommerNote(ADRESSE, "jeton-alice", { projet, id, nom: "Bilan" }), undefined);
  assert.equal((await demanderNote(ADRESSE, "jeton-alice", { projet, id })).nom, "Bilan");
  assert.deepEqual((await demanderMentions(ADRESSE, "jeton-alice", { projet, id })).mentions, []);
  assert.equal(await supprimerNote(ADRESSE, "jeton-alice", { projet, id }), undefined, "la propriétaire du groupe, qui ne l'a pas créée");

  for (const jeton of ["jeton-alice", "jeton-benoit"]) {
    assert.ok(await renommerNote(ADRESSE, jeton, { projet, id: principale.id, nom: "Autre" }));
    assert.ok(await supprimerNote(ADRESSE, jeton, { projet, id: principale.id }));
    assert.ok(await modifierAcces(ADRESSE, jeton, { projet, personnes: ["benoit"], droit: "lecture" }));
    assert.ok(await nommerResponsable(ADRESSE, jeton, { projet, responsable: "benoit" }));
    assert.ok(await classerProjet(ADRESSE, jeton, { projet, ajouts: [], retraits: [] }));
  }
  assert.deepEqual((await lister("alice")).espaceEquipe.notes.map(({ nom }) => nom), ["Équipe"]);
});

test("le responsable d'une note du groupe et le propriétaire la suppriment et la restaurent, mais aucun autre membre", { timeout: 15_000 }, async (t) => {
  const { donnees, relancer } = await preparer(t);
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ ...REGISTRE, personnes: { ...PERSONNES, chloe: personne("chloe", "Chloé Gagnon") } }));
  const { id: projet } = (await lister("alice")).espaceEquipe;
  const [id, autre] = [randomUUID(), randomUUID()];
  await creerNote(ADRESSE, "jeton-benoit", { projet, id, nom: "Bilan" });
  await creerNote(ADRESSE, "jeton-benoit", { projet, id: autre, nom: "Charte" });
  const lire = async (membre) => (await lister(membre)).espaceEquipe.suppressions.filter(({ nom }) => nom).map(({ nom, effacable, responsable }) => [nom, effacable, responsable]);

  // Un nouveau titre, une restauration et un redémarrage du serveur ne changent pas le responsable.
  assert.match(await renommerNote(ADRESSE, "jeton-chloe", { projet, id, nom: "Bilan annuel" }), /peuvent modifier le titre/);
  await renommerNote(ADRESSE, "jeton-benoit", { projet, id, nom: "Bilan annuel" });
  const lireDroits = async (membre) => (await lister(membre)).espaceEquipe.notes.find((note) => note.id === id).estResponsable;
  assert.deepEqual(await Promise.all(["alice", "benoit", "chloe"].map(lireDroits)), [true, true, false]);
  assert.match(await supprimerNote(ADRESSE, "jeton-chloe", { projet, id }), /^Seuls le responsable de la note et le propriétaire du groupe/);
  await supprimerNote(ADRESSE, "jeton-benoit", { projet, id });
  assert.ok((await restaurerNote(ADRESSE, "jeton-chloe", { projet, id })).erreur);
  assert.equal((await restaurerNote(ADRESSE, "jeton-alice", { projet, id })).nom, "Bilan annuel");
  await relancer();
  await supprimerNote(ADRESSE, "jeton-alice", { projet, id });
  assert.deepEqual(await Promise.all(["alice", "benoit", "chloe"].map(lire)), [[["Bilan annuel", true, "Benoît Roy"]], [["Bilan annuel", true, "Benoît Roy"]], []]);

  assert.match(await effacerNote(ADRESSE, "jeton-chloe", { projet, id }), /^Seuls le responsable de la note et le propriétaire du groupe/);
  assert.deepEqual([await effacerNote(ADRESSE, "jeton-benoit", { projet, id }), await effacerNote(ADRESSE, "jeton-benoit", { projet, id })], [undefined, undefined], "la même demande, reçue deux fois");
  await supprimerNote(ADRESSE, "jeton-benoit", { projet, id: autre });
  assert.equal(await effacerNote(ADRESSE, "jeton-alice", { projet, id: autre }), undefined);
  assert.deepEqual(await lire("alice"), []);
});

test("un membre retiré du groupe n'a plus accès à ses notes, qui restent sur le serveur", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  const { id: projet } = (await lister("alice")).espaceEquipe;
  const id = randomUUID();
  await creerNote(ADRESSE, "jeton-benoit", { projet, id, nom: "Règles de nommage" });
  assert.equal(await retirerMembre(ADRESSE, "jeton-alice", { id: "benoit" }), undefined);
  assert.equal((await demanderNote(ADRESSE, "jeton-benoit", { projet, id })).refus, true);
  const { membres, notes } = (await lister("alice")).espaceEquipe;
  assert.deepEqual([membres.map(({ nom }) => nom), notes.map(({ nom }) => nom)], [["Alice Martin"], ["Équipe", "Règles de nommage"]]);
});
