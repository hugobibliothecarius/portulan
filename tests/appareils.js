// Vérifie les appareils d'un membre : un jeton par appareil, un lien de 15 minutes à usage unique, et le retrait d'un seul appareil.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { calculerEmpreinte, estAppareilRetire, estRetiree, lireRegistre, trouverPersonne } from "../src/server/acces.js";
import { ajouterAppareil, creerCodeAppareil, creerCodeMembre, lireCodeAppareil, listerAppareils, nommerAppareil, noterConnexion, prolongerAppareil, retirerAppareil } from "../src/server/appareils.js";
import { retirerMembre } from "../src/server/equipe.js";
import * as demandes from "../src/shared/projets.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const MINUTE = 60_000;
const DEPART = Date.parse("2026-12-28T12:00:00Z");
const [PREMIER, DEUXIEME] = ["jeton-alice", "a".repeat(64)];
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });

function creerDonnees(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy") }, projets: {} }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "benoit", administrateurs: [], retires: [] }));
  return donnees;
}
const trouver = (donnees, jeton) => trouverPersonne(lireRegistre(donnees), jeton);

test("un lien ajoute un appareil au même membre, une seule fois et pendant 15 minutes", (t) => {
  const donnees = creerDonnees(t);
  noterConnexion(donnees, "alice", PREMIER, "MacBook-Alice", DEPART);
  const ancien = creerCodeAppareil(donnees, "alice", DEPART).code;
  const { code, expire } = creerCodeAppareil(donnees, "alice", DEPART);
  assert.equal(Date.parse(expire) - DEPART, 15 * MINUTE);
  assert.equal(lireCodeAppareil(donnees, ancien, DEPART), undefined, "le dernier lien remplace le précédent");
  assert.deepEqual(lireCodeAppareil(donnees, code, DEPART), { personne: "alice", expire, estExpire: false });
  assert.throws(() => ajouterAppareil(donnees, { code, nom: "Surface", jeton: DEUXIEME }, DEPART + 15 * MINUTE), /n'est plus valide/);
  assert.equal(ajouterAppareil(donnees, { code, nom: "Surface", jeton: DEUXIEME }, DEPART), "alice");
  assert.throws(() => ajouterAppareil(donnees, { code, nom: "Autre", jeton: "b".repeat(64) }, DEPART), /n'est plus valide/);
  assert.deepEqual([trouver(donnees, PREMIER), trouver(donnees, DEUXIEME)], ["alice", "alice"]);
  assert.deepEqual(listerAppareils(donnees, "alice", DEUXIEME).map(({ nom, estActuel }) => [nom, estActuel]), [["Surface", true], ["MacBook-Alice", false]]);
  assert.deepEqual(listerAppareils(donnees, "benoit", "jeton-benoit"), []);
  assert.ok(!readFileSync(situerRegistre(donnees, "appareils"), "utf8").includes(DEUXIEME), "le jeton n'est pas conservé");
});

test("le lien que le propriétaire crée pour un membre est valide 24 heures", (t) => {
  const donnees = creerDonnees(t);
  const { code } = creerCodeMembre(donnees, "alice", "benoit", DEPART);
  assert.throws(() => ajouterAppareil(donnees, { code, nom: "Surface", jeton: DEUXIEME }, DEPART + 24 * 60 * MINUTE), /n'est plus valide/);
  assert.equal(ajouterAppareil(donnees, { code, nom: "Surface", jeton: DEUXIEME }, DEPART + 23 * 60 * MINUTE), "alice");
  assert.equal(listerAppareils(donnees, "alice", DEUXIEME)[0].par, "benoit");
});

test("un appareil retiré perd l'accès, le premier compris, et les autres le conservent", (t) => {
  const donnees = creerDonnees(t);
  noterConnexion(donnees, "alice", PREMIER, "MacBook", DEPART);
  ajouterAppareil(donnees, { code: creerCodeAppareil(donnees, "alice", DEPART).code, nom: "Surface", jeton: DEUXIEME }, DEPART);
  const [surface, macbook] = listerAppareils(donnees, "alice", DEUXIEME);
  assert.throws(() => retirerAppareil(donnees, "alice", surface, DEUXIEME), /à partir d'un autre/);
  assert.throws(() => retirerAppareil(donnees, "benoit", macbook, "jeton-benoit"), /n'est plus lié/, "un autre membre n'y a pas accès");
  retirerAppareil(donnees, "alice", macbook, DEUXIEME);
  assert.deepEqual([trouver(donnees, PREMIER), trouver(donnees, DEUXIEME)], [null, "alice"]);
  assert.deepEqual([estAppareilRetire(lireRegistre(donnees), PREMIER), estAppareilRetire(lireRegistre(donnees), DEUXIEME)], [true, false]);
  assert.deepEqual(listerAppareils(donnees, "alice", DEUXIEME).map(({ nom }) => nom), ["Surface"]);
});

test("un membre retiré du groupe perd l'accès sur tous ses appareils", (t) => {
  const donnees = creerDonnees(t);
  ajouterAppareil(donnees, { code: creerCodeAppareil(donnees, "alice").code, nom: "Surface", jeton: DEUXIEME });
  retirerMembre(donnees, "alice");
  const registre = lireRegistre(donnees);
  assert.equal(trouverPersonne(registre, DEUXIEME), null);
  assert.ok(estRetiree(registre, DEUXIEME) && estRetiree(registre, PREMIER));
});

test("le nom choisi par la personne demeure, et la connexion est notée aux 10 minutes", (t) => {
  const donnees = creerDonnees(t);
  const lire = () => listerAppareils(donnees, "alice", PREMIER)[0];
  noterConnexion(donnees, "alice", PREMIER, "MacBook", DEPART);
  noterConnexion(donnees, "alice", PREMIER, "MacBook", DEPART + 9 * MINUTE);
  assert.equal(Date.parse(lire().connexion), DEPART);
  noterConnexion(donnees, "alice", PREMIER, "MacBook-2", DEPART + 9 * MINUTE);
  assert.equal(lire().nom, "MacBook-2");
  nommerAppareil(donnees, "alice", { id: lire().id, nom: "  MacBook  d'Alice " });
  noterConnexion(donnees, "alice", PREMIER, "MacBook", DEPART + 30 * MINUTE);
  assert.deepEqual([lire().nom, Date.parse(lire().connexion)], ["MacBook d'Alice", DEPART + 30 * MINUTE]);
  assert.throws(() => nommerAppareil(donnees, "alice", { id: lire().id, nom: " " }), /vide/);
});

test("le serveur ajoute un appareil par le lien, le montre, puis le refuse après son retrait", { timeout: 15_000 }, async (t) => {
  const donnees = creerDonnees(t);
  const PORT = 4393;
  const adresse = `ws://127.0.0.1:${PORT}`;
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => { serveur.kill(); await once(serveur, "exit"); });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  const changer = (jeton, demande) => demandes.changerAppareils(adresse, jeton, demande);

  await demandes.demanderProjets(adresse, PREMIER, "Écran d'Alice");
  const { code, expire } = await changer(PREMIER, { action: "ajouter" });
  assert.deepEqual(await demandes.demanderInvitation(adresse, code), { nom: "Alice Martin", estAppareil: true, expire, estExpiree: false, groupe: "Archives orales" });
  const accepter = () => demandes.accepterInvitation(adresse, { code, nom: "Surface", jeton: DEUXIEME });
  assert.deepEqual(await Promise.all([accepter(), accepter()]), [undefined, undefined], "la même demande, répétée, réussit");
  assert.equal((await demandes.demanderProjets(adresse, DEUXIEME, "Surface")).nom, "Alice Martin");
  const { appareils } = await changer(DEUXIEME, { action: "lister" });
  assert.deepEqual(appareils.map(({ nom }) => nom), ["Surface", "Écran d'Alice"]);
  for (const demande of [{ action: "constructor" }, { action: "retirer" }, { action: "nommer", id: appareils[0].id }, {}]) assert.equal((await changer(PREMIER, demande)).erreur, "Demande incomplète");
  assert.match((await demandes.changerInvitations(adresse, "jeton-benoit", { action: "lire", id: "alice" })).erreur, /acceptée ou retirée/, "un administrateur n'obtient pas le lien d'un appareil");
  assert.deepEqual(await changer(PREMIER, { action: "retirer", id: appareils[0].id }), {});
  assert.deepEqual(await demandes.demanderProjets(adresse, DEUXIEME), { erreur: "Accès refusé", refus: true, retire: "appareil" });
  assert.equal((await demandes.demanderProjets(adresse, PREMIER)).nom, "Alice Martin");
  const { code: lien } = await changer("jeton-benoit", { action: "ajouter-membre", id: "alice" });
  assert.equal(await demandes.accepterInvitation(adresse, { code: lien, nom: "Portable", jeton: "c".repeat(64) }), undefined);
  assert.equal((await demandes.demanderProjets(adresse, "c".repeat(64))).nom, "Alice Martin");
  assert.deepEqual((await changer(PREMIER, { action: "lister" })).appareils.map(({ nom, par }) => [nom, par]), [["Écran d'Alice", undefined], ["Portable", "Benoît Roy"]], "le membre voit qui a ajouté l'appareil");
  assert.match((await changer(PREMIER, { action: "ajouter-membre", id: "benoit" })).erreur, /Seul le propriétaire/);
  for (const id of ["benoit", "inconnu", "constructor", undefined]) assert.equal((await changer("jeton-benoit", { action: "ajouter-membre", id })).erreur, "Demande incomplète");
  assert.ok(!journal.includes(lien), "le journal nomme le membre, sans le code");
  assert.ok(!journal.includes(code) && !journal.includes(DEUXIEME), "ni le code ni le jeton dans le journal");
});

test("un appareil inactif depuis 90 jours perd l'accès, sauf le dernier employé et celui du serveur", (t) => {
  const donnees = creerDonnees(t);
  const JOUR = 24 * 60 * MINUTE;
  const maintenant = Date.now();
  noterConnexion(donnees, "alice", PREMIER, "MacBook", maintenant - 91 * JOUR);
  noterConnexion(donnees, "benoit", "jeton-benoit", "Portable", maintenant - 400 * JOUR);
  assert.deepEqual([trouver(donnees, PREMIER), trouver(donnees, "jeton-benoit")], ["alice", "benoit"], "le seul appareil d'un membre n'expire pas");
  ajouterAppareil(donnees, { code: creerCodeAppareil(donnees, "alice", maintenant).code, nom: "Surface", jeton: DEUXIEME }, maintenant);
  assert.deepEqual([trouver(donnees, PREMIER), trouver(donnees, DEUXIEME)], [null, "alice"]);
  assert.equal(estAppareilRetire(lireRegistre(donnees), PREMIER), false, "ses copies ne sont pas supprimées");
  assert.deepEqual(listerAppareils(donnees, "alice", DEUXIEME).map(({ nom }) => nom), ["Surface"]);
  prolongerAppareil(donnees, PREMIER, maintenant);
  assert.equal(trouver(donnees, PREMIER), "alice");
});

test("un appareil inactif depuis moins de 90 jours conserve l'accès", (t) => {
  const donnees = creerDonnees(t);
  noterConnexion(donnees, "alice", PREMIER, "MacBook", Date.now() - 89 * 24 * 60 * MINUTE);
  ajouterAppareil(donnees, { code: creerCodeAppareil(donnees, "alice").code, nom: "Surface", jeton: DEUXIEME });
  assert.equal(trouver(donnees, PREMIER), "alice");
});
