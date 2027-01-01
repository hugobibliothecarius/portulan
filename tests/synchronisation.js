// Vérifie la synchronisation des notes personnelles entre deux ordinateurs d'une même personne, sans réseau : les règles du serveur sont appelées directement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { ouvrirActivites } from "../src/main/activites.js";
import { ouvrirLocales } from "../src/main/locales.js";
import { HORS_LIGNE } from "../src/shared/projets.js";
import { reunirVersions } from "../src/main/reunion.js";
import { ouvrirSynchronisation } from "../src/main/synchronisation.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";
import { retenirConversations } from "../src/server/historique.js";
import { conserverRecuperation, creerCle, lirePubliques } from "../src/server/recuperation.js";
import { extraireDonnees, ouvrirSauvegardeServeur } from "../src/server/sauvegarde-serveur.js";
import { ecrireAnnexe, ecrirePersonnelle, lireAnnexe, lirePersonnelle, lirePersonnelles, listerAnnexes, reglerPersonnelles, resumerPersonnelles, supprimerPersonnelles } from "../src/server/personnelles.js";

const TOUTES = { journal: true, contacts: true, idees: true, ressources: true };
function preparer(t, { choix = TOUTES } = {}) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const donnees = join(racine, "serveur");
  const etat = { horsLigne: false, demandes: 0, ouvertes: new Set() };
  if (choix) reglerPersonnelles(donnees, "alice", { choix });
  const repondre = (action) => async (demande) => {
    if (etat.horsLigne) return { erreur: HORS_LIGNE };
    if (etat.enPanne || (etat.refusee && demande?.nom === etat.refusee)) return { erreur: "Réponse indisponible" };
    etat.demandes += 1;
    const { code, contenu } = JSON.parse(JSON.stringify(action(demande)));
    return code === 200 ? contenu : { ...contenu, ...(code === 409 && { change: true }) };
  };
  const demandes = {
    lister: repondre(() => ({ code: 200, contenu: { ...lirePersonnelles(donnees, "alice"), annexes: !etat.estAncien } })),
    lire: repondre((id) => lirePersonnelle(donnees, "alice", { id })),
    ecrire: repondre((note) => ecrirePersonnelle(donnees, "alice", note)),
    listerAnnexes: repondre((id) => listerAnnexes(donnees, "alice", { id })),
    lireAnnexe: repondre((annexe) => lireAnnexe(donnees, "alice", annexe)),
    ecrireAnnexe: repondre((annexe) => ecrireAnnexe(donnees, "alice", annexe)),
  };
  function ouvrirOrdinateur(nom) {
    const [textes, bases] = [join(racine, nom, "textes"), join(racine, nom, "bases")];
    let rang = 0;
    const locales = ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases, jeter: async (chemin) => renameSync(chemin, join(racine, `${nom}-${rang += 1}.md`)) });
    const activites = ouvrirActivites({ bases });
    const synchronisation = ouvrirSynchronisation({
      activites, bases, serveur: "ws://exemple", locales, demandes, estOuverte: (id) => etat.ouvertes.has(id), surChangement: () => {},
      renommer: (id, titre) => locales.renommer(id, titre, (_, renommer) => renommer()), supprimer: (id) => locales.supprimer(id),
    });
    const fichier = (note) => join(textes, "Hors projets", `${note}.md`);
    return {
      locales, synchronisation, fichier, suivre: synchronisation.suivre,
      activites: () => activites.lire().map(({ action, elements }) => [action, ...elements]), raisons: () => activites.lire()[0]?.raisons,
      lire: (note) => readFileSync(fichier(note), "utf8"), ecrire: (note, texte) => writeFileSync(fichier(note), texte),
      noms: () => locales.lister().map((note) => note.nom).sort(),
      jetees: () => readdirSync(racine).filter((element) => element.startsWith(`${nom}-`)).length,
    };
  }
  return { donnees, etat, un: ouvrirOrdinateur("un"), deux: ouvrirOrdinateur("deux") };
}
const creerIdee = ({ locales }, titre, description = "Premier\n\nSecond") => locales.creerIdee({ titre, etat: "À explorer", categorie: "Atelier", description, date: "2026-12-25" }).id;
async function echanger(...ordinateurs) {
  for (const ordinateur of [...ordinateurs, ...ordinateurs]) await ordinateur.suivre();
}

test("une note passe d'un ordinateur à l'autre, avec son identifiant, son texte et sa date", async (t) => {
  const { un, deux } = preparer(t);
  const id = creerIdee(un, "Balade");
  utimesSync(un.fichier("Idées/Balade"), new Date(), new Date("2026-11-02T10:00:00Z"));
  await echanger(un, deux);
  assert.deepEqual(deux.locales.lister().map((note) => [note.id, note.nom, note.modification.date]), [[id, "Idées/Balade", "2026-11-02T10:00:00.000Z"]]);
  assert.equal(deux.lire("Idées/Balade"), un.lire("Idées/Balade"));
});

test("rien n'est demandé au serveur quand rien n'a changé", async (t) => {
  const { un, etat, donnees } = preparer(t);
  creerIdee(un, "Balade");
  await un.suivre();
  await un.suivre(resumerPersonnelles(donnees, "alice").revision);
  const avant = etat.demandes;
  await un.suivre(resumerPersonnelles(donnees, "alice").revision);
  assert.equal(etat.demandes, avant);
  assert.ok(un.synchronisation.lireDate());
});

test("rien n'est envoyé avant un choix, et un domaine retiré du choix quitte le serveur, non les ordinateurs", async (t) => {
  const { un, deux, donnees } = preparer(t, { choix: null });
  const id = creerIdee(un, "Balade");
  await un.suivre();
  assert.equal(resumerPersonnelles(donnees, "alice").choix, null);
  assert.deepEqual(lirePersonnelles(donnees, "alice").notes, {});
  reglerPersonnelles(donnees, "alice", { choix: { idees: true } });
  await echanger(un, deux);
  reglerPersonnelles(donnees, "alice", { choix: { journal: true, contacts: [] } });
  assert.deepEqual(resumerPersonnelles(donnees, "alice").choix, { journal: true });
  assert.deepEqual(lirePersonnelles(donnees, "alice").notes, {});
  assert.equal(existsSync(join(donnees, "notes", "personnelles", "alice", `${id}.md`)), false);
  await echanger(un, deux);
  assert.deepEqual([un.noms(), deux.noms(), lirePersonnelles(donnees, "alice").notes], [["Idées/Balade"], ["Idées/Balade"], {}]);
  un.ecrire("Idées/Balade", un.lire("Idées/Balade").replace("Premier", "Premier, ici"));
  deux.ecrire("Idées/Balade", deux.lire("Idées/Balade").replace("Second", "Second, là"));
  reglerPersonnelles(donnees, "alice", { choix: { idees: true } });
  await echanger(un, deux, un);
  assert.match(un.lire("Idées/Balade"), /Premier, ici\n\nSecond, là/, "les deux textes sont réunis quand le domaine est choisi de nouveau");
  assert.equal(un.lire("Idées/Balade"), deux.lire("Idées/Balade"));
});

test("deux textes écrits hors ligne sont réunis, sur les deux ordinateurs", async (t) => {
  const { un, deux, etat } = preparer(t);
  creerIdee(un, "Balade");
  await echanger(un, deux);
  etat.horsLigne = true;
  un.ecrire("Idées/Balade", un.lire("Idées/Balade").replace("Premier", "Premier, ici").replace("À explorer", "En réflexion"));
  deux.ecrire("Idées/Balade", deux.lire("Idées/Balade").replace("Second", "Second, là").replace("Atelier", "Service"));
  await echanger(un, deux);
  etat.horsLigne = false;
  await echanger(un, deux, un);
  assert.equal(un.lire("Idées/Balade"), deux.lire("Idées/Balade"));
  for (const passage of [/Premier, ici\n\nSecond, là/, /etat: En réflexion/, /categorie: Service/]) assert.match(un.lire("Idées/Balade"), passage);
});

test("un nouveau titre suit sur l'autre ordinateur, avec les liens vers la note", async (t) => {
  const { un, deux } = preparer(t);
  const id = creerIdee(un, "Balade");
  creerIdee(un, "Renvoi", "Voir [Balade](Balade.md).");
  await echanger(un, deux);
  un.locales.renommer(id, "Promenade", (_, renommer) => renommer());
  await echanger(un, deux);
  assert.deepEqual(deux.noms(), ["Idées/Promenade", "Idées/Renvoi"]);
  assert.equal(deux.lire("Idées/Renvoi"), un.lire("Idées/Renvoi"));
  assert.match(deux.lire("Idées/Renvoi"), /Promenade\.md/);
});

test("une note supprimée l'est aussi sur l'autre ordinateur, sauf si elle y a changé", async (t) => {
  const { un, deux } = preparer(t);
  const [intacte, changee] = [creerIdee(un, "Intacte"), creerIdee(un, "Changée")];
  await echanger(un, deux);
  await un.locales.supprimer(intacte);
  await un.locales.supprimer(changee);
  await un.suivre();
  deux.ecrire("Idées/Changée", deux.lire("Idées/Changée").replace("Premier", "Écrit ensuite"));
  await echanger(deux, un);
  assert.deepEqual([deux.noms(), un.noms()], [["Idées/Changée"], ["Idées/Changée"]]);
  assert.match(un.lire("Idées/Changée"), /Écrit ensuite/);
  const supprimees = ({ locales }) => locales.listerSupprimees().map(({ id }) => id);
  assert.deepEqual([supprimees(deux), supprimees(un), deux.jetees()], [[intacte], [intacte], 0], "les deux ordinateurs peuvent la restaurer");
});

test("une note restaurée sur un ordinateur revient sur l'autre, et le serveur n'a aucun texte entre-temps", async (t) => {
  const { un, deux, donnees } = preparer(t);
  const id = creerIdee(un, "Balade");
  await echanger(un, deux);
  const texte = un.lire("Idées/Balade");
  un.locales.supprimer(id);
  await echanger(un, deux);
  assert.deepEqual([un.noms(), deux.noms(), readdirSync(join(donnees, "notes", "personnelles", "alice"), { recursive: true }).sort()], [[], [], ["annexes", "notes.json"]]);
  deux.locales.restaurer(id); // l'ordinateur qui n'a pas supprimé la note
  await echanger(deux, un);
  assert.deepEqual([un.locales.lister()[0].id, un.lire("Idées/Balade"), deux.lire("Idées/Balade")], [id, texte, texte]);
  assert.deepEqual([un.locales.listerSupprimees(), un.locales.estSupprimee(id)], [[], false]);
  un.locales.supprimer(id); // elle peut être supprimée de nouveau
  await echanger(un, deux);
  assert.deepEqual([deux.noms(), deux.locales.listerSupprimees().length], [[], 1]);
});

test("un fichier disparu du dossier revient : il n'est pas supprimé sur l'autre ordinateur", async (t) => {
  const { un, deux } = preparer(t);
  creerIdee(un, "Balade");
  await echanger(un, deux);
  rmSync(un.fichier("Idées/Balade"));
  await echanger(un, deux);
  assert.deepEqual([un.noms(), deux.noms()], [["Idées/Balade"], ["Idées/Balade"]]);
});

test("une note du jour écrite sur deux ordinateurs devient une seule note, et deux notes de même titre restent distinctes", async (t) => {
  const { un, deux, etat } = preparer(t);
  const jours = [un, deux].map(({ locales }) => locales.ouvrirJour("2026-12-25"));
  un.ecrire("Journal/2026-12-25", `${un.lire("Journal/2026-12-25")}\nMatin\n`);
  deux.ecrire("Journal/2026-12-25", `${deux.lire("Journal/2026-12-25")}\nSoir\n`);
  creerIdee(un, "Balade", "Au parc");
  creerIdee(deux, "Balade", "Au port");
  await un.suivre();
  etat.ouvertes.add(jours[1]);
  await deux.suivre();
  assert.doesNotMatch(deux.lire("Journal/2026-12-25"), /Matin/, "la note affichée attend la fermeture de sa fenêtre");
  etat.ouvertes.clear();
  await echanger(deux, un, deux);
  assert.deepEqual(deux.noms(), ["Idées/Balade", "Idées/Balade 2", "Journal/2026-12-25"]);
  assert.deepEqual(un.noms(), deux.noms());
  for (const nom of un.noms()) assert.equal(un.lire(nom), deux.lire(nom), nom);
  assert.match(un.lire("Journal/2026-12-25"), /Matin/);
  assert.match(un.lire("Journal/2026-12-25"), /Soir/);
  assert.equal(deux.locales.suivreFusions(jours[1]), jours[0]);
});

test("seules les notes choisies d'un domaine sont envoyées, et une nouvelle note attend d'être choisie", async (t) => {
  const { un, deux, donnees } = preparer(t, { choix: null });
  const [choisie, autre] = [creerIdee(un, "Balade"), creerIdee(un, "Atelier")];
  reglerPersonnelles(donnees, "alice", { choix: { idees: [choisie] } });
  await echanger(un, deux);
  assert.deepEqual([deux.noms(), un.noms()], [["Idées/Balade"], ["Idées/Atelier", "Idées/Balade"]]);
  creerIdee(un, "Carte");
  await echanger(un, deux);
  assert.deepEqual(deux.noms(), ["Idées/Balade"]);
  reglerPersonnelles(donnees, "alice", { choix: { idees: [autre] } });
  await echanger(un, deux);
  assert.deepEqual(Object.keys(lirePersonnelles(donnees, "alice").notes), [autre]);
  assert.deepEqual(deux.noms(), ["Idées/Atelier", "Idées/Balade"], "chaque ordinateur conserve ses notes");
});

test("une note qui n'est pas choisie ne provoque aucune demande au serveur", async (t) => {
  const { un, etat, donnees } = preparer(t, { choix: { journal: true } });
  creerIdee(un, "Balade");
  await un.suivre(resumerPersonnelles(donnees, "alice").revision);
  const avant = etat.demandes;
  un.ecrire("Idées/Balade", `${un.lire("Idées/Balade")}Suite\n`);
  await un.suivre(resumerPersonnelles(donnees, "alice").revision);
  assert.equal(etat.demandes, avant);
});

test("une note supprimée ici, puis retirée du choix, demeure sur l'autre ordinateur", async (t) => {
  const { un, deux, donnees } = preparer(t);
  const id = creerIdee(un, "Balade");
  await echanger(un, deux);
  reglerPersonnelles(donnees, "alice", { choix: { journal: true } });
  await un.locales.supprimer(id);
  await echanger(un, deux);
  assert.deepEqual([un.noms(), deux.noms(), lirePersonnelles(donnees, "alice").notes], [[], ["Idées/Balade"], {}]);
});

test("le serveur refuse une note qui n'est pas choisie, et une note choisie le demeure si elle change de domaine", async (t) => {
  const { donnees } = preparer(t, { choix: { idees: true } });
  const note = { id: "0f8fad5b-d9cb-469f-a165-70867728950e", nom: "Journal/Balade", texte: "a", date: "2026-12-25T10:00:00Z", revision: 0 };
  assert.equal(ecrirePersonnelle(donnees, "alice", note).code, 409);
  const { revision } = ecrirePersonnelle(donnees, "alice", { ...note, nom: "Idées/Balade" }).contenu;
  assert.equal(ecrirePersonnelle(donnees, "alice", { ...note, revision }).code, 200);
  assert.deepEqual(resumerPersonnelles(donnees, "alice").choix, { idees: true, journal: [note.id] });
  assert.equal(reglerPersonnelles(donnees, "alice", { choix: {}, precedent: { idees: true } }).code, 409, "un autre ordinateur a changé le choix");
  assert.equal(reglerPersonnelles(donnees, "alice", { choix: { idees: true }, precedent: { idees: true, journal: [note.id] } }).code, 200);
  for (const choix of [undefined, null, [], { projets: true }, { idees: false }, { idees: ["../acces"] }]) assert.equal(reglerPersonnelles(donnees, "alice", { choix }).code, 400);
});

test("un registre d'une version précédente attend un premier choix, puis perd les notes qui n'y sont pas", async (t) => {
  const { un, donnees } = preparer(t);
  const [une, autre] = [creerIdee(un, "Balade"), creerIdee(un, "Atelier")];
  await un.suivre();
  const chemin = join(donnees, "notes", "personnelles", "alice", "notes.json");
  const { choix, ...ancien } = JSON.parse(readFileSync(chemin, "utf8"));
  ancien.notes[autre] = { revision: 9, etat: "exclue" };
  writeFileSync(chemin, JSON.stringify({ ...ancien, active: true }));
  assert.equal(resumerPersonnelles(donnees, "alice").choix, null);
  reglerPersonnelles(donnees, "alice", { choix: { idees: true } });
  assert.deepEqual(Object.keys(lirePersonnelles(donnees, "alice").notes), [une]);
  await un.suivre();
  assert.deepEqual(Object.keys(lirePersonnelles(donnees, "alice").notes).sort(), [une, autre].sort());
});

test("le serveur refuse un nom de fichier dangereux, une ancienne révision et un autre membre", async (t) => {
  const { donnees } = preparer(t);
  const id = "0f8fad5b-d9cb-469f-a165-70867728950e";
  const note = { id, nom: "Idées/Balade", texte: "a", date: "2026-12-25T10:00:00Z", revision: 0 };
  for (const nom of ["../acces", "Idées/../../acces", "Autre/Balade", "Idées/a/b", "Idées"]) assert.equal(ecrirePersonnelle(donnees, "alice", { ...note, nom }).code, 400, nom);
  assert.equal(ecrirePersonnelle(donnees, "alice", { ...note, id: "../acces" }).code, 400);
  assert.equal(ecrirePersonnelle(donnees, "alice", note).code, 200);
  assert.equal(ecrirePersonnelle(donnees, "alice", { ...note, texte: "b" }).code, 409);
  assert.equal(lirePersonnelle(donnees, "benoit", { id }).code, 404);
  supprimerPersonnelles(donnees, "alice");
  assert.equal(lirePersonnelle(donnees, "alice", { id }).code, 404);
});

test("un nom dangereux reçu du serveur n'est pas écrit sur l'ordinateur", async (t) => {
  const { donnees, un, deux } = preparer(t);
  const id = creerIdee(un, "Balade");
  await un.suivre();
  const chemin = join(donnees, "notes", "personnelles", "alice", "notes.json");
  writeFileSync(chemin, readFileSync(chemin, "utf8").replace("Idées/Balade", "Idées/../../../Balade"));
  await deux.suivre();
  assert.equal(deux.locales.lireNom(id), undefined);
});

test("deux versions sont réunies par propriété et par passage", () => {
  const base = "---\netat: A\ntags:\n  - un\n  - deux\n---\nPremier\n\nSecond\n";
  const local = "---\netat: B\ntags:\n  - un\n  - deux\n  - ici\n---\nPremier corrigé\n\nSecond\n";
  const distant = "---\netat: C\ntags:\n  - deux\n  - là\n---\nPremier corrigé\n\nSecond\n\nTroisième\n";
  assert.equal(reunirVersions(base, local, distant), "---\netat: B\ntags:\n  - deux\n  - ici\n  - là\n---\nPremier corrigé\n\nSecond\n\nTroisième\n");
  assert.equal(reunirVersions(undefined, "Un\nDeux\n", "Un\nTrois\n").includes("Deux"), true);
  assert.equal(reunirVersions(undefined, "Un\nDeux\n", "Un\nTrois\n").includes("Trois"), true);
});

test("une note en échec est nommée, n'arrête pas les autres et n'est plus signalée une fois synchronisée", async (t) => {
  const { un, deux, etat } = preparer(t);
  creerIdee(un, "Balade");
  creerIdee(un, "Atelier");
  etat.refusee = "Idées/Balade";
  await un.suivre();
  assert.deepEqual(un.synchronisation.lireEchecs(), { estArretee: false, titres: ["Balade"] });
  assert.equal(un.synchronisation.lireDate(), undefined, "la date est celle de la dernière synchronisation réussie");
  await deux.suivre();
  assert.deepEqual(deux.noms(), ["Idées/Atelier"]);
  etat.refusee = undefined;
  await un.suivre();
  assert.deepEqual(un.synchronisation.lireEchecs(), { estArretee: false, titres: [] });
});

test("un refus de toute la synchronisation est signalé, mais pas l'absence du serveur", async (t) => {
  const { un, etat } = preparer(t);
  etat.horsLigne = true;
  await un.suivre();
  assert.equal(un.synchronisation.lireEchecs().estArretee, false);
  etat.horsLigne = false;
  etat.enPanne = true;
  await un.suivre();
  assert.equal(un.synchronisation.lireEchecs().estArretee, true);
  etat.enPanne = false;
  await un.suivre();
  assert.equal(un.synchronisation.lireEchecs().estArretee, false);
});

test("une note supprimée définitivement est effacée des autres ordinateurs, sauf si elle y a changé ou y est restaurée", async (t) => {
  const { un, deux, donnees } = preparer(t);
  const [effacee, restauree] = [creerIdee(un, "Effacée"), creerIdee(un, "Restaurée")];
  await echanger(un, deux);
  for (const id of [effacee, restauree]) un.locales.supprimer(id);
  await echanger(un, deux);
  assert.equal(deux.locales.listerSupprimees().length, 2);
  deux.locales.restaurer(restauree);
  for (const id of [effacee, restauree]) assert.equal(un.locales.effacer(id), "");
  await echanger(un, deux);
  assert.deepEqual([un.locales.listerSupprimees(), deux.locales.listerSupprimees(), deux.locales.estEffacee(effacee)], [[], [], true]);
  assert.deepEqual([deux.noms(), un.noms()], [["Idées/Restaurée"], ["Idées/Restaurée"]]);
  assert.equal(lirePersonnelles(donnees, "alice").notes[effacee].definitive, true);
  const { revision } = lirePersonnelles(donnees, "alice");
  await echanger(un, deux);
  assert.equal(lirePersonnelles(donnees, "alice").revision, revision, "la demande n'est pas répétée");
});

test("une note supprimée et effacée avant la synchronisation ne revient pas", async (t) => {
  const { un, deux } = preparer(t);
  const id = creerIdee(un, "Balade");
  await echanger(un, deux);
  un.locales.supprimer(id);
  un.locales.effacer(id);
  await echanger(un, deux);
  assert.deepEqual([un.noms(), deux.noms(), deux.locales.listerSupprimees()], [[], [], []]);
});

test("chaque ordinateur conserve ses activités : envoi, réception, puis suppression", async (t) => {
  const { un, deux } = preparer(t);
  const id = creerIdee(un, "Balade");
  await echanger(un, deux);
  assert.deepEqual([un.activites(), deux.activites()], [[["envoyees", "Balade"]], [["recues", "Balade"]]]);
  await un.locales.supprimer(id);
  await echanger(un, deux);
  assert.deepEqual([un.activites()[0], deux.activites()[0]], [["retirees-serveur", "Balade"], ["retirees-appareil", "Balade"]]);
});

test("une erreur donne sa raison dans les activités, et un essai réussi la résout", async (t) => {
  const { un, etat } = preparer(t);
  creerIdee(un, "Balade");
  creerIdee(un, "Carte");
  etat.refusee = "Idées/Balade";
  await un.suivre();
  assert.deepEqual(un.activites(), [["envoyees", "Carte"], ["echec", "Balade"]]);
  etat.refusee = undefined;
  await un.synchronisation.reessayer();
  assert.deepEqual(un.activites(), [["envoyees", "Balade", "Carte"], ["resolue", "Balade"]]);
});

test("hors ligne n'est pas une erreur, mais un serveur en panne en est une", async (t) => {
  const { un, etat } = preparer(t);
  creerIdee(un, "Balade");
  etat.horsLigne = true;
  await un.synchronisation.reessayer();
  assert.deepEqual(un.activites(), []);
  Object.assign(etat, { horsLigne: false, enPanne: true });
  await un.synchronisation.reessayer();
  assert.deepEqual([un.activites(), un.raisons()], [[["echec"]], [{ raison: "Réponse indisponible", elements: [] }]]);
});

test("une note du jour vide n'est pas envoyée, et demeure conservée après son envoi", async (t) => {
  const { un, deux } = preparer(t);
  const id = un.locales.ouvrirJour("2026-12-25");
  const vide = un.lire("Journal/2026-12-25");
  await echanger(un, deux);
  assert.deepEqual([un.noms(), deux.noms()], [["Journal/2026-12-25"], []]);
  un.ecrire("Journal/2026-12-25", `${vide}\nMatin\n`);
  await echanger(un, deux);
  assert.deepEqual(deux.noms(), ["Journal/2026-12-25"]);
  un.ecrire("Journal/2026-12-25", vide);
  assert.equal(un.locales.estVierge(id), false);
});

test("après le rétablissement du serveur à partir d'une sauvegarde, les appareils renvoient leurs notes", async (t) => {
  const { donnees, un, deux } = preparer(t);
  const [balade, retiree] = [creerIdee(un, "Balade"), creerIdee(un, "Retirée")];
  await echanger(un, deux);
  un.locales.supprimer(retiree);
  await un.suivre(); // le deuxième appareil ne l'a pas encore appris
  for (const nom of ["acces", "notes"]) remplacerFichier(situerRegistre(donnees, nom), "{}");
  const archives = join(donnees, "..", "archives");
  mkdirSync(archives);
  await ouvrirSauvegardeServeur({ donnees, lireDossier: () => archives, attendre: async (action) => action(), decrire: () => ({ liste: { equipe: { nom: "Équipe" }, projets: [] }, notes: {} }) }).sauvegarder();
  un.ecrire("Idées/Balade", un.lire("Idées/Balade").replace("Premier", "Après la sauvegarde"));
  await un.suivre();
  await un.suivre(); // l'appareil connaît la révision du serveur, une de plus que dans la sauvegarde

  rmSync(donnees, { recursive: true });
  extraireDonnees(join(archives, readdirSync(archives)[0]), donnees);
  assert.equal(lirePersonnelle(donnees, "alice", { id: balade }).code, 404);
  const annoncer = () => resumerPersonnelles(donnees, "alice").revision;
  for (const ordinateur of [un, deux, un, deux]) await ordinateur.suivre(annoncer());
  for (const ordinateur of [un, deux]) {
    assert.deepEqual(ordinateur.noms(), ["Idées/Balade"]);
    assert.match(ordinateur.lire("Idées/Balade"), /Après la sauvegarde/);
  }
  assert.match(lirePersonnelle(donnees, "alice", { id: balade }).contenu.texte, /Après la sauvegarde/);
});

// Le serveur est rétabli à partir d'une sauvegarde chiffrée, qui contient les notes synchronisées.
async function preparerRetablissement(donnees) {
  const cle = creerCle();
  for (const nom of ["acces", "notes"]) remplacerFichier(situerRegistre(donnees, nom), "{}");
  conserverRecuperation(donnees, "alice", lirePubliques(cle));
  const archives = join(donnees, "..", "archives");
  mkdirSync(archives);
  await ouvrirSauvegardeServeur({ donnees, lireDossier: () => archives, attendre: async (action) => action(), decrire: () => ({ liste: { equipe: { nom: "Équipe" }, projets: [] }, notes: {} }) }).sauvegarder();
  return () => {
    rmSync(donnees, { recursive: true });
    extraireDonnees(join(archives, readdirSync(archives)[0]), donnees, cle);
  };
}

test("une sauvegarde chiffrée rétablit une note que plus aucun appareil n'a, avec ses versions et ses commentaires", async (t) => {
  const { donnees, un, deux } = preparer(t);
  const id = creerIdee(un, "Balade");
  un.locales.commentaires.commenter(id, { action: "ajouter", id: randomUUID(), texte: "À relire" }, "Alice");
  await un.suivre();
  const retablir = await preparerRetablissement(donnees);
  retablir();
  await deux.suivre(); // un nouvel appareil
  assert.equal(deux.lire("Idées/Balade"), un.lire("Idées/Balade"));
  assert.deepEqual([lireVersions(deux, id), lireTextes(deux, id)], [lireVersions(un, id), [["À relire"]]]);
});

test("après un rétablissement, ce qui est plus récent sur un appareil n'est pas remplacé, quel que soit l'ordre des appareils", async (t) => {
  for (const estPremier of [true, false]) {
    const { donnees, un, deux } = preparer(t);
    const [id, supprimee, restauree] = [creerIdee(un, "Balade"), creerIdee(un, "Supprimée"), creerIdee(un, "Restaurée")];
    un.locales.supprimer(restauree);
    un.locales.commentaires.commenter(id, { action: "ajouter", id: randomUUID(), texte: "Avant" }, "Alice");
    await echanger(un, deux);
    const retablir = await preparerRetablissement(donnees);
    await new Promise((resoudre) => { setTimeout(resoudre, 20); }); // les dates des fichiers diffèrent
    un.locales.ecrireTexte(id, un.locales.lireTexte(id).replace("Premier", "Après la sauvegarde"));
    un.locales.commentaires.commenter(id, { action: "ajouter", id: randomUUID(), texte: "Après" }, "Alice");
    un.locales.supprimer(supprimee);
    un.locales.restaurer(restauree);
    await un.suivre(); // le deuxième appareil n'a rien appris
    retablir();
    await echanger(...(estPremier ? [un, deux] : [deux, un]));
    await echanger(deux, un);
    for (const ordinateur of [un, deux]) {
      assert.match(ordinateur.lire("Idées/Balade"), /Après la sauvegarde/);
      assert.deepEqual(ordinateur.noms(), ["Idées/Balade", "Idées/Restaurée"]);
      assert.deepEqual(lireTextes(ordinateur, id), [["Avant"], ["Après"]]);
    }
  }
});

const lireVersions = ({ locales }, id) => locales.versions.lister(id).map((version) => locales.versions.lire(id, version).texte);

test("les versions d'une note suivent sur l'autre ordinateur, dans les deux sens, sans double", async (t) => {
  const { un, deux } = preparer(t);
  const id = creerIdee(un, "Balade");
  await echanger(un, deux);
  un.locales.ecrireTexte(id, un.locales.lireTexte(id).replace("Premier", "Ici"));
  await echanger(un, deux);
  deux.locales.ecrireTexte(id, deux.locales.lireTexte(id).replace("Second", "Là"));
  await echanger(deux, un);
  assert.equal(lireVersions(un, id).length, 3);
  assert.deepEqual(lireVersions(deux, id), lireVersions(un, id));
  assert.equal(lireVersions(un, id).at(-1), un.locales.lireTexte(id));
});

test("une séance reprise après une modification reçue forme une autre version", async (t) => {
  const { un, deux } = preparer(t);
  const id = creerIdee(un, "Balade");
  await echanger(un, deux);
  const saisir = ({ locales, fichier }, avant, apres) => locales.suivreSaisie(id, () => writeFileSync(fichier("Idées/Balade"), locales.lireTexte(id).replace(avant, apres)));
  saisir(un, "Premier", "Ici");
  await echanger(un, deux);
  saisir(deux, "Second", "Là");
  await echanger(deux, un);
  saisir(un, "Ici", "Ici encore");
  await echanger(un, deux);
  assert.deepEqual(lireVersions(un, id).map((texte) => texte.match(/(Premier|Ici encore|Ici)\n\n(Second|Là)/)[0]), ["Premier\n\nSecond", "Ici\n\nSecond", "Ici\n\nLà", "Ici encore\n\nLà"]);
  assert.deepEqual(lireVersions(deux, id), lireVersions(un, id));
});

test("les versions quittent le serveur avec la note, et y reviennent avec elle", async (t) => {
  const { un, deux, donnees } = preparer(t);
  const id = creerIdee(un, "Balade");
  await echanger(un, deux);
  const dossier = join(donnees, "notes", "personnelles", "alice", "annexes", id);
  assert.equal(existsSync(dossier), true);
  reglerPersonnelles(donnees, "alice", { choix: { journal: true } });
  await echanger(un, deux);
  assert.deepEqual([existsSync(dossier), lireVersions(un, id).length, lireVersions(deux, id).length], [false, 1, 1]);
  reglerPersonnelles(donnees, "alice", { choix: TOUTES });
  await echanger(un, deux);
  assert.equal(readdirSync(dossier).length, 1);
  un.locales.supprimer(id);
  await echanger(un, deux);
  assert.deepEqual([existsSync(dossier), lireVersions(un, id).length], [false, 1]);
  un.locales.restaurer(id);
  await echanger(un, deux);
  assert.equal(readdirSync(dossier).length, 1);
  un.locales.supprimer(id);
  un.locales.effacer(id);
  await echanger(un, deux);
  assert.deepEqual([lireVersions(un, id), lireVersions(deux, id)], [[], []]);
});

const commenter = ({ locales }, note, demande) => locales.commentaires.commenter(note, demande, "Alice");
const lireTextes = ({ locales }, note) => locales.commentaires.montrer(note, "Alice").map(({ resolution, commentaires }) => [...commentaires.map(({ texte }) => texte), ...(resolution ? ["résolue"] : [])]);

test("les commentaires suivent sur l'autre ordinateur, et ceux écrits des deux côtés hors ligne sont réunis", async (t) => {
  const { un, deux, etat } = preparer(t);
  const note = creerIdee(un, "Balade");
  const [premier, deuxieme] = [randomUUID(), randomUUID()];
  commenter(un, note, { action: "ajouter", id: premier, texte: "Premier" });
  commenter(un, note, { action: "ajouter", id: deuxieme, texte: "Deuxième" });
  await echanger(un, deux);
  assert.deepEqual(lireTextes(deux, note), [["Premier"], ["Deuxième"]]);
  etat.horsLigne = true;
  commenter(un, note, { action: "ajouter", id: randomUUID(), conversation: premier, texte: "D'ici" });
  commenter(un, note, { action: "supprimer", id: deuxieme });
  commenter(deux, note, { action: "ajouter", id: randomUUID(), conversation: premier, texte: "De là" });
  commenter(deux, note, { action: "resoudre", id: premier });
  await echanger(un, deux);
  etat.horsLigne = false;
  await echanger(un, deux, un);
  assert.deepEqual(lireTextes(un, note), [["Premier", "D'ici", "De là", "résolue"]]);
  assert.deepEqual(lireTextes(deux, note), lireTextes(un, note));
});

test("une version restaurée sur un ordinateur retire les mêmes commentaires sur l'autre, qui peut les retrouver", async (t) => {
  const { un, deux } = preparer(t);
  const note = creerIdee(un, "Balade");
  const lireNote = ({ locales }) => retenirConversations(locales.commentaires.lire(note).conversations, locales.versions.lireExclusions(note)).map(({ commentaires }) => commentaires[0].texte);
  const restaurer = ({ locales }, version) => locales.ecrireTexte(note, locales.versions.lire(note, version).texte, { exclusions: locales.versions.lireExclusionsVersion(note, version) });
  const commenterEnsuite = async (ordinateur, texte) => {
    await attendre(3);
    commenter(ordinateur, note, { action: "ajouter", id: randomUUID(), texte });
    await attendre(3);
  };
  await commenterEnsuite(un, "Premier");
  un.locales.ecrireTexte(note, `${un.locales.lireTexte(note)}\nSuite`);
  await commenterEnsuite(un, "Deuxième");
  await echanger(un, deux);
  assert.deepEqual(lireNote(deux), ["Premier", "Deuxième"]);
  const [premiere, deuxieme] = deux.locales.versions.lister(note);
  restaurer(deux, premiere);
  await echanger(deux, un);
  assert.deepEqual([lireNote(deux), lireNote(un)], [["Premier"], ["Premier"]]);
  await attendre(3);
  restaurer(un, deuxieme);
  await echanger(un, deux);
  assert.deepEqual(lireNote(deux), ["Premier", "Deuxième"]);
});

test("des commentaires que l'autre ordinateur a changés entre-temps sont refusés, puis réunis", async (t) => {
  const { un, deux, donnees } = preparer(t);
  const note = creerIdee(un, "Balade");
  commenter(un, note, { action: "ajouter", id: randomUUID(), texte: "Premier" });
  await echanger(un, deux);
  const { annexes: numero } = lirePersonnelles(donnees, "alice").notes[note];
  assert.equal(ecrireAnnexe(donnees, "alice", { id: note, nom: "commentaires", fin: "2026-12-25T10:00:00.000Z", contenu: "[]", numero: numero - 1 }).code, 409);
  commenter(un, note, { action: "ajouter", id: randomUUID(), texte: "D'ici" });
  commenter(deux, note, { action: "ajouter", id: randomUUID(), texte: "De là" });
  await Promise.all([un.suivre(), deux.suivre()]);
  await echanger(un, deux);
  assert.deepEqual(lireTextes(un, note).flat().toSorted(), ["D'ici", "De là", "Premier"]);
  assert.deepEqual(lireTextes(deux, note), lireTextes(un, note));
});

test("avec un serveur plus ancien, les versions restent sur l'ordinateur et rien n'est redemandé", async (t) => {
  const { un, deux, donnees, etat } = preparer(t);
  etat.estAncien = true;
  const id = creerIdee(un, "Balade");
  await echanger(un, deux);
  const { revision } = resumerPersonnelles(donnees, "alice");
  const avant = etat.demandes;
  await un.suivre(revision);
  assert.deepEqual([etat.demandes, lireVersions(un, id).length, lireVersions(deux, id).length], [avant, 1, 0]);
  etat.estAncien = false; // le serveur est mis à jour
  un.locales.ecrireTexte(id, `${un.locales.lireTexte(id)}\nSuite`);
  await echanger(un, deux);
  assert.deepEqual(lireVersions(deux, id), lireVersions(un, id));
});

test("le serveur refuse une annexe dont le nom sort du dossier, ou dont la note n'est pas synchronisée", async (t) => {
  const { un, donnees } = preparer(t);
  const id = creerIdee(un, "Balade");
  await un.suivre();
  const [fin, nom] = ["2026-12-25T10:00:00.000Z", "2026-12-25T10-00-00-000Z"];
  assert.equal(ecrireAnnexe(donnees, "alice", { id, nom: "../notes", fin, contenu: "{}" }).code, 400);
  assert.equal(ecrireAnnexe(donnees, "alice", { id: "00000000-0000-0000-0000-000000000000", nom, fin, contenu: "{}" }).code, 404);
  assert.equal(lireAnnexe(donnees, "benoit", { id, nom }).code, 404);
  assert.equal(ecrireAnnexe(donnees, "alice", { id, nom, fin, contenu: "{}" }).code, 200);
});
