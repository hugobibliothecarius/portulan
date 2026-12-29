// Vérifie le déplacement d'un groupe d'un serveur à l'autre : données, membres, accès, fermeture de l'ancien serveur et nouvelle adresse.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { calculerEmpreinte } from "../src/server/acces.js";
import { ouvrirAdresses } from "../src/main/adresses-serveur.js";
import { deplacerGroupe, reprendreDeplacement } from "../src/main/deplacer-groupe.js";
import { estAdresseServeur } from "../src/shared/lien-invitation.js";
import { demanderDeplacement, demanderNote, demanderProjets, envoyerReception, estDeplace, estJoignable, modifierEquipe, suivreAdresses } from "../src/shared/projets.js";
import { accepterReception, listerFichiers, recevoirPartie, terminerReception, verifierReception } from "../src/server/deplacement.js";
import { creerCodeCreation } from "../src/server/invitations.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerDossierSauvegarde, situerRegistre } from "../src/server/fichiers-serveur.js";

const SERVEUR = join(import.meta.dirname, "..", "src", "server", "serveur.js");
const [ANCIEN, NOUVEAU] = [4461, 4462].map((port) => `ws://127.0.0.1:${port}`);
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const REGISTRE = {
  personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy") },
  projets: { atelier: { nom: "Atelier", responsable: "alice", membres: { alice: "modification", benoit: "modification" } } },
};

function creerDossier(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true, force: true }));
  return donnees;
}
async function demarrer(t, donnees, adresse) {
  const serveur = spawn(process.execPath, [SERVEUR], { env: { ...process.env, PORT: new URL(adresse).port, DONNEES: donnees } });
  let journal = "";
  for (const flux of [serveur.stdout, serveur.stderr]) flux.on("data", (texte) => { journal += texte; });
  const arreter = async () => {
    if (serveur.exitCode !== null || serveur.signalCode !== null) return;
    serveur.kill();
    await once(serveur, "exit");
  };
  t.after(arreter);
  while (!journal.includes("Serveur prêt")) {
    assert.equal(serveur.exitCode, null, journal);
    await attendre(20);
  }
  return arreter;
}
async function preparer(t) {
  const [ancien, nouveau] = [creerDossier(t), creerDossier(t)];
  remplacerFichier(situerRegistre(ancien, "acces"), JSON.stringify(REGISTRE));
  remplacerFichier(situerRegistre(ancien, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: [], retires: [], adresse: "wss://ancien.exemple.org" }));
  const code = creerCodeCreation(nouveau);
  const arreterAncien = await demarrer(t, ancien, ANCIEN);
  return { ancien, nouveau, code, arreterAncien, arreterNouveau: await demarrer(t, nouveau, NOUVEAU) };
}
// Écrit dans une note, et retourne la connexion.
async function ouvrir(t, serveur, id, jeton) {
  const connexion = new HocuspocusProvider({ url: serveur, name: `atelier/${id}`, token: jeton });
  t.after(() => connexion.destroy());
  await new Promise((recu) => connexion.on("synced", recu));
  return connexion;
}
const lireTexte = (connexion) => connexion.document.getText("contenu").toString();

test("le groupe est déplacé avec ses notes, ses membres et leurs jetons, et l'ancien serveur donne la nouvelle adresse", { timeout: 60_000 }, async (t) => {
  const { ancien, nouveau, code } = await preparer(t);
  const { id } = await demanderNote(ANCIEN, "jeton-benoit", { projet: "atelier", nom: "Plan" });
  const connexion = await ouvrir(t, ANCIEN, id, "jeton-benoit");
  connexion.document.getText("contenu").insert(0, "Écrit juste avant le déplacement");
  await attendre(200);

  assert.match((await demanderDeplacement(ANCIEN, "jeton-benoit", { action: "commencer" })).erreur, /Seul le propriétaire/);
  assert.deepEqual(await deplacerGroupe({ ancien: { serveur: ANCIEN, jeton: "jeton-alice" }, nouveau: { serveur: NOUVEAU, code } }), {});

  const { equipe, projets } = await demanderProjets(NOUVEAU, "jeton-benoit");
  assert.deepEqual([equipe.nom, equipe.adresse, equipe.membres.map(({ nom, role }) => [nom, role])], ["Archives orales", "", [["Alice Martin", "proprietaire"], ["Benoît Roy", "membre"]]]);
  assert.deepEqual(projets.map(({ nom, notes }) => [nom, notes.map((note) => note.nom)]), [["Atelier", ["Plan"]]]);
  assert.equal(lireTexte(await ouvrir(t, NOUVEAU, id, "jeton-benoit")), "Écrit juste avant le déplacement");
  assert.deepEqual(JSON.parse(readFileSync(situerRegistre(nouveau, "acces"), "utf8")).personnes, {}, "le serveur ne modifie jamais acces.json");
  assert.ok(existsSync(join(ancien, "notes", "textes", `${id}.yjs`)), "les données demeurent sur l'ancien serveur");

  // Sans la nouvelle adresse, un membre est hors ligne : il n'est pas refusé.
  assert.deepEqual(await demanderProjets(ANCIEN, "jeton-benoit"), { erreur: "Hors ligne" });
  assert.equal(await estJoignable(ANCIEN), false);
  assert.equal(estDeplace(ANCIEN), true, "l'application peut dire pourquoi");
  assert.match((await envoyerReception(NOUVEAU, { code, action: "commencer" })).erreur, /n'est plus valide/, "le lien a servi");

  assert.deepEqual(await demanderDeplacement(ANCIEN, "jeton-alice", { action: "annoncer", adresse: NOUVEAU }), {});
  const adresses = ouvrirAdresses(join(creerDossier(t), "deplacements.json"));
  suivreAdresses({ trouver: adresses.trouver, noter: (serveur, actuelle) => adresses.noter(serveur, { actuelle }) });
  t.after(() => suivreAdresses({ trouver: (serveur) => serveur, noter() {} }));
  assert.equal((await demanderProjets(ANCIEN, "jeton-benoit")).equipe.nom, "Archives orales");
  assert.equal(adresses.trouver(ANCIEN), NOUVEAU);
  assert.equal(await modifierEquipe(ANCIEN, "jeton-alice", { nom: "Voix du fleuve" }), undefined);
  assert.equal((await demanderProjets(NOUVEAU, "jeton-benoit")).equipe.nom, "Voix du fleuve");
});

test("un groupe reçu est aussitôt sauvegardé sur son nouveau serveur", { timeout: 60_000 }, async (t) => {
  const { nouveau, code } = await preparer(t);
  const archives = creerDossier(t);
  writeFileSync(situerDossierSauvegarde(nouveau), archives);
  assert.deepEqual(await deplacerGroupe({ ancien: { serveur: ANCIEN, jeton: "jeton-alice" }, nouveau: { serveur: NOUVEAU, code } }), {});
  const lister = () => readdirSync(archives).filter((nom) => nom.endsWith(".zip"));
  for (let essai = 0; essai < 100 && lister().length === 0; essai += 1) await attendre(50); // moins que le délai de la sauvegarde du démarrage
  assert.match(lister().join(), /^Archives orales .*\.zip$/);
});

test("un déplacement impossible laisse l'ancien serveur en service", { timeout: 60_000 }, async (t) => {
  const { ancien, code, arreterAncien, arreterNouveau } = await preparer(t);
  const deplacer = (nouveau) => deplacerGroupe({ ancien: { serveur: ANCIEN, jeton: "jeton-alice" }, nouveau });
  const refus = await deplacer({ serveur: NOUVEAU, code: "inconnu" });
  assert.match(refus.refus, /n'est plus valide/);
  assert.equal(refus.estIncertain, false);
  assert.equal((await demanderProjets(ANCIEN, "jeton-benoit")).equipe.nom, "Archives orales");

  // L'application s'arrête après la fermeture de l'ancien serveur, avant l'ouverture de l'autre.
  const demander = (action) => demanderDeplacement(ANCIEN, "jeton-alice", { action });
  assert.match((await demander("fermer")).erreur, /interrompu/, "jamais sans copie");
  await demander("commencer");
  assert.equal(await estJoignable(ANCIEN), false, "aucune modification pendant la copie");
  assert.equal(estDeplace(ANCIEN), false, "la copie n'est pas terminée");
  await demander("fermer");
  const reprendre = () => reprendreDeplacement({ ancien: { serveur: ANCIEN, jeton: "jeton-alice" }, nouveau: { serveur: NOUVEAU } });
  await arreterAncien();
  assert.equal(await reprendre(), undefined, "sans réponse de l'ancien serveur, rien n'est décidé");
  await demarrer(t, ancien, ANCIEN);
  assert.equal(await estJoignable(ANCIEN), false, "fermé aussi après un redémarrage");
  assert.equal(await reprendre(), false);
  assert.equal((await demanderProjets(ANCIEN, "jeton-benoit")).equipe.nom, "Archives orales");
  await arreterNouveau();
  assert.match((await deplacer({ serveur: NOUVEAU, code })).refus, /ne répond pas/);
  await demander("commencer");
  await demander("fermer");
  assert.equal(await reprendre(), false, "sans réponse du nouveau serveur, l'ancien reprend");
  assert.equal((await demanderProjets(ANCIEN, "jeton-benoit")).equipe.nom, "Archives orales");
});

test("un fichier reçu ne sort jamais du dossier, et une copie incomplète est refusée", (t) => {
  const donnees = creerDossier(t);
  const ecrire = (chemin, contenu = "x", debut = 0) => recevoirPartie(donnees, { chemin, debut, contenu: Buffer.from(contenu).toString("base64") });
  for (const chemin of ["../acces.json", "notes/../../a", "notes//a", "notes\\..\\a", "/etc/passwd", "notes", "copies/a", "registres/deplacement.json", "registres/Port", "notes/C:a", "", undefined]) assert.throws(() => ecrire(chemin), /Fichier inconnu/);
  ecrire("notes/a.yjs", "abc");
  ecrire("notes/a.yjs", "def", 3);
  ecrire("notes/a.yjs", "def", 3); // répétée
  assert.equal(readFileSync(join(donnees, "reception/notes/a.yjs"), "utf8"), "abcdef");
  const fichiers = listerFichiers(join(donnees, "reception"));
  assert.throws(() => verifierReception(donnees, [...fichiers, { chemin: "notes.json", empreinte: "" }]), /incomplètes/);
  assert.throws(() => verifierReception(donnees, [{ ...fichiers[0], empreinte: "autre" }]), /incomplètes/);
  verifierReception(donnees, fichiers);
});

test("un remplacement interrompu est terminé au démarrage", (t) => {
  const donnees = creerDossier(t);
  mkdirSync(join(donnees, "reception-complete/notes"), { recursive: true });
  writeFileSync(join(donnees, "reception-complete/en-cours"), "");
  writeFileSync(join(donnees, "reception-complete/notes/b.yjs"), "b");
  remplacerFichier(situerRegistre(donnees, "equipe"), "déjà déplacé");
  terminerReception(donnees);
  assert.equal(readFileSync(join(donnees, "notes/b.yjs"), "utf8"), "b");
  assert.equal(readFileSync(situerRegistre(donnees, "equipe"), "utf8"), "déjà déplacé");
  assert.equal(existsSync(join(donnees, "reception-complete")), false);
  assert.throws(() => accepterReception(donnees), "rien n'a été reçu");
});

test("les adresses d'un groupe déplacé deux fois sont conservées, et chaque ancien serveur est à prévenir", (t) => {
  const chemin = join(creerDossier(t), "deplacements.json");
  const changements = [];
  const adresses = ouvrirAdresses(chemin, (...change) => changements.push(change));
  assert.equal(adresses.trouver("ws://a"), "ws://a");
  adresses.commencer("ws://a", { actuelle: "wss://b", precedente: "ws://a", estLocale: false });
  assert.equal(ouvrirAdresses(chemin).trouver("ws://a"), "ws://a", "un déplacement en cours ne change pas l'adresse");
  adresses.terminer("ws://a");
  adresses.commencer("ws://a", { actuelle: "ws://c", precedente: "wss://b", estLocale: true });
  adresses.annuler("ws://a");
  assert.equal(adresses.trouver("ws://a"), "wss://b");
  adresses.commencer("ws://a", { actuelle: "ws://c", precedente: "wss://b", estLocale: true });
  adresses.terminer("ws://a");
  assert.deepEqual(ouvrirAdresses(chemin).lire("ws://a"), { actuelle: "ws://c", estLocale: true, aPrevenir: ["ws://a", "wss://b"] });
  assert.deepEqual(changements, [["ws://a", "wss://b"], ["ws://a", "ws://c"]]);
});

test("l'adresse d'un serveur peut contenir un port, et la connexion est chiffrée hors de cet appareil", () => {
  for (const adresse of ["wss://machine.exemple.ts.net:8443", "wss://exemple.org", "ws://127.0.0.1:43210"]) assert.equal(estAdresseServeur(adresse), true);
  for (const adresse of ["ws://exemple.org", "https://exemple.org", "wss://a@exemple.org", "", null, undefined]) assert.equal(estAdresseServeur(adresse), false);
});

test("une note ouverte pendant un déplacement annulé reprend sa synchronisation", { timeout: 60_000 }, async (t) => {
  await preparer(t);
  const { id } = await demanderNote(ANCIEN, "jeton-benoit", { projet: "atelier", nom: "Plan" });
  const connexion = await ouvrir(t, ANCIEN, id, "jeton-benoit");
  const coupee = new Promise((recue) => connexion.on("disconnect", recue));
  await demanderDeplacement(ANCIEN, "jeton-alice", { action: "commencer" });
  await coupee;
  connexion.document.getText("contenu").insert(0, "Écrit pendant la copie");
  const reprise = new Promise((recue) => connexion.on("synced", recue));
  await demanderDeplacement(ANCIEN, "jeton-alice", { action: "annuler" });
  await reprise;
  await attendre(200);
  assert.equal(lireTexte(await ouvrir(t, ANCIEN, id, "jeton-alice")), "Écrit pendant la copie");
});
