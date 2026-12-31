// Vérifie les invitations : leur durée, leur usage unique, et ce que le serveur accepte de chaque personne.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { calculerEmpreinte, lireRegistre, trouverPersonne } from "../src/server/acces.js";
import { lireProfils } from "../src/server/profils.js";
import { inviter } from "../src/server/invitation.js";
import { accepterInvitation, ajouterInvitation, changerRoleInvite, creerCodeCreation, decrireInvitations, lireCode, lireInvitation, renouvelerInvitation, retirerInvitation } from "../src/server/invitations.js";
import { creerEquipe, retirerMembre } from "../src/server/equipe.js";
import * as demandes from "../src/shared/projets.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const JOUR = 24 * 60 * 60_000;
const DEPART = Date.parse("2026-12-28T12:00:00Z");
const JETON = "a".repeat(64);
const DAVID = { nom: " David  Lavoie ", courriel: "david.lavoie@exemple.org" };
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });

function creerDonnees(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Gagnon") }, projets: {} }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: ["benoit"], retires: [] }));
  return donnees;
}

test("une invitation acceptée ajoute un membre, sans modifier acces.json, et sert une seule fois", (t) => {
  const donnees = creerDonnees(t);
  const avant = readFileSync(situerRegistre(donnees, "acces"), "utf8");
  const { code, expire } = ajouterInvitation(donnees, "alice", DAVID, DEPART);
  assert.equal(Date.parse(expire) - DEPART, 7 * JOUR);
  assert.deepEqual(lireInvitation(donnees, code, DEPART), { nom: "David Lavoie", auteur: "alice", expire, estExpiree: false });
  const [{ id, ...decrite }] = decrireInvitations(donnees, DEPART);
  assert.deepEqual(decrite, { nom: "David Lavoie", courriel: DAVID.courriel, role: "membre", expire, estExpiree: false }, "la liste ne contient pas le code");
  assert.equal(lireCode(donnees, id, DEPART).code, code);
  changerRoleInvite(donnees, id, "administrateur");
  assert.equal(accepterInvitation(donnees, { code, nom: "David L.", jeton: JETON }, DEPART), "david-l");
  const registre = lireRegistre(donnees);
  assert.equal(trouverPersonne(registre, JETON), "david-l");
  assert.deepEqual(registre.equipe.administrateurs, ["benoit", "david-l"]);
  assert.deepEqual(lireProfils(donnees), { "david-l": { courriel: DAVID.courriel } });
  assert.equal(readFileSync(situerRegistre(donnees, "acces"), "utf8"), avant);
  assert.ok(!readFileSync(situerRegistre(donnees, "membres"), "utf8").includes(JETON));
  assert.deepEqual(decrireInvitations(donnees), []);
  assert.throws(() => accepterInvitation(donnees, { code, nom: "Autre", jeton: "b".repeat(64) }, DEPART), /n'est plus valide/);
});

test("une invitation expirée ou retirée est refusée, et une invitation renouvelée a un autre code", (t) => {
  const donnees = creerDonnees(t);
  const { code } = ajouterInvitation(donnees, "alice", DAVID, DEPART);
  const [{ id }] = decrireInvitations(donnees);
  const tard = DEPART + 7 * JOUR;
  assert.equal(lireInvitation(donnees, code, tard).estExpiree, true);
  assert.throws(() => lireCode(donnees, id, tard), /a expiré/);
  assert.throws(() => accepterInvitation(donnees, { code, nom: "David", jeton: JETON }, tard), /n'est plus valide/);
  renouvelerInvitation(donnees, id, tard);
  const nouveau = lireCode(donnees, id, tard).code;
  assert.notEqual(nouveau, code);
  assert.equal(lireInvitation(donnees, code, tard), undefined);
  retirerInvitation(donnees, id);
  assert.throws(() => accepterInvitation(donnees, { code: nouveau, nom: "David", jeton: JETON }, tard), /n'est plus valide/);
  assert.throws(() => renouvelerInvitation(donnees, id, tard), /acceptée ou retirée/);
  assert.ok(!existsSync(situerRegistre(donnees, "membres")));
});

test("deux membres n'ont pas le même nom, et une personne invitée de nouveau n'a pas ses anciens accès", (t) => {
  const donnees = creerDonnees(t);
  for (const [demande, message] of [[{ ...DAVID, nom: "alice martin" }, /déjà ce nom/], [{ ...DAVID, nom: " " }, /vide/], [{ ...DAVID, nom: "!" }, /lettre/], [{ ...DAVID, nom: "a".repeat(101) }, /dépasse/], [{ ...DAVID, courriel: "" }, /vide/], [{ ...DAVID, courriel: "david" }, /pas valide/]]) assert.throws(() => ajouterInvitation(donnees, "alice", demande), message);
  const joindre = (jeton) => accepterInvitation(donnees, { code: ajouterInvitation(donnees, "alice", DAVID).code, nom: DAVID.nom, jeton });
  const { code } = ajouterInvitation(donnees, "alice", { nom: "Emma Roy", courriel: "emma@exemple.org" });
  assert.throws(() => ajouterInvitation(donnees, "alice", { nom: "Emma", courriel: "Emma@exemple.org" }), /déjà une invitation/);
  assert.throws(() => accepterInvitation(donnees, { code, nom: "benoît ROY", jeton: JETON }), /déjà ce nom/);
  assert.equal(decrireInvitations(donnees).length, 1, "un nom refusé ne consomme pas l'invitation");
  assert.equal(joindre(JETON), "david-lavoie");
  assert.throws(() => inviter(donnees, "David Lavoie"), /déjà ce nom/, "la commande connaît aussi ce membre");
  retirerMembre(donnees, "david-lavoie");
  assert.equal(joindre("b".repeat(64)), "david-lavoie-2");
  assert.equal(trouverPersonne(lireRegistre(donnees), JETON), null);
});

test("un lien de création donne un propriétaire à un serveur neuf, et est refusé par un serveur qui a déjà un groupe", (t) => {
  const donnees = join(creerDonnees(t), "neuf");
  const ancien = creerCodeCreation(donnees);
  const code = creerCodeCreation(donnees);
  creerEquipe(donnees, {}, true);
  assert.equal(lireInvitation(donnees, ancien), undefined, "le dernier lien remplace le précédent");
  const { expire, ...creation } = lireInvitation(donnees, code);
  assert.ok(Date.parse(expire) > Date.now());
  assert.deepEqual(creation, { nom: undefined, auteur: undefined, estExpiree: false, estCreation: true });
  assert.deepEqual(decrireInvitations(donnees), []);
  assert.equal(accepterInvitation(donnees, { code, nom: "Alice Martin", jeton: JETON }), "alice-martin");
  assert.equal(lireRegistre(donnees).equipe.proprietaire, "alice-martin");
  assert.throws(() => creerCodeCreation(donnees), /déjà un groupe/);
  assert.throws(() => creerCodeCreation(creerDonnees(t)), /déjà un groupe/);
});

test("le serveur accepte les invitations du propriétaire et des administrateurs, et la personne invitée joint le groupe", { timeout: 15_000 }, async (t) => {
  const donnees = creerDonnees(t);
  const PORT = 4391;
  const adresse = `ws://127.0.0.1:${PORT}`;
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => { serveur.kill(); await once(serveur, "exit"); });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  const changer = (qui, demande) => demandes.changerInvitations(adresse, `jeton-${qui}`, demande);
  const lister = async (qui) => (await demandes.demanderProjets(adresse, qui.length === 64 ? qui : `jeton-${qui}`)).equipe;

  assert.match((await changer("chloe", { action: "ajouter", ...DAVID })).erreur, /Seuls/);
  assert.equal((await lister("chloe")).invitations, undefined, "un membre ne voit pas les invitations");
  for (const demande of [{ action: "constructor" }, { action: "ajouter", nom: "David" }, { action: "lire" }, {}]) assert.equal((await changer("alice", demande)).erreur, "Demande incomplète");
  const { code, expire } = await changer("benoit", { action: "ajouter", ...DAVID });
  const [{ id }] = (await lister("alice")).invitations;
  assert.match((await changer("benoit", { action: "attribuer", id, role: "administrateur" })).erreur, /propriétaire/);
  assert.equal((await changer("alice", { action: "attribuer", id, role: "proprietaire" })).erreur, "Demande incomplète");
  assert.deepEqual(await changer("alice", { action: "attribuer", id, role: "administrateur" }), {});

  assert.deepEqual(await demandes.demanderInvitation(adresse, code), { nom: "David Lavoie", expire, estExpiree: false, groupe: "Archives orales", auteur: "Benoît Roy" });
  assert.match((await demandes.demanderInvitation(adresse, "inconnu")).erreur, /n'est plus valide/);
  assert.equal(await demandes.accepterInvitation(adresse, { code, nom: "David Lavoie", jeton: "court" }), "Demande incomplète");
  const accepter = () => demandes.accepterInvitation(adresse, { code, nom: "David Lavoie", jeton: JETON });
  assert.deepEqual(await Promise.all([accepter(), accepter()]), [undefined, undefined], "la même demande, répétée, réussit");
  assert.match(await demandes.accepterInvitation(adresse, { code, nom: "Emma", jeton: "b".repeat(64) }), /n'est plus valide/);
  const { role, membres, invitations } = await lister(JETON);
  assert.deepEqual([role, membres.length, invitations], ["administrateur", 4, []]);
  assert.equal(membres.find((membre) => membre.nom === "David Lavoie").profil.courriel, DAVID.courriel);
  assert.ok(!journal.includes(code) && !journal.includes(JETON), "ni le code ni le jeton dans le journal");
});
