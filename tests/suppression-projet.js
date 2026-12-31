// Vérifie la suppression d'un projet ou d'un mandat entier sur le serveur : droits, restauration, titre repris, liens, notifications et suppression définitive.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import * as Y from "yjs";
import { calculerEmpreinte } from "../src/server/acces.js";
import { modifierEquipe } from "../src/server/equipe.js";
import { associerNote, commenterNote, creerMandat, creerNote, creerProjet, demanderCommentaires, demanderMentions, demanderNote, demanderProjets, demanderRecherche, demanderVersions, effacerNote, modifierAcces, restaurerNote, retirerMembre, supprimerNote } from "../src/shared/projets.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4375;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const REGISTRE = JSON.stringify({
  personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Lavoie"), david: personne("david", "David Morin") },
  projets: { guide: { nom: "Guide", responsable: "benoit", membres: { benoit: "modification", chloe: "modification" } } },
});

async function demarrer(donnees) {
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  for (const sortie of [serveur.stdout, serveur.stderr]) sortie.on("data", (texte) => { journal += texte; });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  return { lireJournal: () => journal, arreter: async () => { serveur.kill(); await once(serveur, "exit"); } };
}
async function preparer(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  remplacerFichier(situerRegistre(donnees, "acces"), REGISTRE);
  let serveur = await demarrer(donnees);
  modifierEquipe(donnees, { nom: "Archives", proprietaire: "alice" });
  t.after(async () => {
    await serveur.arreter();
    rmSync(donnees, { recursive: true });
  });
  const relancer = async (changer) => {
    await serveur.arreter();
    changer();
    serveur = await demarrer(donnees);
  };
  const lireFichier = (nom) => JSON.parse(readFileSync(join(donnees, nom), "utf8"));
  return { donnees, relancer, lireFichier, lireJournal: () => serveur.lireJournal() };
}
const appeler = (action) => (qui, demande) => action(ADRESSE, `jeton-${qui}`, demande);
const [supprimer, restaurer, effacer] = [supprimerNote, restaurerNote, effacerNote].map((action) => (qui, projet, suite) => appeler(action)(qui, { projet, entier: true, ...suite }));
const lister = (qui) => demanderProjets(ADRESSE, `jeton-${qui}`);
const nommer = (projets) => projets.map(({ nom }) => nom);
const creer = async (qui, nom, texte = "", action = creerProjet) => {
  const id = randomUUID();
  return { id, ...await appeler(action)(qui, { id, nom, texte }) };
};
// Ouvre une note comme une page le fait. changer(texte) : facultatif. Retourne le texte.
async function ouvrir(qui, projet, id, changer = () => {}) {
  const document = new Y.Doc();
  const connexion = new HocuspocusProvider({ url: ADRESSE, name: `${projet}/${id}`, document, token: `jeton-${qui}` });
  await new Promise((recu) => { connexion.on("synced", recu); });
  const texte = document.getText("contenu");
  changer(texte);
  while (connexion.hasUnsyncedChanges) await attendre(10);
  connexion.destroy();
  return texte.toString();
}
const ecrire = (projet, id, texte) => ouvrir("benoit", projet, id, (contenu) => contenu.insert(0, texte));
const lireNote = (qui, projet, id) => ouvrir(qui, projet, id);
const lireTexte = async (qui, mot) => (await demanderRecherche(ADRESSE, `jeton-${qui}`, mot)).notes;

test("un projet supprimé est restauré avec ses notes, leur historique, ses commentaires et ses accès", { timeout: 20_000 }, async (t) => {
  const { lireFichier } = await preparer(t);
  const { projet, id } = await creer("benoit", "Atlas", "---\ntags: [carte]\n---\nTexte unique.\n");
  await appeler(modifierAcces)("benoit", { projet, personnes: ["chloe"], droit: "lecture" });
  const [plan, brouillon] = [randomUUID(), randomUUID()];
  await appeler(creerNote)("benoit", { projet, id: plan, nom: "Plan" });
  await appeler(creerNote)("benoit", { projet, id: brouillon, nom: "Brouillon" });
  await appeler(supprimerNote)("benoit", { projet, id: brouillon });
  await commenterNote(ADRESSE, "jeton-benoit", { projet, id }, { action: "ajouter", id: randomUUID(), texte: "À vérifier", destinataires: [] });
  const versions = (await appeler(demanderVersions)("chloe", { projet, id })).versions.length;
  const [avant] = (await lister("chloe")).projets.filter((autre) => autre.id === projet);
  assert.ok(versions > 0);

  assert.equal(await supprimer("chloe", projet), "Seul le responsable peut supprimer ce projet.");
  assert.equal(await supprimer("david", projet), "Accès refusé");
  assert.equal(await supprimer("benoit", projet), undefined);
  assert.equal(await supprimer("benoit", projet), undefined, "la même demande, reçue deux fois");
  assert.equal(lireFichier("registres/projets.json")[projet].supprime.personne, "benoit");

  const [alice, benoit, chloe, david] = await Promise.all(["alice", "benoit", "chloe", "david"].map(lister));
  for (const liste of [alice, benoit, chloe, david]) assert.ok(![...liste.projets, ...liste.autres].some((autre) => autre.id === projet));
  const [supprime] = benoit.projetsSupprimes;
  assert.deepEqual([supprime.id, supprime.nom, supprime.sorte, supprime.notes, supprime.personne, supprime.responsable, supprime.motsCles], [projet, "Atlas", undefined, 1, "Benoît Roy", "Benoît Roy", ["carte"]]);
  assert.deepEqual(supprime.titres, [{ id: plan, titre: "Plan" }]);
  assert.deepEqual([alice, chloe, david].map((liste) => liste.projetsSupprimes.length), [1, 0, 0], "le propriétaire du groupe le restaure aussi");
  assert.deepEqual([alice, chloe, david].map((liste) => nommer(liste.projetsRetires)), [["Atlas"], ["Atlas"], []], "une personne sans accès n'apprend rien");
  assert.deepEqual(Object.values(chloe.projetsRetires[0].empreintes).map((empreinte) => empreinte.length), [64, 64], "le texte reçu de chaque note est reconnu");
  assert.deepEqual(chloe.notifications.filter(({ genre }) => genre === "suppression").map(({ projet: lien, nom, sorte, noms, lue }) => [lien, nom, sorte, noms, lue]), [[null, "Atlas", "projet", ["Benoît Roy"], false]]);
  assert.equal(benoit.notifications.length, 0);

  assert.deepEqual(await appeler(demanderNote)("chloe", { projet, id: plan }), { erreur: "Ce projet a été supprimé", supprimee: true });
  assert.equal((await appeler(demanderNote)("david", { projet, id: plan })).refus, true);
  assert.ok((await appeler(demanderCommentaires)("benoit", { projet, id })).erreur);
  assert.ok((await appeler(creerNote)("benoit", { projet, id: randomUUID(), nom: "Autre" })).refus);
  assert.deepEqual(await lireTexte("benoit", "unique"), []);

  assert.ok((await restaurer("chloe", projet)).erreur);
  assert.deepEqual(await restaurer("benoit", projet), { nom: "Atlas" });
  assert.deepEqual(await restaurer("benoit", projet), { nom: "Atlas" }, "la même demande, reçue deux fois");
  const liste = await lister("chloe");
  const [apres] = liste.projets.filter((autre) => autre.id === projet);
  assert.deepEqual({ ...apres, visite: avant.visite }, avant, "rien n'a changé pour un participant");
  assert.deepEqual(liste.projetsRetires, []);
  assert.deepEqual(liste.notifications.filter(({ note }) => !note).map(({ genre, projet: lien, nom, noms, lue }) => [genre, lien, nom, noms, lue]), [["restauration", projet, "Atlas", ["Benoît Roy"], false]], "la restauration remplace la suppression");
  assert.equal((await lister("benoit")).notifications.length, 0, "la personne qui restaure n'est pas avisée");
  assert.equal((await appeler(demanderVersions)("chloe", { projet, id })).versions.length, versions);
  assert.equal((await appeler(demanderCommentaires)("chloe", { projet, id })).conversations.length, 1);
  assert.equal((await lister("benoit")).projets.find((autre) => autre.id === projet).suppressions[0].nom, "Brouillon", "une note déjà supprimée se restaure encore seule");
});

test("un projet d'acces.json, un mandat et l'espace du groupe suivent la même règle", { timeout: 20_000 }, async (t) => {
  const { donnees, relancer } = await preparer(t);
  const acces = readFileSync(situerRegistre(donnees, "acces"), "utf8");
  assert.equal(await supprimer("alice", "guide"), undefined, "le propriétaire du groupe a les droits du responsable");
  assert.deepEqual((await lister("benoit")).notifications.map(({ genre, noms }) => [genre, noms]), [["suppression", ["Alice Martin"]]]);
  assert.equal(readFileSync(situerRegistre(donnees, "acces"), "utf8"), acces);
  await relancer(() => {});
  assert.deepEqual((await lister("benoit")).projets, [], "il demeure supprimé après un redémarrage");
  assert.deepEqual(await restaurer("benoit", "guide"), { nom: "Guide" });
  assert.deepEqual((await lister("chloe")).projets.map(({ nom, droit, membres }) => [nom, droit, membres.length]), [["Guide", "modification", 2]]);

  const { projet: mandat } = await creer("benoit", "Formation", "", creerMandat);
  assert.equal(await supprimer("benoit", mandat), undefined);
  assert.deepEqual((await lister("benoit")).projetsSupprimes.map(({ nom, sorte }) => [nom, sorte]), [["Formation", "mandat"]]);
  const { projet: autre } = await creer("benoit", "Formation", "", creerMandat);
  assert.deepEqual(await restaurer("benoit", mandat), { nom: "Formation 2" });
  assert.deepEqual(nommer((await lister("benoit")).mandats).sort(), ["Formation", "Formation 2"]);
  assert.notEqual(autre, mandat);
  const { espaceEquipe } = await lister("alice");
  assert.equal(await supprimer("alice", espaceEquipe.id), "Accès refusé");
  assert.equal(await supprimer("alice", 12), "Demande incomplète");
  assert.equal(await supprimer("alice", "absent"), "Accès refusé");
  assert.equal(await appeler(supprimerNote)("alice", { projet: "guide" }), "Demande incomplète", "sans identifiant, une demande ne supprime jamais un projet entier");
});

test("un titre repris donne un numéro au projet restauré, et ses liens le suivent", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  const { projet, id: principale } = await creer("benoit", "Atlas", "Texte ancien.\n");
  const { id } = await creer("benoit", "Carnet", `Voir [l'atlas](../${projet}/Atlas.md).\n`);
  assert.equal(await supprimer("benoit", projet), undefined);
  assert.equal((await creer("chloe", "Atlas")).nom, "Atlas");
  assert.deepEqual(await restaurer("benoit", projet), { nom: "Atlas 2" });
  const restaure = (await lister("benoit")).projets.find((autre) => autre.id === projet);
  assert.deepEqual([restaure.nom, nommer(restaure.notes)], ["Atlas 2", ["Atlas 2"]]);
  const lireMentions = async () => (await appeler(demanderMentions)("benoit", { projet, id: principale })).mentions.map((mention) => mention.id);
  assert.deepEqual(await lireMentions(), [id]);

  assert.equal(await supprimer("benoit", projet, { liens: true }), undefined);
  await restaurer("benoit", projet);
  assert.deepEqual(await lireMentions(), []);
  assert.equal((await lireTexte("benoit", "l'atlas"))[0].id, id, "le texte du lien demeure");
});

test("une suppression définitive efface toutes les traces du projet, sans toucher aux autres notes supprimées", { timeout: 30_000 }, async (t) => {
  const { donnees, lireFichier, relancer, lireJournal } = await preparer(t);
  // L'identifiant de ce projet est aussi le nom d'un dossier de la corbeille.
  const { projet, id } = await creer("benoit", "Notes", "Texte secret.\n");
  assert.equal(projet, "notes");
  const { projet: temoin } = await creer("benoit", "Témoin");
  const [plan, ancienne, autre] = [randomUUID(), randomUUID(), randomUUID()];
  await appeler(creerNote)("benoit", { projet, id: plan, nom: "Plan" });
  await appeler(creerNote)("benoit", { projet, id: ancienne, nom: "Ancienne" });
  await appeler(creerNote)("benoit", { projet: temoin, id: autre, nom: "Autre" });
  await appeler(supprimerNote)("benoit", { projet, id: ancienne });
  await appeler(supprimerNote)("benoit", { projet: temoin, id: autre });
  await commenterNote(ADRESSE, "jeton-benoit", { projet, id }, { action: "ajouter", id: randomUUID(), texte: "Secret", destinataires: [] });
  assert.match(await effacer("benoit", projet), /n'est plus supprimé/);
  await supprimer("benoit", projet);
  assert.equal(await effacer("chloe", projet), "Accès refusé");
  assert.deepEqual([await effacer("benoit", projet), await effacer("benoit", projet)], [undefined, undefined], "la même demande, reçue deux fois");

  const fichiers = readdirSync(donnees, { recursive: true });
  for (const trace of [id, plan, ancienne, "Ancienne ("]) assert.deepEqual(fichiers.filter((chemin) => chemin.includes(trace)), []);
  assert.doesNotMatch(["registres/notes.json", "registres/activite.json", "corbeille/suppressions.json"].map((nom) => JSON.stringify(lireFichier(nom))).join(), new RegExp([id, plan, ancienne].join("|")));
  assert.ok(existsSync(join(donnees, "corbeille", "notes", `${autre}.yjs`)));
  assert.equal((await appeler(restaurerNote)("benoit", { projet: temoin, id: autre })).nom, "Autre");
  assert.match((await restaurer("benoit", projet)).erreur, /ne peut plus être restauré/);
  assert.deepEqual((await lister("benoit")).projetsSupprimes, []);
  assert.notEqual((await creer("benoit", "Notes")).projet, projet, "son identifiant n'est pas repris");

  // Le délai d'un projet est terminé : il est effacé au démarrage.
  await supprimer("benoit", temoin);
  await relancer(() => {
    const projets = lireFichier("registres/projets.json");
    projets[temoin].supprime.date = "2020-01-01T00:00:00.000Z";
    remplacerFichier(situerRegistre(donnees, "projets"), JSON.stringify(projets));
  });
  assert.deepEqual([lireFichier("registres/projets.json")[temoin].supprime, JSON.stringify(lireFichier("registres/notes.json")).includes(autre)], [{ efface: true }, false]);
  assert.doesNotMatch(lireJournal(), /non effacé|non nettoyé/);
});

test("un projet dont le responsable a quitté le groupe est restauré par le propriétaire, qui en devient responsable", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  await supprimer("benoit", "guide");
  assert.equal(await retirerMembre(ADRESSE, "jeton-alice", { id: "benoit" }), undefined);
  assert.deepEqual(await restaurer("alice", "guide"), { nom: "Guide" });
  const [guide] = (await lister("alice")).projets;
  assert.deepEqual([guide.responsable, guide.estResponsable], ["Alice Martin", true]);
});

test("les notes non choisies d'un projet supprimé sont conservées parmi les ressources", { timeout: 20_000 }, async (t) => {
  const { lireFichier, lireJournal } = await preparer(t);
  const [plan, compte, brouillon] = [randomUUID(), randomUUID(), randomUUID()];
  const { projet, id } = await creer("benoit", "Atlas", "Voir [Plan](Plan.md).\n");
  await appeler(modifierAcces)("benoit", { projet, personnes: ["chloe"], droit: "modification" });
  await appeler(modifierAcces)("benoit", { projet, personnes: ["david"], droit: "lecture" });
  for (const [qui, note, nom] of [["chloe", plan, "Plan"], ["benoit", compte, "Compte rendu"], ["benoit", brouillon, "Brouillon"]]) await appeler(creerNote)(qui, { projet, id: note, nom });
  await ecrire(projet, plan, "Mot unique. [[Compte rendu]] et [Atlas](Atlas.md).");
  const { id: autre, projet: guide } = await creer("benoit", "Voisin", `Lien [Plan](../${projet}/Plan.md).\n`);
  await commenterNote(ADRESSE, "jeton-benoit", { projet, id: plan }, { action: "ajouter", id: randomUUID(), texte: "À vérifier", destinataires: [] });
  const versions = (await appeler(demanderVersions)("chloe", { projet, id: plan })).versions.length;
  assert.ok(versions > 0);
  assert.equal((await lister("benoit")).choixNotes, true);

  assert.equal(await supprimer("benoit", projet, { notes: "Plan" }), "Demande incomplète");
  assert.equal(await supprimer("benoit", projet, { notes: [brouillon, id, "inconnue"] }), undefined, lireJournal());
  const [benoit, chloe, david] = await Promise.all(["benoit", "chloe", "david"].map(lister));
  assert.deepEqual([benoit, chloe, david].map(({ projets }) => projets.some((un) => un.id === projet)), [false, false, false]);
  const trouver = (liste, note) => liste.notesPartagees.find(({ notes }) => notes.some((une) => une.id === note));
  const espace = trouver(chloe, plan);
  assert.deepEqual([espace.type, espace.responsable, espace.droit, espace.notes[0].nom], ["ressources", "Chloé Lavoie", "modification", "Ressources/Plan"], "la personne qui l'a créée en est responsable");
  assert.deepEqual([trouver(benoit, plan).droit, trouver(david, plan).droit, trouver(benoit, compte).responsable], ["modification", "lecture", "Benoît Roy"]);
  assert.equal(trouver(benoit, brouillon), undefined);
  assert.equal((await appeler(demanderVersions)("chloe", { projet: espace.id, id: plan })).versions.length >= versions, true);
  assert.equal((await demanderCommentaires(ADRESSE, "jeton-david", { projet: espace.id, id: plan })).conversations.length, 1);

  // Les liens suivent, dans les deux sens.
  const suite = trouver(benoit, compte).id;
  assert.equal(await lireNote("chloe", espace.id, plan), `Mot unique. [Compte rendu](../../${suite}/Ressources/Compte%20rendu.md) et [Atlas](../../${projet}/Atlas.md).`);
  assert.equal(await lireNote("benoit", guide, autre), `Lien [Plan](../${espace.id}/Ressources/Plan.md).\n`);

  // Une note supprimée avec le projet est restaurée seule : elle rejoint les autres, et le projet demeure supprimé.
  const reprendre = (qui, note) => appeler(restaurerNote)(qui, { projet, id: note });
  assert.deepEqual([(await reprendre("chloe", brouillon)).erreur, (await reprendre("benoit", id)).erreur], ["Accès refusé", "Cette note est restaurée avec le projet"]);
  const reprise = await reprendre("benoit", brouillon);
  assert.deepEqual([reprise.erreur, reprise.id, reprise.nom], [undefined, brouillon, "Ressources/Brouillon"], lireJournal());
  assert.deepEqual(await reprendre("benoit", brouillon), reprise, "la même demande, reçue deux fois");
  const suivante = await lister("david");
  assert.deepEqual([trouver(suivante, brouillon).droit, suivante.projets.some((un) => un.id === projet)], ["lecture", false]);
  assert.deepEqual((await lister("benoit")).projetsSupprimes.map(({ id: un, notes, titres }) => [un, notes, titres]), [[projet, 0, []]]);

  // Le projet restauré ne reprend pas les notes placées parmi les ressources.
  await restaurer("benoit", projet);
  const [atlas] = (await lister("benoit")).projets.filter((un) => un.id === projet);
  assert.deepEqual(atlas.notes.map(({ nom }) => nom).toSorted(), ["Atlas"]);
  assert.equal(await lireNote("benoit", projet, id), `Voir [Plan](../${espace.id}/Ressources/Plan.md).\n`);
  assert.equal(lireFichier("registres/notes.json")[plan].projet, espace.id);
});

test("une ressource partagée est associée à un projet, avec ses liens, son historique et les accès du projet", { timeout: 20_000 }, async (t) => {
  const { lireFichier } = await preparer(t);
  const [associer, demander] = [associerNote, demanderNote].map(appeler);
  const [plan, voisine] = [randomUUID(), randomUUID()];
  const { projet } = await creer("benoit", "Atlas");
  await appeler(modifierAcces)("benoit", { projet, personnes: ["david"], droit: "modification" });
  await appeler(creerNote)("benoit", { projet, id: plan, nom: "Plan" });
  await appeler(creerNote)("benoit", { projet: "guide", id: voisine, nom: "Voisine" });
  await ecrire("guide", voisine, `Lien [Plan](../${projet}/Plan.md).`);
  await supprimer("benoit", projet, { notes: [] });
  const trouver = async (qui) => (await lister(qui)).notesPartagees.find(({ notes }) => notes.some(({ id }) => id === plan));
  const { id: espace } = await trouver("benoit");

  // Une page encore ouverte à l'ancienne place trouve la nouvelle.
  assert.deepEqual(await demander("david", { projet, id: plan }), { id: plan, nom: "Ressources/Plan", projet: espace });
  assert.equal((await demander("chloe", { projet, id: plan })).refus, true, "sans accès, rien n'est révélé");

  assert.equal((await associer("david", { projet: espace, id: plan, cible: "guide" })).erreur, "Accès refusé", "il ne participe pas au projet");
  const autre = await creer("david", "Autre");
  assert.equal((await associer("david", { projet: espace, id: plan, cible: autre.projet })).erreur, "Seul le responsable peut associer cette note.");
  assert.equal((await associer("benoit", { projet: "guide", id: voisine, cible: projet })).erreur, "Accès refusé", "le projet est supprimé");
  assert.ok((await associer("benoit", { projet: espace, id: plan, cible: "guide", titre: "Voisine" })).erreur, "titre déjà pris");
  assert.deepEqual(await associer("benoit", { projet: espace, id: plan, cible: "guide" }), { id: plan, nom: "Plan" });
  assert.deepEqual(await associer("benoit", { projet: espace, id: plan, cible: "guide" }), { id: plan, nom: "Plan" }, "la même demande, reçue deux fois");

  const guide = (await lister("chloe")).projets.find(({ id }) => id === "guide");
  assert.ok(guide.notes.some(({ id, nom }) => id === plan && nom === "Plan"));
  assert.equal(await trouver("david"), undefined);
  assert.equal((await demander("david", { projet: espace, id: plan })).erreur !== undefined, true);
  assert.equal(await lireNote("chloe", "guide", voisine), "Lien [Plan](Plan.md).");
  assert.equal(lireFichier("registres/notes.json")[plan].responsable, "benoit");
});
