// Vérifie la clé de récupération : sauvegarde chiffrée, accès repris sur un serveur dédié, avec la clé ou par une commande.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { unzipSync } from "fflate";
import { calculerEmpreinte, lireRegistre, trouverPersonne } from "../src/server/acces.js";
import { noterConnexion } from "../src/server/appareils.js";
import { lireLien } from "../src/shared/lien-invitation.js";
import { accepterInvitation, demanderInvitation, demanderProjets, modifierRecuperation, modifierRole, reprendreAcces } from "../src/shared/projets.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";
import { conserverRecuperation, corrigerCle, creerCle, dechiffrer, lirePubliques, lireRecuperation, ouvrirChiffrement, ouvrirDefis, prouver, verifierPreuve } from "../src/server/recuperation.js";
import { dechiffrerArchive, estChiffree, extraireDonnees, ouvrirSauvegardeServeur } from "../src/server/sauvegarde-serveur.js";

const SERVEUR = join(import.meta.dirname, "..", "src", "server", "serveur.js");
const ADRESSE = "ws://127.0.0.1:4475";
const HOTE = "127.0.0.1:4475";
const NOUVEAU = "a".repeat(64);
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });

function creerDossier(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true, force: true }));
  return dossier;
}
function creerDonnees(t) {
  const donnees = creerDossier(t);
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy") }, projets: { atelier: { nom: "Atelier secret", responsable: "alice", membres: { alice: "modification", benoit: "modification" } } } }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: [], retires: [], adresse: "wss://groupe.exemple.org" }));
  return donnees;
}
async function demarrer(t, donnees) {
  const serveur = spawn(process.execPath, [SERVEUR], { env: { ...process.env, PORT: new URL(ADRESSE).port, DONNEES: donnees } });
  let journal = "";
  for (const flux of [serveur.stdout, serveur.stderr]) flux.on("data", (texte) => { journal += texte; });
  t.after(async () => {
    serveur.kill();
    await once(serveur, "exit");
  });
  while (!journal.includes("Serveur prêt")) {
    assert.equal(serveur.exitCode, null, journal);
    await attendre(20);
  }
}
const chiffrer = (cle, ...parties) => {
  const { entete, chiffrer: ajouter, terminer } = ouvrirChiffrement(lirePubliques(cle).chiffrement);
  return Buffer.concat([entete, ...parties.map((partie) => ajouter(Buffer.from(partie))), terminer()]);
};
async function reprendre(cle, reste = {}) {
  const { defi } = await reprendreAcces(ADRESSE, { action: "defi" });
  const demande = { defi, hote: HOTE, jeton: NOUVEAU, ...reste };
  return reprendreAcces(ADRESSE, { ...demande, action: "prouver", nom: "Nouvel appareil", preuve: prouver(cle, demande) });
}

test("une clé se lit sans ambiguïté, et deux clés diffèrent", () => {
  const cle = creerCle();
  assert.match(cle, /^([0-9A-HJKMNP-TV-Z]{4}-){7}[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.notEqual(cle, creerCle());
  assert.equal(corrigerCle(` ${cle.toLowerCase().replaceAll("-", " ")} `), cle);
  assert.equal(corrigerCle(`${"O".repeat(4)}${"l".repeat(28)}`), `0000-${Array(7).fill("1111").join("-")}`);
  for (const refusee of ["", cle.slice(1), `${cle}A`, `U${cle.slice(1)}`]) assert.equal(corrigerCle(refusee), null, refusee);
  assert.deepEqual(lirePubliques(cle), lirePubliques(cle));
});

test("un contenu chiffré s'ouvre avec sa clé seulement, et un seul octet changé est reconnu", () => {
  const cle = creerCle();
  const octets = chiffrer(cle, "Bonjour ", "Alice");
  assert.equal(dechiffrer(octets, cle).toString(), "Bonjour Alice");
  assert.notDeepEqual(octets, chiffrer(cle, "Bonjour ", "Alice"), "deux sauvegardes identiques ne se ressemblent pas");
  assert.throws(() => dechiffrer(octets, creerCle()), /n'est pas celle/);
  for (let rang = 0; rang < octets.length; rang += 1) {
    const change = Buffer.from(octets);
    change[rang] ^= 1;
    assert.throws(() => dechiffrer(change, cle), undefined, `octet ${rang}`);
  }
  assert.throws(() => dechiffrer(octets.subarray(0, -1), cle), /abîmée/);
});

test("une preuve ne vaut que pour son défi, son serveur et son jeton, pendant deux minutes", () => {
  const [cle, defis] = [creerCle(), ouvrirDefis()];
  const defi = defis.creer(0);
  assert.equal(defis.estValide(defi, 119_000), true);
  for (const [autre, date] of [[defi, 120_000], [`9${defi}`, 0], ["", 0], ["1.2", 0], [ouvrirDefis().creer(0), 0]]) assert.equal(defis.estValide(autre, date), false);
  const demande = { defi, hote: "groupe.exemple.org", jeton: NOUVEAU };
  const { signature } = lirePubliques(cle);
  assert.equal(verifierPreuve(signature, demande, prouver(cle, demande)), true);
  for (const reste of [{ defi: "autre" }, { hote: "autre.exemple.org" }, { jeton: "b".repeat(64) }]) assert.equal(verifierPreuve(signature, { ...demande, ...reste }, prouver(cle, demande)), false);
  assert.equal(verifierPreuve(signature, demande, prouver(creerCle(), demande)), false);
  assert.equal(verifierPreuve(signature, demande, ""), false);
});

test("la sauvegarde d'un groupe qui a une clé est illisible sans elle, et rétablit les données avec elle", async (t) => {
  const [donnees, archives, reprise] = [creerDonnees(t), creerDossier(t), creerDossier(t)];
  const cle = creerCle();
  const decrire = () => ({ liste: { equipe: { nom: "Archives orales" }, projets: [] }, notes: {} });
  const sauvegarde = ouvrirSauvegardeServeur({ donnees, lireDossier: () => archives, attendre: async (action) => action(), decrire });
  await sauvegarde.sauvegarder();
  const archive = join(archives, readdirSync(archives)[0]);
  assert.equal(estChiffree(archive), false);
  assert.equal(sauvegarde.lire().estChiffree, false);

  conserverRecuperation(donnees, "alice", lirePubliques(cle));
  await sauvegarde.sauvegarder();
  assert.equal(readdirSync(archives).length, 1, "l'archive du jour est remplacée");
  assert.equal(sauvegarde.lire().estChiffree, true);
  assert.equal(estChiffree(archive), true);
  const contenu = unzipSync(readFileSync(archive));
  assert.deepEqual(Object.keys(contenu).sort(), ["LISEZ-MOI.txt", "sauvegarde-chiffree"]);
  assert.match(Buffer.from(contenu["LISEZ-MOI.txt"]).toString(), /Récupérer le groupe sur un appareil/);
  assert.equal(readFileSync(archive).includes("Atelier secret"), false);
  assert.throws(() => extraireDonnees(archive, reprise), /est chiffrée/);
  assert.throws(() => extraireDonnees(archive, reprise, creerCle()), /n'est pas celle/);
  assert.deepEqual(readdirSync(reprise), []);
  extraireDonnees(archive, reprise, cle);
  assert.deepEqual(readFileSync(situerRegistre(reprise, "acces")), readFileSync(situerRegistre(donnees, "acces")));
  assert.deepEqual(lireRecuperation(reprise), lireRecuperation(donnees), "la même clé demeure celle du groupe");
  assert.ok(Object.keys(unzipSync(dechiffrerArchive(archive, cle))).includes("empreintes.txt"));

  const commande = (saisie) => spawnSync(process.execPath, [SERVEUR, "dechiffrer", archive], { input: saisie, encoding: "utf8", env: { ...process.env, DONNEES: donnees } });
  assert.match(commande(`${creerCle()}\n`).stderr, /n'est pas celle/);
  const { status, stdout } = commande(`${cle}\n`);
  assert.equal(status, 0);
  assert.equal(stdout.includes(cle), false);
  const lisible = archive.replace(".zip", " (lisible).zip");
  assert.equal(estChiffree(lisible), false);
});

test("un registre de clé abîmé empêche une sauvegarde lisible", async (t) => {
  const [donnees, archives] = [creerDonnees(t), creerDossier(t)];
  remplacerFichier(situerRegistre(donnees, "recuperation"), "{}");
  t.mock.method(console, "error", () => {});
  const sauvegarde = ouvrirSauvegardeServeur({ donnees, lireDossier: () => archives, attendre: async (action) => action(), decrire: () => ({ liste: { equipe: { nom: "A" }, projets: [] }, notes: {} }) });
  await sauvegarde.sauvegarder();
  assert.deepEqual(readdirSync(archives), []);
});

test("le propriétaire reprend l'accès avec sa clé, et ses anciens appareils le perdent", async (t) => {
  const donnees = creerDonnees(t);
  noterConnexion(donnees, "alice", "jeton-telephone", "Autre appareil");
  await demarrer(t, donnees);
  const cle = creerCle();
  assert.match((await reprendre(cle)).erreur, /n'est pas celle du groupe/, "le groupe n'a encore aucune clé");
  assert.match(await modifierRecuperation(ADRESSE, "jeton-benoit", lirePubliques(cle)), /propriétaire/);
  assert.match(await modifierRecuperation(ADRESSE, "jeton-alice", { chiffrement: "a", signature: "b" }), /incomplète/);
  assert.equal(await modifierRecuperation(ADRESSE, "jeton-alice", lirePubliques(cle)), undefined);
  assert.equal(readFileSync(situerRegistre(donnees, "recuperation"), "utf8").includes(cle), false);
  assert.deepEqual((await demanderProjets(ADRESSE, "jeton-alice")).equipe.recuperation, { signature: lirePubliques(cle).signature });
  assert.equal((await demanderProjets(ADRESSE, "jeton-benoit")).equipe.recuperation, undefined);

  assert.match((await reprendre(creerCle())).erreur, /n'est pas celle du groupe/);
  assert.match((await reprendre(cle, { hote: "autre.exemple.org" })).erreur, /adresse/);
  assert.match((await reprendre(cle, { defi: "1.2.3" })).erreur, /n'est pas celle du groupe/);
  assert.equal((await demanderProjets(ADRESSE, "jeton-alice")).nom, "Alice Martin", "un refus ne change rien");
  assert.deepEqual(await reprendre(cle, { hote: "groupe.exemple.org" }), { groupe: "Archives orales" }, "l'adresse publique, derrière un relais");
  assert.deepEqual(await reprendre(cle), { groupe: "Archives orales" }, "la même demande, répétée");
  assert.equal((await demanderProjets(ADRESSE, NOUVEAU)).nom, "Alice Martin");
  for (const ancien of ["jeton-alice", "jeton-telephone"]) assert.equal((await demanderProjets(ADRESSE, ancien)).retire, "appareil", ancien);
  assert.equal((await demanderProjets(ADRESSE, "jeton-benoit")).nom, "Benoît Roy");
});

test("la clé d'un ancien propriétaire ne donne plus accès au serveur", async (t) => {
  const donnees = creerDonnees(t);
  await demarrer(t, donnees);
  const cle = creerCle();
  await modifierRecuperation(ADRESSE, "jeton-alice", lirePubliques(cle));
  assert.equal(await modifierRole(ADRESSE, "jeton-alice", { id: "benoit", role: "proprietaire" }), undefined);
  assert.deepEqual((await demanderProjets(ADRESSE, "jeton-benoit")).equipe.recuperation, { signature: null });
  assert.match((await reprendre(cle)).erreur, /n'est pas celle du groupe/);
});

test("sans la clé, la commande « lien --proprietaire » donne un lien qui remplace les anciens appareils", async (t) => {
  const donnees = creerDonnees(t);
  await demarrer(t, donnees);
  await demanderProjets(ADRESSE, "jeton-alice", "Ancien appareil");
  const lancer = (...options) => execFileSync(process.execPath, [SERVEUR, "lien", "--proprietaire", ...options], { encoding: "utf8", env: { ...process.env, DONNEES: donnees } });
  assert.equal(lireLien(lancer().match(/https:\S+/)[0]).serveur, "wss://groupe.exemple.org");
  const { serveur, code } = lireLien(lancer(ADRESSE).match(/https:\S+/)[0]);
  assert.equal(serveur, ADRESSE);
  const { nom, estAppareil } = await demanderInvitation(ADRESSE, code);
  assert.deepEqual([nom, estAppareil], ["Alice Martin", true]);
  assert.equal(await accepterInvitation(ADRESSE, { code, nom: "Nouvel appareil", jeton: NOUVEAU }), undefined);
  assert.equal((await demanderProjets(ADRESSE, NOUVEAU)).nom, "Alice Martin");
  assert.equal((await demanderProjets(ADRESSE, "jeton-alice")).retire, "appareil");
  assert.equal(trouverPersonne(lireRegistre(donnees), "jeton-benoit"), "benoit");
  assert.ok((await demanderInvitation(ADRESSE, code)).erreur, "le lien sert une seule fois");
  assert.ok(existsSync(situerRegistre(donnees, "appareils")));
});
