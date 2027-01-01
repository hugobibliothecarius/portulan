// Vérifie que les commentaires d'une note sont associés à ses versions : une restauration retire ceux qui sont plus récents, sans les effacer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, renameSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { ouvrirLocales } from "../src/main/locales.js";
import { calculerEmpreinte } from "../src/server/acces.js";
import { conserverCommentaires, lireCommentaires } from "../src/server/commentaires.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerCommentaires, situerHistorique, situerRegistre } from "../src/server/fichiers-serveur.js";
import { ecrireVersion, effacerVersions, fermerExclusions, lireExclusions, lireExclusionsVersion, listerVersions, nettoyer, nommerVersion, retenirConservees, retenirConversations } from "../src/server/historique.js";
import { ESPACE } from "../src/shared/espace.js";
import { decrireNotifications } from "../src/shared/notifications-liste.js";
import { commenterNote, demanderCommentaires, demanderNotifications, demanderProjets, demanderVersion, demanderVersions, envoyerVisible, fusionnerNotes, modifierVisibilite, partagerNote, retablirVersion } from "../src/shared/projets.js";

const lireTextes = (conversations) => conversations?.map(({ commentaires }) => commentaires.map(({ texte }) => texte).join(" / "));
const heure = (texte) => new Date(`2026-12-20T${texte}:00.000Z`);
const nommer = (texte) => nommerVersion(heure(texte));
const converser = (debut, texte, reste) => ({ id: randomUUID(), personne: "alice", resolution: null, commentaires: [{ id: randomUUID(), personne: "alice", date: heure(debut).toISOString(), texte }], ...reste });

// --- Règle ---

function preparerDossier(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  return dossier;
}
const ecrire = (dossier, note, moment, texte, reste) => ecrireVersion(dossier, note, nommer(moment), { debut: heure(moment), fin: heure(moment), personnes: ["alice"], texte, ...reste });
const lirePage = (dossier, moment, conversations) => lireTextes(retenirConversations(conversations, lireExclusionsVersion(dossier, "note", nommer(moment))));

test("deux restaurations de suite : chaque version conserve ses commentaires, et ceux d'une version plus récente reviennent avec elle", (t) => {
  const dossier = preparerDossier(t);
  const restaurer = (moment, source) => ecrire(dossier, "note", moment, source, { exclusions: fermerExclusions(lireExclusionsVersion(dossier, "note", nommer(source)), heure(moment).toISOString()) });
  const conversations = [["09:00", "avant"], ["10:30", "un"], ["11:30", "deux"], ["12:30", "trois"], ["13:30", "quatre"]].map(([debut, texte]) => converser(debut, texte));
  const lireNote = () => lireTextes(retenirConversations(conversations, lireExclusions(dossier, "note")));
  for (const moment of ["10:00", "11:00", "12:00"]) ecrire(dossier, "note", moment, moment);
  assert.deepEqual(lirePage(dossier, "10:00", conversations), ["avant", "un"]);
  restaurer("13:00", "10:00");
  assert.deepEqual(lireNote(), ["avant", "un", "quatre"]);
  assert.deepEqual(lirePage(dossier, "12:00", conversations), ["avant", "un", "deux", "trois"]);
  restaurer("14:00", "12:00");
  assert.deepEqual(lireNote(), ["avant", "un", "deux", "trois"], "« quatre » demeure avec sa version");
  assert.deepEqual(lirePage(dossier, "13:00", conversations), ["avant", "un", "quatre"]);
  ecrire(dossier, "note", "15:00", "Suite");
  assert.deepEqual(lireNote(), ["avant", "un", "deux", "trois"], "une modification ordinaire n'y change rien");
  restaurer("16:00", "11:00");
  assert.deepEqual(lireNote(), ["avant", "un", "deux"]);
});

test("après douze mois, un commentaire retiré de la note est effacé avec sa version, et ceux de la note demeurent", (t) => {
  const dossier = preparerDossier(t);
  const conversations = [["10:30", "un"], ["11:30", "deux"], ["13:30", "quatre"]].map(([debut, texte]) => converser(debut, texte));
  for (const moment of ["10:00", "11:00"]) ecrire(dossier, "note", moment, moment);
  ecrire(dossier, "note", "13:00", "10:00", { exclusions: [{ debut: heure("11:00").toISOString(), fin: heure("13:00").toISOString() }] });
  ecrire(dossier, "note", "14:00", "Suite");
  assert.equal(retenirConservees(dossier, "note", conversations).length, 3);
  nettoyer(dossier, undefined, new Date("2027-12-20T10:30:00.000Z"));
  assert.deepEqual(lireTextes(retenirConservees(dossier, "note", conversations)), ["un", "deux", "quatre"], "la version de « deux » demeure");
  nettoyer(dossier, undefined, new Date("2027-12-21T10:00:00.000Z"));
  assert.equal(listerVersions(dossier, "note").length, 1);
  assert.deepEqual(lireTextes(retenirConservees(dossier, "note", conversations)), ["un", "quatre"]);
  assert.deepEqual(lireTextes(retenirConversations(conversations, lireExclusions(dossier, "note"))), ["un", "quatre"], "la version restante a reçu les exclusions");
});

// --- Note partagée ---

const PORT = 4402;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
async function preparerServeur(t) {
  const donnees = preparerDossier(t);
  const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Gagnon") }, projets: { atelier: { nom: "Atelier", responsable: "alice", membres: { alice: "modification" } } } }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: [], retires: [] }));
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  t.after(async () => {
    serveur.kill();
    await once(serveur, "exit");
  });
  return donnees;
}
const lire = async (qui, note) => lireTextes((await demanderCommentaires(ADRESSE, `jeton-${qui}`, note)).conversations);
const commenter = (qui, note, demande) => commenterNote(ADRESSE, `jeton-${qui}`, note, { action: "ajouter", id: randomUUID(), ...demande });
const restaurer = (note, moment) => retablirVersion(ADRESSE, "jeton-alice", { ...note, version: nommer(moment) });
// Note partagée avec Benoît, dont l'historique a trois versions. Retourne { projet, id }.
async function partager(donnees, conversations) {
  const id = randomUUID();
  const { projet } = await partagerNote(ADRESSE, "jeton-alice", { id, type: "idees", nom: "Balade", texte: "Douze", niveau: "note", participants: { benoit: "modification" } });
  effacerVersions(situerHistorique(donnees), id);
  for (const [moment, texte] of [["10:00", "Dix"], ["11:00", "Onze"], ["12:00", "Douze"]]) ecrire(situerHistorique(donnees), id, moment, texte);
  conserverCommentaires(situerCommentaires(donnees), id, conversations);
  return { projet, id };
}

test("une restauration retire les commentaires plus récents pour tous les membres, sauf les réponses d'une conversation déjà commencée", { timeout: 20_000 }, async (t) => {
  const donnees = await preparerServeur(t);
  const passage = { debut: "a", fin: "b", citation: "Dix" };
  const [ancien, recent] = [converser("10:30", "Ancien"), converser("11:30", "Passage", { passage, personne: "benoit" })];
  const note = await partager(donnees, [ancien, recent, converser("12:30", "Note entière")]);
  assert.equal((await commenter("benoit", note, { conversation: ancien.id, texte: "Réponse" })).erreur, undefined);
  assert.equal((await commenter("alice", note, { action: "resoudre", id: ancien.id })).erreur, undefined);
  const page = await demanderVersion(ADRESSE, "jeton-benoit", { ...note, version: nommer("11:00") });
  assert.deepEqual(lireTextes(page.conversations), ["Ancien / Réponse", "Passage"]);

  assert.equal(await restaurer(note, "10:00"), undefined);
  for (const qui of ["alice", "benoit"]) assert.deepEqual(await lire(qui, note), ["Ancien / Réponse"]);
  const reponse = await commenter("benoit", note, { texte: "Après la restauration" });
  assert.ok(reponse.conversations[0].resolution, "elle conserve sa résolution");
  assert.deepEqual(lireTextes(reponse.conversations), ["Ancien / Réponse", "Après la restauration"]);
  assert.equal(lireCommentaires(situerCommentaires(donnees), note.id).length, 4, "aucun commentaire n'est effacé");

  assert.equal(await restaurer(note, "12:00"), undefined);
  assert.deepEqual(await lire("benoit", note), ["Ancien / Réponse", "Passage", "Note entière"]);
});

test("la notification d'un commentaire retiré de la note mène à sa version", { timeout: 20_000 }, async (t) => {
  const donnees = await preparerServeur(t);
  const note = await partager(donnees, []);
  const id = randomUUID();
  await commenter("benoit", note, { id, texte: "Une question" });
  const lireAvis = async () => (await demanderNotifications(ADRESSE, "jeton-alice")).notifications;
  assert.equal((await lireAvis())[0].version, undefined);
  await restaurer(note, "10:00");
  const [avis] = await lireAvis();
  const { versions } = await demanderVersions(ADRESSE, "jeton-alice", note);
  const version = versions.find((autre) => autre.version <= avis.version);
  assert.equal(version.version, nommer("12:00"));
  assert.deepEqual(lireTextes((await demanderVersion(ADRESSE, "jeton-alice", { ...note, version: version.version })).conversations), ["Une question"]);
  const liste = await demanderProjets(ADRESSE, "jeton-alice");
  assert.match(decrireNotifications(liste)[0].adresse, new RegExp(`&reglages=oui&version=${avis.version}&commentaire=${id}$`));
});

test("l'auteur restaure une version antérieure au partage : les commentaires des participants quittent la note", { timeout: 20_000 }, async (t) => {
  const donnees = await preparerServeur(t);
  const note = await partager(donnees, [converser("10:30", "Du participant", { personne: "benoit" })]);
  const demande = { ...note, texte: "Avant le partage", exclusions: [{ debut: heure("08:00").toISOString() }] };
  assert.ok(await retablirVersion(ADRESSE, "jeton-chloe", demande), "elle n'a pas accès à la note");
  for (const exclusions of [undefined, "tout", [{ debut: "hier" }], [{}]]) assert.ok(await retablirVersion(ADRESSE, "jeton-alice", { ...demande, exclusions }));
  assert.equal(await retablirVersion(ADRESSE, "jeton-alice", { ...demande, exclusions: [{ debut: heure("08:00").toISOString(), fin: "2099-01-01T00:00:00.000Z" }] }), undefined);
  assert.deepEqual(await lire("benoit", note), []);
  await commenter("benoit", note, { texte: "Ensuite" });
  assert.deepEqual(await lire("alice", note), ["Ensuite"], "une exclusion se termine avec la restauration");
  assert.deepEqual(lireTextes((await demanderCommentaires(ADRESSE, "jeton-alice", { ...note, toutes: true })).conversations), ["Du participant", "Ensuite"]);
  assert.deepEqual(lireTextes((await demanderVersion(ADRESSE, "jeton-benoit", { ...note, version: nommer("12:00") })).conversations), ["Du participant"]);
});

test("les membres qui lisent une note voient les commentaires de la version que son auteur a restaurée", { timeout: 20_000 }, async (t) => {
  await preparerServeur(t);
  await modifierVisibilite(ADRESSE, "jeton-alice", { type: "idees", niveau: "note" });
  const source = randomUUID();
  const envoyer = (texte, exclusions) => envoyerVisible(ADRESSE, "jeton-benoit", { source, type: "idees", nom: "Balade", texte, niveau: "note", ...(exclusions && { exclusions }) });
  await envoyer("Un");
  const { id: projet, notes: [{ id }] } = (await demanderProjets(ADRESSE, "jeton-chloe")).espacesVisibles.find(({ responsable }) => responsable === "Benoît Roy");
  const copie = { projet, id };
  await commenter("chloe", copie, { texte: "Premier" });
  await attendre(5);
  const debut = new Date().toISOString();
  await envoyer("Un deux");
  await commenter("chloe", copie, { texte: "Deuxième" });
  await attendre(5);
  assert.equal(await envoyer("Un", [{ debut, fin: new Date().toISOString() }]), undefined);
  assert.deepEqual(await lire("chloe", copie), ["Premier"]);
  assert.deepEqual(await lire("benoit", { projet: ESPACE, id: source }), ["Premier", "Deuxième"], "son appareil a l'historique complet, et choisit");
  const { versions } = await demanderVersions(ADRESSE, "jeton-chloe", copie);
  assert.equal(versions.length, 3);
  assert.deepEqual(lireTextes((await demanderVersion(ADRESSE, "jeton-chloe", { ...copie, version: versions[1].version })).conversations), ["Premier", "Deuxième"]);
});

test("une fusion transmet les commentaires que la note affichait, et ils quittent l'autre note avec le texte reçu", { timeout: 20_000 }, async (t) => {
  const donnees = await preparerServeur(t);
  const [id, cible] = await Promise.all(["Retirée", "Choisie"].map(async (nom) => (await (await fetch(`http://127.0.0.1:${PORT}/notes`, { method: "POST", headers: { Authorization: "Bearer jeton-alice" }, body: JSON.stringify({ projet: "atelier", nom }) })).json()).id));
  const [historique, commentaires] = [situerHistorique(donnees), situerCommentaires(donnees)];
  for (const note of [id, cible]) {
    assert.equal(await retablirVersion(ADRESSE, "jeton-alice", { projet: "atelier", id: note, texte: "Texte", exclusions: [] }), undefined);
    effacerVersions(historique, note);
  }
  ecrire(historique, cible, "09:00", "Texte");
  ecrire(historique, id, "10:00", "Texte", { exclusions: [{ debut: heure("08:00").toISOString(), fin: heure("10:00").toISOString() }] });
  conserverCommentaires(commentaires, cible, [converser("09:30", "Choisi")]);
  conserverCommentaires(commentaires, id, [converser("08:30", "Retiré"), converser("10:30", "Transmis")]);
  assert.equal(await fusionnerNotes(ADRESSE, "jeton-alice", { projet: "atelier", id, cible }), undefined);
  const note = { projet: "atelier", id: cible };
  assert.deepEqual(await lire("alice", note), ["Choisi", "Transmis"]);
  assert.equal(await retablirVersion(ADRESSE, "jeton-alice", { ...note, texte: "Comme avant", exclusions: [{ debut: heure("11:00").toISOString() }] }), undefined);
  assert.deepEqual(await lire("alice", note), ["Choisi"], "« Transmis » est arrivé avec la fusion");
});

// --- Note de l'appareil ---

test("une note de l'appareil suit la même règle, aussi après une fusion", async (t) => {
  const racine = preparerDossier(t);
  const locales = ouvrirLocales({ dossiers: ouvrirDossiersDirects(join(racine, "textes")), bases: join(racine, "bases"), jeter: async (chemin) => renameSync(chemin, join(racine, "jetee.md")) });
  const creer = (titre) => locales.creerIdee({ titre, etat: "À explorer", description: "Un", date: "2026-12-25" }).id;
  const ajouter = async (note, texte) => {
    await attendre(3);
    locales.commentaires.commenter(note, { action: "ajouter", id: randomUUID(), texte }, "Alice");
    await attendre(3);
  };
  const lireNote = (note) => lireTextes(retenirConversations(locales.commentaires.lire(note).conversations, locales.versions.lireExclusions(note)));
  const restaurerVersion = (note, version) => locales.ecrireTexte(note, locales.versions.lire(note, version).texte, { exclusions: locales.versions.lireExclusionsVersion(note, version) });
  const [note, autre] = [creer("Balade"), creer("Autre")];
  await ajouter(note, "Premier");
  const [premiere] = locales.versions.lister(note);
  locales.ecrireTexte(note, `${locales.lireTexte(note)}\nDeux`);
  await ajouter(note, "Deuxième");
  restaurerVersion(note, premiere);
  assert.deepEqual(lireNote(note), ["Premier"]);
  await ajouter(note, "Troisième");

  await ajouter(autre, "De l'autre");
  await locales.fusionner(note, autre);
  assert.deepEqual(lireNote(autre).toSorted(), ["De l'autre", "Premier", "Troisième"], "« Deuxième » n'était plus dans la note");
  restaurerVersion(autre, locales.versions.lister(autre)[0]);
  assert.deepEqual(lireNote(autre), ["De l'autre"], "les commentaires reçus par la fusion ne sont pas dans la version d'avant");
});
