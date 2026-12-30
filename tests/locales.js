// Vérifie les notes hors projet, conservées sur l'ordinateur seulement.
import { test } from "node:test";
import assert from "node:assert/strict";
import { modifierPropriete } from "../src/shared/modification.js";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import * as Y from "yjs";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { relierFichier } from "../src/main/fichier.js";
import { situerCorbeille, situerRegistre, situerVersion } from "../src/server/fichiers-internes.js";
import { ouvrirFichiers } from "../src/main/fichiers.js";
import { ouvrirLocales } from "../src/main/locales.js";
import { ouvrirNoms } from "../src/main/noms.js";

function preparer(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const [textes, bases, corbeille] = ["textes", "bases", "corbeille"].map((nom) => join(racine, nom));
  mkdirSync(corbeille);
  const jeter = async (chemin) => renameSync(chemin, join(corbeille, "note.md"));
  const lire = (nom) => readFileSync(join(textes, "Hors projets/Journal", `${nom}.md`), "utf8");
  mkdirSync(join(textes, "Hors projets/Journal"), { recursive: true });
  const ecrire = (nom, texte) => writeFileSync(join(textes, "Hors projets/Journal", `${nom}.md`), texte);
  return { textes, bases, corbeille, lire, ecrire, ouvrir: () => ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases, jeter }) };
}
const DIRECT = (_, renommer) => renommer();
const lister = (locales) => locales.lister().map(({ nom }) => nom.replace("Journal/", "")).sort();

test("une note est créée dans le sous-dossier Journal, avec son type et sa date, et conserve son identifiant", (t) => {
  const { ouvrir, lire } = preparer(t);
  const { id } = ouvrir().creer({ titre: "Rencontre du comité", type: "Rencontre", date: "2026-12-18" });
  assert.equal(lire("Rencontre du comité"), "---\ntype: rencontre\ndate: 2026-12-18\n---\n");
  const [note] = ouvrir().lister();
  assert.deepEqual([note.id, note.nom, note.type, note.date], [id, "Journal/Rencontre du comité", "rencontre", "2026-12-18"]);
  ouvrir().creer({ titre: "Pistes", type: "Note simple", date: "2026-12-18" });
  assert.equal(lire("Pistes"), "---\ndate: 2026-12-18\n---\n", "une note simple n'a pas de type");
});

test("un titre déjà pris reçoit la date, puis un numéro", (t) => {
  const { ouvrir } = preparer(t);
  const locales = ouvrir();
  for (const titre of ["Comité", "comité", "Comité"]) assert.ok(locales.creer({ titre, type: "Note simple", date: "2026-12-18" }).id);
  assert.deepEqual(lister(locales).length, 3);
  assert.ok(lister(locales).includes("comité 2026-12-18"));
  assert.ok(lister(locales).includes("Comité 2026-12-18 2"));
});

test("un titre, un type ou une date non valides sont refusés", (t) => {
  const locales = preparer(t).ouvrir();
  assert.match(locales.creer({ titre: "a/b", type: "Note simple", date: "2026-12-18" }).erreur, /caractères/);
  assert.match(locales.creer({ titre: "../../x", type: "Note simple", date: "2026-12-18" }).erreur, /caractères/);
  assert.match(locales.creer({ titre: "a", type: "Note simple", date: "2026-02-30" }).erreur, /AAAA-MM-JJ/);
  assert.match(locales.creer({ titre: "a", type: "projet", date: "2026-12-18" }).erreur, /type/);
  assert.deepEqual(locales.lister(), []);
});

test("la note du jour est créée une seule fois", (t) => {
  const { ouvrir, lire } = preparer(t);
  const locales = ouvrir();
  const id = locales.ouvrirJour("2026-12-24");
  assert.equal(locales.ouvrirJour("2026-12-24"), id);
  assert.equal(ouvrir().ouvrirJour("2026-12-24"), id, "après un redémarrage");
  assert.match(lire("2026-12-24"), /tags:\n {2}- journal/);
  assert.deepEqual(locales.lister()[0].motsCles, [], "le mot-clé de Portulan n'est pas affiché");
  locales.ecrireTexte(id, "---\ndate: 2026-12-20\n---\n");
  assert.equal(locales.lister().find((note) => note.id === id).date, "2026-12-24", "sa date est celle de son titre");
});

test("un fichier ajouté par un autre logiciel est dans la liste, avec la date de la note, de son nom ou du fichier", (t) => {
  const { ouvrir, ecrire, textes } = preparer(t);
  const locales = ouvrir();
  ecrire("Écrite", "---\r\ndate: 2025-03-04\r\nprojet:\r\n  - \"[[Balado]]\"\r\ntags: [entrevues]\r\n---\r\nTexte");
  ecrire("2026-01-05 Atelier", "Texte");
  ecrire("Sans date", "Texte");
  utimesSync(join(textes, "Hors projets/Journal/Sans date.md"), new Date(2024, 5, 7, 12), new Date(2024, 5, 7, 12));
  ecrire(".caché", "Texte");
  const liste = locales.lister();
  assert.deepEqual(Object.fromEntries(liste.map(({ nom, date }) => [nom, date])), { "Journal/Écrite": "2025-03-04", "Journal/2026-01-05 Atelier": "2026-01-05", "Journal/Sans date": "2024-06-07" });
  const ecrite = liste.find(({ nom }) => nom === "Journal/Écrite");
  assert.deepEqual([ecrite.projets, ecrite.motsCles], [["Balado"], ["entrevues"]]);
  assert.deepEqual(locales.lister().map(({ id }) => id), liste.map(({ id }) => id), "mêmes identifiants");
});

test("un renommage corrige les liens des autres notes hors projet", (t) => {
  const { ouvrir, lire, ecrire } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creer({ titre: "Plan", type: "Note simple", date: "2026-12-18" });
  ecrire("Autre", "Voir [Plan](Plan.md) et [[Plan]].");
  assert.equal(locales.renommer(id, "Plan de travail", DIRECT), "");
  assert.equal(lire("Autre"), "Voir [Plan de travail](Plan%20de%20travail.md) et [[Plan de travail]].");
  assert.equal(locales.lireNom(id), "Journal/Plan de travail");
  assert.match(locales.renommer(id, "autre", DIRECT), /déjà ce titre/);
  assert.equal(locales.renommer(id, "plan de travail", DIRECT), "", "seulement une majuscule");
});

test("un projet ou une note de projet renommés sont suivis", (t) => {
  const { ouvrir, lire, ecrire } = preparer(t);
  const locales = ouvrir();
  ecrire("Note", "---\nprojet:\n  - \"[[Balado]]\"\n  - \"[[Guide]]\"\n---\n[Balado](../../balado/Balado.md)");
  locales.lister();
  locales.renommerProjet("Balado", "Balado des archives");
  locales.corriger("balado", "Balado", "Balado des archives");
  assert.deepEqual(locales.lister()[0].projets, ["Balado des archives", "Guide"]);
  assert.match(lire("Note"), /\[Balado des archives\]\(\.\.\/\.\.\/balado\/Balado%20des%20archives\.md\)/);
});

test("une fusion réunit les textes, et la note ajoutée va dans la corbeille de l'ordinateur", async (t) => {
  const { ouvrir, lire, ecrire, corbeille } = preparer(t);
  const locales = ouvrir();
  ecrire("A", "Un");
  ecrire("B", "Deux");
  const [a, b] = ["A", "B"].map((nom) => locales.trouver(`Journal/${nom}`));
  assert.equal(await locales.fusionner(b, a), "");
  assert.equal(lire("A"), "Un\n\nDeux\n");
  assert.equal(readFileSync(join(corbeille, "note.md"), "utf8"), "Deux");
  assert.equal(ouvrir().suivreFusions(b), a);
  assert.deepEqual(lister(locales), ["A"]);
  assert.match(await locales.fusionner(b, a), /n'existe plus/);
});

test("une note ouverte et renommée continue de s'écrire sous son nouveau nom, sans recréer l'ancien fichier", async (t) => {
  const { ouvrir, textes, bases, lire } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creer({ titre: "Avant", type: "Note simple", date: "2026-12-18" });
  const fichiers = ouvrirFichiers((chemin, action) => relierFichier(join(textes, `${chemin}.md`), situerVersion(bases, chemin), action));
  fichiers.relier(id, "Hors projets/Journal/Avant", 1, () => {});
  const document = new Y.Doc();
  const { etat } = fichiers.ouvrir(id, 1, true, Y.encodeStateAsUpdate(document));
  Y.applyUpdate(document, etat);
  assert.equal(locales.renommer(id, "Après", (chemin, renommer) => fichiers.deplacer(id, chemin, renommer)), "");
  const texte = document.getText("contenu");
  texte.insert(texte.length, "Suite");
  fichiers.ecrire(id, 1, texte.toString(), Y.encodeStateAsUpdate(document)); // la page n'a pas encore relu son fichier
  await attendre(300);
  assert.equal(existsSync(join(textes, "Hors projets/Journal/Avant.md")), false);
  const relu = fichiers.ouvrir(id, 1, true, Y.encodeStateAsUpdate(document));
  if (relu.etat) Y.applyUpdate(document, relu.etat);
  assert.equal(relu.copie, undefined);
  fichiers.ecrire(id, 1, texte.toString(), Y.encodeStateAsUpdate(document));
  assert.match(lire("Après"), /Suite$/);
  fichiers.detacher(1);
});

test("plusieurs noms suivis ensemble sont écrits une seule fois", (t) => {
  const { textes, bases } = preparer(t);
  const noms = ouvrirNoms(ouvrirDossiersDirects(textes), bases, "ws://a");
  noms.grouper(() => {
    noms.suivre("1", "budget/Budget");
    noms.suivre("2", "budget/Plan");
    assert.equal(existsSync(situerRegistre(bases, "noms")), false);
  });
  assert.deepEqual(ouvrirNoms(ouvrirDossiersDirects(textes), bases, "ws://a").lister(), ["1", "2"]);
  noms.suivre("3", "budget/Suite");
  assert.equal(ouvrirNoms(ouvrirDossiersDirects(textes), bases, "ws://a").lister().length, 3);
});

test("un mandat a son sous-dossier, sa date de création et un nom unique", (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerMandat({ nom: "Formation", date: "2026-12-24" });
  assert.equal(readFileSync(join(textes, "Hors projets/Mandats/Formation.md"), "utf8"), "---\ntype: mandat\ncreation: 2026-12-24\n---\n");
  assert.match(locales.creerMandat({ nom: "formation", date: "2026-12-24" }).erreur, /déjà ce titre/);
  assert.match(locales.creerMandat({ nom: "../x", date: "2026-12-24" }).erreur, /caractères/);
  assert.ok(locales.creer({ titre: "Formation", type: "Note simple", date: "2026-12-24" }).id, "une note de Journal peut avoir le même nom");
  const mandat = ouvrir().lister().find((note) => note.id === id);
  assert.deepEqual([mandat.nom, mandat.date, mandat.etat], ["Mandats/Formation", "2026-12-24", ""]);
  assert.equal(locales.renommer(id, "Ateliers", DIRECT), "");
  assert.equal(locales.lireNom(id), "Mandats/Ateliers");
});

test("un projet se classe dans des mandats, et leur seule propriété « projet » change", (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  const [a, b] = ["A", "B"].map((nom) => locales.creerMandat({ nom, date: "2026-12-24" }).id);
  const { id: note } = locales.creer({ titre: "Note", type: "Note simple", date: "2026-12-24" });
  const lireProjets = () => Object.fromEntries(locales.lister().map(({ id, projets }) => [id, projets]));
  assert.equal(locales.classer("Balado", [a, note]), "");
  assert.equal(locales.classer("Guide", [a, b]), "");
  assert.deepEqual(lireProjets(), { [a]: ["Balado", "Guide"], [b]: ["Guide"], [note]: [] });
  locales.classer("balado", [b]);
  assert.deepEqual(lireProjets(), { [a]: ["Guide"], [b]: ["Guide", "balado"], [note]: [] });
  locales.renommerProjet("Guide", "Guide de transcription");
  assert.deepEqual(lireProjets()[a], ["Guide de transcription"]);
  locales.classer("Guide de transcription", []);
  assert.equal(readFileSync(join(textes, "Hors projets/Mandats/A.md"), "utf8"), "---\ntype: mandat\ncreation: 2026-12-24\n---\n");
});

test("un mandat fusionné donne ses projets à celui qui est conservé", async (t) => {
  const { ouvrir } = preparer(t);
  const locales = ouvrir();
  const [a, b] = ["A", "B"].map((nom) => locales.creerMandat({ nom, date: "2026-12-24" }).id);
  locales.classer("Guide", [a, b]);
  locales.classer("Balado", [b]);
  assert.equal(await locales.fusionner(b, a), "");
  assert.deepEqual(locales.lister().map(({ nom, projets }) => [nom, projets]), [["Mandats/A", ["Guide", "Balado"]]]);
});

const JEANNE = { genre: "Personne", prenom: "Jeanne", nom: "Côté", organisation: "Université du Fleuve", courriel: "", date: "2026-12-24" };
const lireContact = (textes, nom) => readFileSync(join(textes, "Hors projets/Contacts", `${nom}.md`), "utf8");

test("une fiche a les propriétés de Portulan, sans celles qui sont vides", (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  assert.ok(locales.creerContact(JEANNE).id);
  assert.equal(lireContact(textes, "Jeanne Côté"), "---\ntype: contact\nprenom: Jeanne\nnom: Côté\norganisation: Université du Fleuve\ncreation: 2026-12-24\n---\n");
  assert.ok(locales.creerContact({ genre: "Organisation", nom: "Université du Fleuve", adresse: "https://exemple.org", date: "2026-12-24" }).id);
  assert.equal(lireContact(textes, "Université du Fleuve"), "---\ntype: organisation\nadresse: https://exemple.org\ncreation: 2026-12-24\n---\n");
  assert.deepEqual(locales.lister().find(({ type }) => type === "contact").contact, { prenom: "Jeanne", nom: "Côté", organisation: "Université du Fleuve" });
  assert.match(locales.creerContact({ ...JEANNE, nom: "côté" }).erreur, /déjà ce nom/);
  assert.match(locales.creerContact({ ...JEANNE, genre: "Autre" }).erreur, /type/);
  assert.match(locales.creerContact({ ...JEANNE, nom: "a/b" }).erreur, /caractères/);
});

test("une personne renommée a son nouveau prénom et son nouveau nom, et une organisation renommée est suivie", (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerContact(JEANNE);
  const { id: organisation } = locales.creerContact({ genre: "Organisation", nom: "Université du Fleuve", date: "2026-12-24" });
  assert.equal(locales.renommer(id, "Jeanne Roy", DIRECT), "");
  assert.equal(locales.inscrireNom(id, { prenom: "Jeanne", nom: "Roy" }), "");
  assert.match(lireContact(textes, "Jeanne Roy"), /prenom: Jeanne\nnom: Roy\n/);
  assert.equal(locales.renommer(organisation, "Université des Rives", DIRECT), "");
  assert.match(lireContact(textes, "Jeanne Roy"), /organisation: Université des Rives\n/);
});

test("les personnes d'une nouvelle organisation la reçoivent dans leur fiche, et un responsable renommé est suivi", (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerContact({ ...JEANNE, organisation: "" });
  assert.ok(locales.creerContact({ genre: "Organisation", nom: "Centre des mémoires", responsables: "Jeanne Côté", personnes: ["jeanne côté", "Louis Tremblay"], date: "2026-12-24" }).id);
  assert.equal(lireContact(textes, "Centre des mémoires"), "---\ntype: organisation\nresponsables:\n  - Jeanne Côté\ncreation: 2026-12-24\n---\n");
  assert.match(lireContact(textes, "Jeanne Côté"), /organisation: Centre des mémoires\n/);
  assert.match(lireContact(textes, "Louis Tremblay"), /prenom: Louis\nnom: Tremblay\norganisation: Centre des mémoires\n/);
  assert.equal(locales.renommer(id, "Jeanne Roy", DIRECT), "");
  assert.match(lireContact(textes, "Centre des mémoires"), /responsables:\n {2}- "\[\[Jeanne Roy\]\]"\n/);
});

test("une fiche fusionnée complète celle qui est conservée, sans la remplacer", async (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerContact(JEANNE);
  const { id: autre } = locales.creerContact({ ...JEANNE, prenom: "J.", organisation: "Musée des Rives", poste: "Chercheuse" });
  assert.equal(await locales.fusionner(autre, id), "");
  assert.match(lireContact(textes, "Jeanne Côté"), /organisation: Université du Fleuve\n[\s\S]*poste: Chercheuse/);
});

test("un numéro de téléphone déjà inscrit dans une fiche y reste, sans être lu", (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerContact(JEANNE);
  const chemin = join(textes, "Hors projets", "Contacts", "Jeanne Côté.md");
  writeFileSync(chemin, lireContact(textes, "Jeanne Côté").replace("---\n", "---\ntelephone: 514 555-0142\n"));
  assert.equal(locales.inscrireNom(id, { prenom: "Jeanne", nom: "Roy" }), "");
  assert.match(lireContact(textes, "Jeanne Côté"), /telephone: 514 555-0142\n[\s\S]*nom: Roy/);
  assert.equal(locales.lister().find((note) => note.id === id).contact.telephone, undefined);
});

test("un contact renommé est suivi dans les notes de Journal qui le nomment", (t) => {
  const { ouvrir, lire, ecrire } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerContact(JEANNE);
  ecrire("Comité", '---\ntype: rencontre\nparticipants:\n  - "[[Jeanne Côté]]"\n  - "[[Louis Tremblay]]"\n---\n');
  ecrire("Appel", "---\ntype: rencontre\nparticipants:\n  - Jeanne Côté\n  - Jeanne Côté-Roy\n---\n");
  ecrire("Journée", "---\ntype: évènement\norganisateur: Jeanne Côté\n---\n");
  assert.equal(locales.renommer(id, "Jeanne Roy", DIRECT), "");
  const noms = Object.fromEntries(locales.lister().filter(({ nom }) => nom.startsWith("Journal/")).map(({ nom, participants, organisateurs }) => [nom.slice(8), participants ?? organisateurs]));
  assert.deepEqual(noms, { "Comité": ["Jeanne Roy", "Louis Tremblay"], "Appel": ["Jeanne Roy", "Jeanne Côté-Roy"], "Journée": ["Jeanne Roy"] });
  assert.match(lire("Comité"), /"\[\[Jeanne Roy\]\]"\n {2}- "\[\[Louis Tremblay\]\]"/);
});

const IDEE = { titre: "Carte sonore", etat: "À explorer", categorie: "Exposition", description: "Enregistrer le quartier.\r\nUne vingtaine de lieux.", date: "2026-12-24" };
const lireIdee = (textes, nom) => readFileSync(join(textes, "Hors projets/Idées", `${nom}.md`), "utf8");

test("une idée a les propriétés de Portulan, et sa description est son texte", (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  assert.ok(locales.creerIdee(IDEE).id);
  assert.equal(lireIdee(textes, "Carte sonore"), "---\ntype: idée\ncategorie: Exposition\netat: À explorer\ncreation: 2026-12-24\n---\n\nEnregistrer le quartier.\nUne vingtaine de lieux.\n");
  assert.ok(locales.creerIdee({ titre: "Atelier", etat: "En réflexion", categorie: "", date: "2026-12-24" }).id);
  assert.equal(lireIdee(textes, "Atelier"), "---\ntype: idée\netat: En réflexion\ncreation: 2026-12-24\n---\n");
  assert.deepEqual(locales.lister().map(({ categorie }) => categorie).sort(), ["Exposition", undefined]);
  assert.match(locales.creerIdee({ ...IDEE, titre: "carte sonore" }).erreur, /déjà ce titre/);
  assert.match(locales.creerIdee({ ...IDEE, titre: "a:b" }).erreur, /caractères/);
  assert.match(locales.creerIdee({ ...IDEE, titre: "Autre", etat: "Terminé" }).erreur, /état/);
});

test("un mandat ou un projet renommé est suivi dans les idées, et un mandat fusionné aussi", async (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  const [a, b] = ["Histoire orale", "Formation"].map((nom) => locales.creerMandat({ nom, date: "2026-12-24" }).id);
  const { id } = locales.creerIdee(IDEE);
  const chemin = join(textes, "Hors projets/Idées/Carte sonore.md");
  writeFileSync(chemin, '---\ntype: idée\nmandat: "[[Histoire orale]]"\nprojet: "[[Balado]]"\n---\n');
  assert.equal(locales.renommer(a, "Mémoire orale", DIRECT), "");
  locales.renommerProjet("Balado", "Balado des archives");
  const lire = () => locales.lister().find((note) => note.id === id);
  assert.deepEqual([lire().mandats, lire().projets], [["Mémoire orale"], ["Balado des archives"]]);
  assert.equal(await locales.fusionner(a, b), "");
  assert.deepEqual(lire().mandats, ["Formation"]);
});

test("une idée fusionnée donne son type, son mandat et son projet, mais non son état", async (t) => {
  const { ouvrir, textes } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerIdee({ ...IDEE, categorie: "" });
  const { id: autre } = locales.creerIdee({ ...IDEE, titre: "Autre", etat: "Retenue" });
  const chemin = join(textes, "Hors projets/Idées/Autre.md");
  writeFileSync(chemin, readFileSync(chemin, "utf8").replace("creation:", "mandat: Formation\nprojet: Guide\ncreation:"));
  assert.equal(await locales.fusionner(autre, id), "");
  const { etat, categorie, mandats, projets } = locales.lister().find((note) => note.id === id);
  assert.deepEqual([etat, categorie, mandats, projets], ["À explorer", "Exposition", ["Formation"], ["Guide"]]);
});

test("une note supprimée quitte la liste, et peut être restaurée avec son identifiant et son texte", (t) => {
  const { ouvrir, ecrire, lire, corbeille } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creer({ titre: "Pistes", type: "Rencontre", date: "2026-12-18" });
  const { id: autre } = locales.creer({ titre: "Suite", type: "Note simple", date: "2026-12-18" });
  ecrire("Pistes", "---\ntype: rencontre\ntags: [balado]\n---\nTexte de la note\n");
  assert.equal(locales.supprimer(id), "");
  assert.equal(locales.supprimer(id), "", "la même demande, reçue deux fois");
  assert.deepEqual([lister(locales), existsSync(join(corbeille, "note.md"))], [["Suite"], false]);
  const relu = ouvrir(); // après un redémarrage
  assert.deepEqual([relu.estSupprimee(id), relu.estSupprimee(autre), relu.estNomSupprime("Journal/pistes"), relu.estNomSupprime("Journal/Suite")], [true, false, true, false]);
  const [supprimee, ...reste] = relu.listerSupprimees();
  assert.deepEqual([supprimee.id, supprimee.nom, supprimee.type, supprimee.motsCles, reste], [id, "Journal/Pistes", "rencontre", ["balado"], []]);
  assert.ok(Date.now() - new Date(supprimee.date) < 10_000, "date de la suppression");
  assert.deepEqual(relu.restaurer(id), { id, nom: "Journal/Pistes" });
  assert.deepEqual(relu.restaurer(id), { id, nom: "Journal/Pistes" }, "la même demande, reçue deux fois");
  assert.match(lire("Pistes"), /Texte de la note/);
  assert.deepEqual([lister(relu), relu.trouver("Journal/Pistes"), relu.listerSupprimees(), relu.estSupprimee(id)], [["Pistes", "Suite"], id, [], false]);
  assert.match(relu.restaurer(autre + "x").erreur, /ne peut plus/);
});

test("une note restaurée reçoit un numéro si son titre est pris", (t) => {
  const { ouvrir, ecrire, lire } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creer({ titre: "Pistes", type: "Note simple", date: "2026-12-18" });
  ecrire("Pistes", "Premier texte\n");
  locales.supprimer(id);
  locales.creer({ titre: "pistes", type: "Note simple", date: "2026-12-19" });
  assert.deepEqual(locales.restaurer(id), { id, nom: "Journal/Pistes 2" });
  assert.equal(lire("Pistes 2"), "Premier texte\n");
  assert.equal(lister(locales).length, 2);
});

test("les liens et les noms écrits dans une note supprimée suivent les renommages", (t) => {
  const { ouvrir, ecrire, lire } = preparer(t);
  const locales = ouvrir();
  const { id: comite } = locales.creer({ titre: "Comité", type: "Note simple", date: "2026-12-18" });
  const { id: contact } = locales.creerContact({ genre: "Personne", prenom: "Jeanne", nom: "Côté", date: "2026-12-18" });
  const { id } = locales.creer({ titre: "Pistes", type: "Rencontre", date: "2026-12-18" });
  ecrire("Pistes", "---\nprojet:\n  - \"[[Guide]]\"\nparticipants:\n  - \"[[Jeanne Côté]]\"\n---\nVoir [[Comité]].\n");
  locales.supprimer(id);
  assert.equal(locales.renommer(comite, "Comité de suivi", DIRECT), "");
  assert.equal(locales.renommer(contact, "Jeanne Roy", DIRECT), "");
  locales.renommerProjet("Guide", "Atlas");
  locales.restaurer(id);
  assert.equal(lire("Pistes"), "---\nprojet:\n  - \"[[Atlas]]\"\nparticipants:\n  - \"[[Jeanne Roy]]\"\n---\nVoir [[Comité de suivi]].\n");
});

test("après 90 jours, une note supprimée va dans la corbeille de l'ordinateur", async (t) => {
  const { ouvrir, bases, corbeille } = preparer(t);
  const locales = ouvrir();
  const [ancienne, recente] = ["Pistes", "Suite"].map((titre) => locales.creer({ titre, type: "Note simple", date: "2026-12-18" }).id);
  for (const id of [ancienne, recente]) locales.supprimer(id);
  const chemin = situerRegistre(bases, "locales");
  const registre = JSON.parse(readFileSync(chemin, "utf8"));
  registre.suppressions[ancienne].date = new Date(Date.now() - 91 * 86_400_000).toISOString();
  registre.suppressions.avant = "Journal/Avant"; // forme de la version antérieure
  writeFileSync(chemin, JSON.stringify(registre));
  const relu = ouvrir();
  assert.deepEqual(relu.listerSupprimees().map(({ id }) => id), [recente]);
  assert.match(relu.restaurer(ancienne).erreur, /ne peut plus/);
  await relu.effacerPerimees();
  assert.deepEqual([existsSync(join(corbeille, "note.md")), existsSync(situerCorbeille(bases, ancienne)), existsSync(situerCorbeille(bases, recente))], [true, false, true]);
  assert.deepEqual([relu.estSupprimee(ancienne), relu.estSupprimee("avant"), relu.estNomSupprime("Journal/avant")], [true, true, true]);
});

test("une suppression définitive efface le fichier sans passer par la corbeille, et le nom demeure connu", async (t) => {
  const { ouvrir, bases, corbeille } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creer({ titre: "Pistes", type: "Note simple", date: "2026-12-18" });
  assert.match(locales.effacer(id), /n'est plus supprimée/, "une note de la liste n'est jamais effacée");
  locales.supprimer(id);
  assert.deepEqual([locales.effacer(id), locales.effacer(id)], ["", ""], "la même demande, reçue deux fois");
  const relu = ouvrir();
  assert.deepEqual([existsSync(situerCorbeille(bases, id)), existsSync(join(corbeille, "note.md")), relu.listerSupprimees()], [false, false, []]);
  assert.deepEqual([relu.estEffacee(id), relu.estSupprimee(id), relu.estNomSupprime("Journal/pistes")], [true, true, true]);
  assert.match(relu.restaurer(id).erreur, /ne peut plus/);
  await relu.effacerPerimees();
});

test("à la demande, une suppression retire les liens des autres notes, qui conservent le nom", async (t) => {
  const { ouvrir, lire, ecrire } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerContact({ genre: "Personne", prenom: "Jeanne", nom: "Côté", date: "2026-12-18" });
  ecrire("Comité", "---\nparticipants:\n  - \"[[Jeanne Côté]]\"\n---\nVoir [[Jeanne Côté|Jeanne]] et [protocole](../../guide/Protocole.md).\n");
  const comite = () => lire("Comité");
  assert.equal(locales.supprimer(id, true), "");
  assert.equal(comite(), "---\nparticipants:\n  - \"Jeanne Côté\"\n---\nVoir Jeanne et [protocole](../../guide/Protocole.md).\n");
  locales.retirerMentions("guide", "Protocole");
  assert.ok(comite().endsWith("Voir Jeanne et protocole.\n"));
});

test("sans corbeille disponible, une note périmée est conservée jusqu'à la prochaine tentative", async (t) => {
  const { textes, bases } = preparer(t);
  const ouvrir = () => ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases, jeter: async () => { throw new Error("corbeille absente"); } });
  const locales = ouvrir();
  const { id } = locales.creer({ titre: "Pistes", type: "Note simple", date: "2026-12-18" });
  locales.supprimer(id);
  const chemin = situerRegistre(bases, "locales");
  writeFileSync(chemin, readFileSync(chemin, "utf8").replace(/"date": "[^"]+"/, '"date": "2020-01-01T00:00:00.000Z"'));
  await ouvrir().effacerPerimees();
  assert.ok(existsSync(join(situerCorbeille(bases, id), "Pistes.md")));
});

test("une note que l'ordinateur refuse de déplacer n'est pas supprimée", (t) => {
  const { ouvrir, bases } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creer({ titre: "Pistes", type: "Note simple", date: "2026-12-18" });
  writeFileSync(join(bases, "corbeille"), ""); // un fichier occupe la place du dossier
  assert.match(locales.supprimer(id), /n'est pas supprimée/);
  assert.deepEqual([lister(locales), locales.estSupprimee(id)], [["Pistes"], false]);
});

test("un mandat envoyé au groupe quitte l'ordinateur, et les notes qui le nomment mènent au nouveau", async (t) => {
  const { ouvrir, textes, corbeille, ecrire, lire } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerMandat({ nom: "Formation", date: "2026-12-18" });
  locales.classer("Guide", [id]);
  locales.creer({ titre: "Comité", type: "Note simple", date: "2026-12-18" });
  ecrire("Comité", "[Mandat](../Mandats/Formation.md)\n");
  assert.match(locales.lirePartage(id), /projet:\n  - "\[\[Guide\]\]"/);
  assert.equal(await locales.partager(id, { projet: "formation", titre: "Formation continue" }), "");
  assert.equal(existsSync(join(textes, "Hors projets/Mandats/Formation.md")), false);
  assert.equal(existsSync(join(corbeille, "note.md")), true);
  assert.equal(lire("Comité"), "[Mandat](../../formation/Formation%20continue.md)\n");
  assert.deepEqual(ouvrir().trouverPartage(id), { projet: "formation", note: null }, "une ancienne adresse mène au mandat du groupe, même après un redémarrage");
  assert.equal(await locales.partager(id, { projet: "formation", titre: "Formation" }), "", "un envoi repris ne change rien");
});

test("une fermeture pendant le retrait d'une note envoyée : la note du serveur demeure connue, et l'ancien fichier est retiré ensuite", async (t) => {
  for (const estJetee of [false, true]) { // la fermeture précède ou suit le déplacement du fichier
    const { ouvrir, textes, bases, corbeille } = preparer(t);
    const jeter = (chemin) => { if (estJetee) rmSync(chemin); return new Promise(() => {}); };
    const premiere = ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases, jeter });
    const { id } = premiere.creerRessource({ titre: "Plan", date: "2026-12-18" });
    void premiere.partager(id, { projet: "guide", titre: "Plan", note: id, estEnLot: true });
    const seconde = ouvrir();
    assert.deepEqual([seconde.trouverPartage(id), seconde.lister()], [{ projet: "guide", note: id }, []]);
    await Promise.all([seconde.terminerPartages(), seconde.terminerPartages()]);
    assert.equal(existsSync(join(textes, "Hors projets/Ressources/Plan.md")), false);
    assert.equal(existsSync(join(corbeille, "note.md")), !estJetee);
    assert.deepEqual(ouvrir().trouverPartage(id), { projet: "guide", note: id });
  }
});

test("une note que l'appareil refuse de retirer demeure sur l'appareil", async (t) => {
  const { textes, bases } = preparer(t);
  const locales = ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases, jeter: async () => { throw new Error("corbeille absente"); } });
  const { id } = locales.creerRessource({ titre: "Plan", date: "2026-12-18" });
  assert.match(await locales.partager(id, { projet: "guide", titre: "Plan", note: id }), /refusé/);
  assert.deepEqual([locales.trouverPartage(id), locales.lister().length], [undefined, 1]);
});

test("une ressource est une note de son dossier, reliée dans les notes choisies seulement", (t) => {
  const { ouvrir, textes, lire } = preparer(t);
  const locales = ouvrir();
  const comite = locales.creer({ titre: "Comité", type: "Note simple", date: "2026-12-18" }).id;
  const bilan = locales.creer({ titre: "Bilan", type: "Note simple", date: "2026-12-18" }).id;
  const { id } = locales.creerRessource({ titre: "Aide-mémoire", date: "2026-12-18" });
  assert.equal(readFileSync(join(textes, "Hors projets/Ressources/Aide-mémoire.md"), "utf8"), "---\ntype: ressource\ncreation: 2026-12-18\n---\n");
  assert.match(locales.creerRessource({ titre: "aide-mémoire", date: "2026-12-18" }).erreur, /déjà ce titre/);
  const ressource = { chemin: "Hors projets/Ressources/Aide-mémoire", titre: "Aide-mémoire" };
  const avant = lire("Comité");
  const { ecrire } = locales.preparerAssociation(ressource, [comite]);
  assert.equal(lire("Comité"), avant, "rien n'est écrit pendant la préparation");
  ecrire();
  assert.match(lire("Comité"), /## Ressources\n\n- \[Aide-mémoire\]\(\.\.\/Ressources\/Aide-m%C3%A9moire\.md\)/);
  locales.preparerAssociation(ressource, [bilan]).ecrire();
  assert.doesNotMatch(lire("Comité"), /Aide-m/);
  assert.match(lire("Bilan"), /Aide-m/);
  assert.equal(locales.lireNom(id), "Ressources/Aide-mémoire");
});

test("plusieurs ressources placées dans un projet : les liens sont corrigés ensemble, à la fin", async (t) => {
  const { ouvrir, ecrire, lire } = preparer(t);
  const locales = ouvrir();
  locales.creer({ titre: "Comité", type: "Note simple", date: "2026-12-18" });
  const [plan, bilan] = ["Plan", "Bilan"].map((titre) => locales.creerRessource({ titre, date: "2026-12-18" }).id);
  const texte = "Voir [Plan](../Ressources/Plan.md) et [Bilan](../Ressources/Bilan.md).\n";
  ecrire("Comité", texte);
  locales.ecrireTexte(plan, "Voir [[Bilan]] et [Comité](../Journal/Comit%C3%A9.md)\n");
  assert.equal(locales.lirePartage(plan, "guide", { estEnLot: true }), "Voir [[Bilan]] et [Comité](../Hors%20projets/Journal/Comit%C3%A9.md)\n", "l'autre ressource se déplace aussi : son lien est converti ensuite");
  for (const [id, titre] of [[plan, "Plan"], [bilan, "Bilan"]]) assert.equal(await locales.partager(id, { projet: "guide", titre, note: id, estEnLot: true }), "");
  assert.match(lire("Comité"), /\.\.\/Ressources\/Plan\.md/);
  locales.suivreDeplacements([["Hors projets/Ressources/Plan", "guide/Plan"], ["Hors projets/Ressources/Bilan", "guide/Bilan"]], ["Ressources/Plan", "Ressources/Bilan"]);
  assert.match(lire("Comité"), /\[Plan\]\(\.\.\/\.\.\/guide\/Plan\.md\) et \[Bilan\]\(\.\.\/\.\.\/guide\/Bilan\.md\)/);
});

test("une ressource placée dans un projet quitte l'ordinateur, et ses liens suivent", async (t) => {
  const { ouvrir, textes, ecrire, lire } = preparer(t);
  const locales = ouvrir();
  const { id: comite } = locales.creer({ titre: "Comité", type: "Note simple", date: "2026-12-18" });
  const { id } = locales.creerRessource({ titre: "Aide-mémoire", date: "2026-12-18" });
  ecrire("Comité", "Voir [[Aide-mémoire]].\n\n## Ressources\n\n- [Aide-mémoire](../Ressources/Aide-m%C3%A9moire.md)\n");
  locales.ecrireTexte(id, "[Plan](../../guide/Plan.md) et [Comité](../Journal/Comit%C3%A9.md)\n");
  assert.equal(locales.lirePartage(id, "guide"), "[Plan](Plan.md) et [Comité](../Hors%20projets/Journal/Comit%C3%A9.md)\n");
  assert.equal(await locales.partager(id, { projet: "guide", titre: "Repères", note: id }), "");
  assert.equal(existsSync(join(textes, "Hors projets/Ressources/Aide-mémoire.md")), false);
  assert.match(lire("Comité"), /- \[Aide-mémoire\]\(\.\.\/\.\.\/guide\/Rep%C3%A8res\.md\)/);
  assert.deepEqual(ouvrir().trouverPartage(id), { projet: "guide", note: id });
  locales.preparerAssociation({ chemin: "guide/Repères", titre: "Repères" }, []).ecrire();
  assert.doesNotMatch(lire("Comité"), /^- /m, "le lien vers la note du projet se retire aussi");
  assert.equal(locales.lireNom(comite), "Journal/Comité");
});

test("les liens suivent une note du serveur qui change de projet", (t) => {
  const { ouvrir, ecrire, lire } = preparer(t);
  const locales = ouvrir();
  locales.creer({ titre: "Comité", type: "Note simple", date: "2026-12-18" });
  ecrire("Comité", "Voir [Plan](../../guide/Plan.md) et [Autre](../../guide/Autre.md).\n");
  locales.suivreDeplacement("guide/Plan", "ressources-a1/Ressources/Plan");
  assert.equal(lire("Comité"), "Voir [Plan](../../ressources-a1/Ressources/Plan.md) et [Autre](../../guide/Autre.md).\n");
});

test("un contact archivé le demeure après une nouvelle lecture, et la date de sa note ne change pas", (t) => {
  const { ouvrir } = preparer(t);
  const locales = ouvrir();
  const { id } = locales.creerContact({ genre: "Organisation", nom: "Musée des Rives", date: "2026-12-24" });
  const lire = (registre = locales) => registre.lister().find((note) => note.id === id);
  const { modification } = lire();
  locales.ecrireTexte(id, modifierPropriete(locales.lireTexte(id), "archive", true), { conserverDate: true });
  assert.deepEqual([lire().archive, lire(ouvrir()).archive, lire().modification], [true, true, modification]);
  locales.ecrireTexte(id, modifierPropriete(locales.lireTexte(id), "archive", null), { conserverDate: true });
  assert.equal(lire().archive, undefined);
  assert.doesNotMatch(locales.lireTexte(id), /archive/);
});

test("une note du jour demeurée vide est retirée sans aller dans la corbeille, et revient avec le même identifiant", (t) => {
  const { ouvrir, ecrire, lire, bases, textes } = preparer(t);
  const locales = ouvrir();
  const [vide, ecrite, classee] = ["2026-12-24", "2026-12-25", "2026-12-26"].map((date) => locales.ouvrirJour(date));
  ecrire("2026-12-25", `${lire("2026-12-25")}\nAppel de Jeanne\n`);
  locales.ecrireTexte(classee, modifierPropriete(locales.lireTexte(classee), "tags", ["journal", "entrevues"]));
  assert.deepEqual(locales.listerVierges(), [vide], "un texte ou une métadonnée suffit à conserver la note");
  for (const id of [vide, ecrite, classee]) locales.retirerVierge(id);
  assert.deepEqual(lister(locales), ["2026-12-25", "2026-12-26"]);
  assert.equal(existsSync(join(textes, "Hors projets/Journal/2026-12-24.md")), false);
  assert.equal(existsSync(situerCorbeille(bases, vide)), false);
  assert.deepEqual(locales.listerSupprimees(), []);
  assert.equal(ouvrir().ouvrirJour("2026-12-24"), vide, "après un redémarrage");
});

test("une note du jour vide, créée autrement ou renommée, n'est jamais retirée", (t) => {
  const { ouvrir, ecrire } = preparer(t);
  const locales = ouvrir();
  ecrire("2026-12-20", "---\ndate: 2026-12-20\ntags:\n  - journal\n---\n");
  assert.equal(locales.ouvrirJour("2026-12-20"), locales.lister()[0].id);
  assert.deepEqual(locales.listerVierges(), [], "déjà là");
  const id = locales.ouvrirJour("2026-12-21");
  assert.equal(locales.renommer(id, "Bilan", DIRECT), "");
  assert.deepEqual(locales.listerVierges(), [], "renommée");
  assert.notEqual(locales.ouvrirJour("2026-12-21"), id);
});
