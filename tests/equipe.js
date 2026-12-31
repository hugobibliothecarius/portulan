// Vérifie l'équipe : nom, rôles et membres, dans le fichier, par les commandes et par le serveur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { calculerEmpreinte, estRetiree, lireRegistre, trouverPersonne } from "../src/server/acces.js";
import { demanderProjets, modifierAcces, modifierEquipe, modifierRole, nommerResponsable, quitterGroupe, repond, retirerMembre } from "../src/shared/projets.js";
import { changerRole, creerEquipe, lireEquipe, retirerMembre as retirer } from "../src/server/equipe.js";
import { inviter, nommerEquipe } from "../src/server/invitation.js";
import { completerNiveaux } from "../src/shared/visibilite.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4394;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const SERVEUR = join(import.meta.dirname, "..", "src", "server", "serveur.js");

function creerDossier(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  return donnees;
}
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const REGISTRE = {
  personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Gagnon") },
  projets: {
    atelier: { nom: "Atelier", responsable: "alice", membres: { alice: "modification", chloe: "modification" } },
    budget: { nom: "Budget", responsable: "benoit", membres: { benoit: "modification" } },
  },
};
const ecrire = (donnees, nom, contenu) => remplacerFichier(join(donnees, "registres", nom), JSON.stringify(contenu));
const lire = (donnees, nom) => readFileSync(join(donnees, "registres", nom), "utf8");

async function demarrer(t, donnees) {
  const serveur = spawn(process.execPath, [SERVEUR], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  const arreter = async () => {
    if (serveur.exitCode !== null || serveur.signalCode !== null) return;
    serveur.kill();
    await once(serveur, "exit");
  };
  t.after(arreter);
  while (!journal.includes("Serveur prêt")) await attendre(20);
  return arreter;
}

test("un serveur existant reçoit un groupe sans que ses fichiers changent", (t) => {
  const donnees = creerDossier(t);
  ecrire(donnees, "acces.json", REGISTRE);
  const avant = lire(donnees, "acces.json");
  assert.deepEqual(lireRegistre(donnees).equipe, { visibilite: completerNiveaux(), nom: "Groupe", proprietaire: null, administrateurs: [] }, "sans equipe.json");
  creerEquipe(donnees, REGISTRE.personnes);
  assert.equal(lireEquipe(donnees).proprietaire, null, "aucun choix entre plusieurs personnes");
  nommerEquipe(donnees, " Archives   orales ", "alice martin");
  assert.deepEqual(lireRegistre(donnees).equipe, { visibilite: completerNiveaux(), nom: "Archives orales", proprietaire: "alice", administrateurs: [] });
  creerEquipe(donnees, REGISTRE.personnes);
  assert.equal(lireEquipe(donnees).nom, "Archives orales", "un fichier existant n'est jamais remplacé");
  assert.equal(lire(donnees, "acces.json"), avant);
  assert.throws(() => nommerEquipe(donnees, "Archives orales", "Zoé"), /Aucun résultat/);
  assert.throws(() => nommerEquipe(donnees, "  "), /vide/);
});

test("la première personne est propriétaire, avant ou après le premier démarrage du serveur", (t) => {
  const [avant, apres] = [creerDossier(t), creerDossier(t)];
  inviter(avant, "Alice Martin");
  assert.equal(existsSync(situerRegistre(avant, "equipe")), false, "le serveur crée le fichier");
  assert.throws(() => nommerEquipe(avant, "Archives orales"), /Démarrer le serveur/);
  creerEquipe(avant, lireRegistre(avant).personnes);
  creerEquipe(apres, {});
  inviter(apres, "Alice Martin");
  for (const donnees of [avant, apres]) {
    inviter(donnees, "Benoît Roy");
    assert.equal(lireRegistre(donnees).equipe.proprietaire, "alice-martin");
  }
});

test("un nouveau groupe commence sans champ, et un groupe qui a déjà des projets conserve les siens", (t) => {
  const [neuf, ancien] = [creerDossier(t), creerDossier(t)];
  creerEquipe(neuf, {}, true);
  assert.deepEqual(lireEquipe(neuf).reglages, { projets: { champs: [], disposition: [] }, mandats: { champs: [], disposition: [] } });
  creerEquipe(ancien, REGISTRE.personnes, false);
  assert.equal(lireEquipe(ancien).reglages, undefined);
  creerEquipe(ancien, REGISTRE.personnes, true);
  assert.equal(lireEquipe(ancien).reglages, undefined, "un fichier existant n'est jamais remplacé");
});

test("au premier démarrage, le serveur reconnaît un nouveau groupe", async (t) => {
  const lireReglages = async (registre) => {
    const donnees = creerDossier(t);
    ecrire(donnees, "acces.json", registre);
    const arreter = await demarrer(t, donnees);
    await arreter();
    return lireEquipe(donnees).reglages;
  };
  assert.deepEqual((await lireReglages({ ...REGISTRE, projets: {} })).projets, { champs: [], disposition: [] });
  assert.equal(await lireReglages(REGISTRE), undefined);
});

test("une personne retirée puis invitée de nouveau ne retrouve pas ses anciens accès", (t) => {
  const donnees = creerDossier(t);
  ecrire(donnees, "acces.json", REGISTRE);
  retirer(donnees, "chloe");
  assert.equal(trouverPersonne(lireRegistre(donnees), "jeton-chloe"), null);
  assert.deepEqual(["chloe", "alice", "inconnu"].map((id) => estRetiree(lireRegistre(donnees), `jeton-${id}`)), [true, false, false]);
  assert.throws(() => inviter(donnees, "Benoît Roy"), /déjà ce nom/);
  assert.equal(inviter(donnees, "Chloé Gagnon").id, "chloe-gagnon");
  retirer(donnees, "chloe-gagnon");
  const { id, jeton } = inviter(donnees, "Chloé Gagnon");
  assert.equal(id, "chloe-gagnon-2");
  assert.equal(trouverPersonne(lireRegistre(donnees), jeton), id);
});

test("un fichier abîmé arrête la lecture : une personne retirée ne retrouve pas son accès", (t) => {
  const donnees = creerDossier(t);
  ecrire(donnees, "acces.json", REGISTRE);
  for (const abime of ["", "{}", '{ "nom": "Archives" }', "null"]) {
    remplacerFichier(situerRegistre(donnees, "equipe"), abime);
    assert.throws(() => lireRegistre(donnees));
  }
});

test("la commande « equipe » affiche et modifie le groupe", (t) => {
  const donnees = creerDossier(t);
  ecrire(donnees, "acces.json", REGISTRE);
  creerEquipe(donnees, REGISTRE.personnes);
  const lancer = (...options) => spawnSync(process.execPath, [SERVEUR, "equipe", ...options], { env: { ...process.env, DONNEES: donnees }, encoding: "utf8" });
  assert.match(lancer().stdout, /Groupe : Groupe\nPropriétaire : aucun\nAdministrateurs : aucun\nMembres : Alice Martin, Benoît Roy, Chloé Gagnon/);
  assert.match(lancer("Archives orales", "Alice Martin").stdout, /Groupe : Archives orales\nPropriétaire : Alice Martin/);
  assert.match(lancer("Archives sonores").stdout, /Archives sonores\nPropriétaire : Alice Martin/, "le propriétaire reste le même");
  assert.equal(lancer("Archives", "Zoé").status, 1);
});

test("l'ancienne clé « responsable » est lue, une clé inconnue est conservée, et un nouveau propriétaire n'est plus administrateur", (t) => {
  const donnees = creerDossier(t);
  ecrire(donnees, "acces.json", REGISTRE);
  ecrire(donnees, "equipe.json", { nom: "Archives", responsable: "alice", retires: [], champs: [1] });
  assert.deepEqual(lireRegistre(donnees).equipe, { visibilite: completerNiveaux(), nom: "Archives", proprietaire: "alice", administrateurs: [] });
  changerRole(donnees, "benoit", "administrateur");
  changerRole(donnees, "benoit", "administrateur");
  assert.deepEqual(JSON.parse(lire(donnees, "equipe.json")), { nom: "Archives", proprietaire: "alice", administrateurs: ["benoit"], retires: [], champs: [1] });
  changerRole(donnees, "benoit", "proprietaire");
  assert.deepEqual(lireRegistre(donnees).equipe, { visibilite: completerNiveaux(), nom: "Archives", proprietaire: "benoit", administrateurs: ["alice"] });
  nommerEquipe(donnees, "Archives", "Alice Martin");
  assert.deepEqual(lireRegistre(donnees).equipe, { visibilite: completerNiveaux(), nom: "Archives", proprietaire: "alice", administrateurs: [] }, "par la commande, l'ancien propriétaire n'a plus de rôle");
  changerRole(donnees, "chloe", "administrateur");
  retirer(donnees, "chloe");
  assert.deepEqual(lireEquipe(donnees).administrateurs, []);
});

test("le propriétaire donne les rôles, un administrateur retire un membre, et un retrait coupe l'accès immédiatement", { timeout: 15_000 }, async (t) => {
  const donnees = creerDossier(t);
  ecrire(donnees, "acces.json", { ...REGISTRE, personnes: { ...REGISTRE.personnes, david: personne("david", "David Lavoie") } });
  const avant = lire(donnees, "acces.json");
  ecrire(donnees, "equipe.json", { nom: "Équipe", proprietaire: "alice", administrateurs: ["david"], retires: [] });
  await demarrer(t, donnees);
  const lireListe = (id) => demanderProjets(ADRESSE, `jeton-${id}`);
  const nommer = (jeton, id, role) => modifierRole(ADRESSE, `jeton-${jeton}`, { id, role });
  const enlever = (jeton, id) => retirerMembre(ADRESSE, `jeton-${jeton}`, { id });

  const { equipe } = await lireListe("benoit");
  assert.deepEqual([equipe.nom, equipe.role, equipe.membres.map(({ id, role }) => [id, role])],
    ["Groupe", "membre", [["alice", "proprietaire"], ["benoit", "membre"], ["chloe", "membre"], ["david", "administrateur"]]]);
  assert.match(await modifierEquipe(ADRESSE, "jeton-benoit", { nom: "Autre" }), /Seuls le propriétaire/);
  assert.match(await modifierEquipe(ADRESSE, "jeton-alice", { nom: " " }), /vide/);
  assert.equal(await modifierEquipe(ADRESSE, "jeton-david", { nom: "  Archives  orales " }), undefined, "un administrateur modifie le nom");
  assert.equal((await lireListe("benoit")).equipe.nom, "Archives orales");

  assert.equal((await lireListe("benoit")).equipe.adresse, "");
  assert.match(await modifierEquipe(ADRESSE, "jeton-benoit", { adresse: "wss://archives.exemple.org" }), /Seuls le propriétaire/);
  assert.match(await modifierEquipe(ADRESSE, "jeton-alice", { adresse: "ws://exemple.org" }), /pas celle d'un serveur/);
  assert.equal(await modifierEquipe(ADRESSE, "jeton-alice", { adresse: "wss://archives.exemple.org" }), undefined);
  assert.equal((await lireListe("benoit")).equipe.adresse, "wss://archives.exemple.org");
  assert.equal((await lireListe("benoit")).equipe.nom, "Archives orales", "le nom demeure");
  assert.equal(await modifierEquipe(ADRESSE, "jeton-alice", { adresse: "" }), undefined);
  assert.equal((await lireListe("benoit")).equipe.adresse, "");
  assert.deepEqual([await repond(ADRESSE), await repond("ws://127.0.0.1:9")], [true, false]);

  for (const jeton of ["benoit", "david"]) assert.match(await nommer(jeton, jeton, "proprietaire"), /Seul le propriétaire/);
  for (const [id, role] of [["zoe", "membre"], ["__proto__", "proprietaire"]]) assert.match(await nommer("alice", id, role), /plus membre/);
  assert.match(await nommer("alice", "benoit", "roi"), /incomplète/);
  assert.match(await nommer("alice", "alice", "membre"), /autre propriétaire/);

  assert.match(await enlever("benoit", "chloe"), /Seuls le propriétaire/);
  for (const jeton of ["alice", "david"]) assert.match(await enlever(jeton, "alice"), /ne peut pas être retiré/);
  assert.match(await enlever("david", "david"), /Seul le propriétaire peut retirer/);
  assert.match(await enlever("david", "benoit"), /Benoît Roy est responsable de « Budget »/);

  const quitter = (id) => quitterGroupe(ADRESSE, `jeton-${id}`);
  assert.match(await quitter("alice"), /autre propriétaire/);
  assert.match(await quitter("benoit"), /Vous êtes responsable de « Budget »/);

  // Une fenêtre de Chloé est ouverte sur une note au moment du retrait.
  const reponse = await fetch(`http://127.0.0.1:${PORT}/notes`, { method: "POST", headers: { Authorization: "Bearer jeton-chloe" }, body: JSON.stringify({ projet: "atelier", nom: "plan" }) });
  const connexion = new HocuspocusProvider({ url: ADRESSE, name: `atelier/${(await reponse.json()).id}`, token: "jeton-chloe" });
  t.after(() => connexion.destroy());
  await new Promise((recu) => connexion.on("synced", recu));
  const fermeture = new Promise((recu) => connexion.on("close", recu));
  assert.equal(await enlever("david", "chloe"), undefined);
  await fermeture;
  assert.deepEqual(await lireListe("chloe"), { erreur: "Accès refusé", refus: true, retire: true });
  assert.equal((await lireListe("inconnu")).retire, false);

  assert.equal(await nommer("alice", "benoit", "proprietaire"), undefined);
  assert.equal((await lireListe("alice")).equipe.role, "administrateur", "l'ancien propriétaire devient administrateur");
  assert.equal((await lireListe("benoit")).equipe.role, "proprietaire");
  assert.match(await nommer("alice", "alice", "proprietaire"), /Seul le propriétaire/);
  assert.equal(lire(donnees, "acces.json"), avant, "acces.json reste intact");
});

test("le propriétaire a les droits du responsable dans tous les projets, et les perd avec ce rôle", { timeout: 15_000 }, async (t) => {
  const donnees = creerDossier(t);
  ecrire(donnees, "acces.json", REGISTRE);
  ecrire(donnees, "equipe.json", { nom: "Équipe", proprietaire: "alice", administrateurs: ["chloe"], retires: [] });
  await demarrer(t, donnees);
  const trouverBudget = async (id) => { const { projets, autres } = await demanderProjets(ADRESSE, `jeton-${id}`); return [...projets, ...autres].find((projet) => projet.id === "budget"); };
  const changer = (jeton, personnes, droit) => modifierAcces(ADRESSE, `jeton-${jeton}`, { projet: "budget", personnes, droit });
  const nommer = (jeton, responsable) => nommerResponsable(ADRESSE, `jeton-${jeton}`, { projet: "budget", responsable });

  const budget = await trouverBudget("alice");
  assert.deepEqual([budget.droit, budget.estResponsable, budget.responsable, budget.membres.map(({ id }) => id)], ["modification", true, "Benoît Roy", ["benoit"]], "sans être inscrite parmi les participants");
  assert.equal(budget.participe, false, "le projet n'est pas dans « Mes projets »");
  assert.equal((await trouverBudget("chloe")).droit, null, "un administrateur n'a rien de plus");
  assert.match(await changer("chloe", ["chloe"], "lecture"), /Seul le responsable/);

  assert.match(await changer("alice", ["benoit"], null), /conserve son accès/, "le responsable n'est jamais retiré, même par le propriétaire");
  assert.match(await nommer("alice", "chloe"), /participer/);
  assert.equal(await changer("alice", ["chloe"], "lecture"), undefined);
  assert.equal(await nommer("alice", "chloe"), undefined);
  assert.deepEqual((await trouverBudget("chloe")).membres.map(({ id, droit }) => [id, droit]), [["benoit", "modification"], ["chloe", "modification"]], "une personne en lecture reçoit le rôle « Contributeur »");

  const lireAvis = async (id) => (await demanderProjets(ADRESSE, `jeton-${id}`)).notifications.map(({ genre, projet, nom, noms, responsable }) => [genre, projet, nom, noms[0], responsable]);
  assert.deepEqual(await lireAvis("benoit"), [["responsable", "budget", "Budget", "Alice Martin", "Chloé Gagnon"]], "le responsable remplacé est avisé");
  assert.equal(await changer("alice", ["benoit"], null), undefined);
  assert.deepEqual(await lireAvis("benoit"), [["retrait", null, "Budget", "Alice Martin", "Chloé Gagnon"]], "il l'est aussi de son retrait, sans accès au projet");
  assert.deepEqual([await lireAvis("alice"), await lireAvis("chloe")], [[], []]);

  // La fenêtre d'Alice est ouverte sur une note du projet au moment où elle cède son rôle.
  const reponse = await fetch(`http://127.0.0.1:${PORT}/notes`, { method: "POST", headers: { Authorization: "Bearer jeton-alice" }, body: JSON.stringify({ projet: "budget", nom: "plan" }) });
  const connexion = new HocuspocusProvider({ url: ADRESSE, name: `budget/${(await reponse.json()).id}`, token: "jeton-alice" });
  t.after(() => connexion.destroy());
  await new Promise((recu) => connexion.on("synced", recu));
  const fermeture = new Promise((recu) => connexion.on("close", recu));
  assert.equal(await modifierRole(ADRESSE, "jeton-alice", { id: "chloe", role: "proprietaire" }), undefined);
  await fermeture;
  assert.equal((await trouverBudget("alice")).droit, null);
});

test("un membre quitte le groupe de lui-même, un administrateur aussi", { timeout: 15_000 }, async (t) => {
  const donnees = creerDossier(t);
  ecrire(donnees, "acces.json", { ...REGISTRE, personnes: { ...REGISTRE.personnes, david: personne("david", "David Lavoie") } });
  ecrire(donnees, "equipe.json", { nom: "Équipe", proprietaire: "alice", administrateurs: ["david"], retires: [] });
  await demarrer(t, donnees);
  for (const id of ["chloe", "david"]) {
    assert.equal(await quitterGroupe(ADRESSE, `jeton-${id}`), undefined);
    assert.equal((await demanderProjets(ADRESSE, `jeton-${id}`)).refus, true, "son accès est refusé");
  }
  const { equipe } = await demanderProjets(ADRESSE, "jeton-alice");
  assert.deepEqual(equipe.membres.map(({ id }) => id), ["alice", "benoit"]);
});
