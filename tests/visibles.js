// Vérifie l'envoi au serveur des notes personnelles visibles : ce qui part, ce qui est retiré, et ce qui ne l'est jamais.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { ouvrirLocales } from "../src/main/locales.js";
import { decrireNiveau, ecrireNiveau, estAConfirmer, lireNiveauNote, nommerContenu } from "../src/shared/niveaux.js";
import { HORS_LIGNE } from "../src/shared/projets.js";
import { ouvrirVisibles } from "../src/main/visibles.js";

function preparer(t, visibilite) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const [textes, bases] = [join(racine, "textes"), join(racine, "bases")];
  const demandes = [];
  const reponses = { refus: undefined, acces: { journal: "note", contacts: "titre", idees: "note", ressources: "note" } };
  const locales = ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases, jeter: async (chemin) => renameSync(chemin, join(racine, "jetee.md")), lireVisibilite: () => visibilite });
  const envoyer = async (demande) => {
    demandes.push(demande);
    return reponses.refus;
  };
  const ouvrir = () => ouvrirVisibles({ bases, serveur: "ws://exemple", locales, lireAcces: () => reponses.acces, envoyer });
  const fichier = (nom) => join(textes, "Hors projets", `${nom}.md`);
  return { locales, demandes, reponses, ouvrir, lire: (nom) => readFileSync(fichier(nom), "utf8"), ecrire: (nom, texte) => writeFileSync(fichier(nom), texte) };
}
const creerIdee = (locales, titre, description = "Texte privé") => locales.creerIdee({ titre, etat: "À explorer", categorie: "Atelier", description, date: "2026-12-25" }).id;

test("une nouvelle note reçoit le niveau choisi dans le groupe, et rien pour « Aucun »", (t) => {
  const { locales, lire } = preparer(t, { idees: "titre", contacts: "titre", journal: "invisible", mandats: "note" });
  creerIdee(locales, "Balade");
  locales.creerContact({ genre: "Personne", prenom: "Jeanne", nom: "Côté", date: "2026-12-25" });
  locales.ouvrirJour("2026-12-25");
  locales.creerMandat({ nom: "Archives", date: "2026-12-25" });
  assert.match(lire("Idées/Balade"), /^visibilite: Métadonnées seulement$/m);
  assert.match(lire("Contacts/Jeanne Côté"), /^visibilite: Métadonnées seulement$/m);
  assert.doesNotMatch(lire("Journal/2026-12-25") + lire("Mandats/Archives"), /visibilite/, "un mandat de l'ordinateur n'est pas dans le groupe");
});

test("seules les notes visibles sont envoyées, une fois, et de nouveau quand elles changent", async (t) => {
  const { locales, demandes, ouvrir, lire, ecrire } = preparer(t);
  const [visible, invisible] = [creerIdee(locales, "Balade"), creerIdee(locales, "Secret")];
  ecrire("Idées/Balade", lire("Idées/Balade").replace("---\n", "---\nvisibilite: Métadonnées seulement\n"));
  await ouvrir().suivre([]);
  assert.equal(demandes.length, 1);
  assert.deepEqual([demandes[0].source, demandes[0].type, demandes[0].niveau, demandes[0].nom], [visible, "idees", "titre", "Balade"]);
  assert.doesNotMatch(demandes[0].texte, /privé/, "le texte ne quitte pas l'ordinateur");
  await ouvrir().suivre([visible]);
  assert.equal(demandes.length, 1, "rien n'a changé");
  ecrire("Idées/Balade", lire("Idées/Balade").replace("Texte privé", "Autre texte privé"));
  await ouvrir().suivre([visible]);
  assert.equal(demandes.length, 1, "un changement du texte ne concerne pas les autres membres");
  ecrire("Idées/Balade", lire("Idées/Balade").replace("Métadonnées seulement", "Lecture"));
  await ouvrir().suivre();
  assert.match(demandes.at(-1).texte, /Autre texte privé/);
  await ouvrir().suivre([]);
  assert.equal(demandes.length, 3, "une copie que le serveur n'a plus est envoyée de nouveau");
  assert.ok(demandes.every(({ source }) => source !== invisible));
});

test("une note invisible ou supprimée est retirée du serveur, et une note d'un autre ordinateur y reste", async (t) => {
  const { locales, demandes, ouvrir, lire, ecrire } = preparer(t, { idees: "note" });
  const [une, deux] = [creerIdee(locales, "Balade"), creerIdee(locales, "Lexique")];
  await ouvrir().suivre([]);
  demandes.length = 0;
  ecrire("Idées/Balade", lire("Idées/Balade").replace("visibilite: Lecture\n", ""));
  await locales.supprimer(deux);
  await ouvrir().suivre([une, deux, "autre-ordinateur"]);
  assert.deepEqual(demandes.toSorted((a, b) => a.source.localeCompare(b.source)), [une, deux].sort().map((source) => ({ source, niveau: "invisible" })));
  demandes.length = 0;
  await ouvrir().suivre(["autre-ordinateur"]);
  assert.equal(demandes.length, 0);
  await ouvrir().suivre([une]);
  assert.deepEqual(demandes, [{ source: une, niveau: "invisible" }], "une note invisible ne reste jamais sur le serveur, même si l'envoi n'est pas noté ici");
});

test("une note supprimée disparaît du serveur, et une note restaurée retrouve sa visibilité", async (t) => {
  const { locales, demandes, ouvrir, lire, ecrire } = preparer(t, { idees: "note" });
  const [visible, invisible] = [creerIdee(locales, "Balade"), creerIdee(locales, "Secret")];
  ecrire("Idées/Secret", lire("Idées/Secret").replace("visibilite: Lecture\n", ""));
  const visibles = ouvrir();
  await visibles.suivre([]);
  const [envoi] = demandes.splice(0);
  for (const id of [visible, invisible]) assert.equal(locales.supprimer(id), "");
  await visibles.suivre([visible]);
  assert.deepEqual(demandes.splice(0), [{ source: visible, niveau: "invisible" }], "le titre et le texte ne sont pas envoyés");
  for (const id of [visible, invisible]) locales.restaurer(id);
  await visibles.suivre([]);
  assert.deepEqual(demandes, [envoi], "la même note, au même niveau, et jamais l'invisible");
});

test("un échec est repris, et une coupure arrête l'envoi", async (t) => {
  const { locales, demandes, reponses, ouvrir } = preparer(t, { idees: "titre" });
  for (const titre of ["Balade", "Lexique"]) creerIdee(locales, titre);
  t.mock.method(console, "error", () => {});
  reponses.refus = HORS_LIGNE;
  const visibles = ouvrir();
  await visibles.suivre();
  assert.equal(demandes.length, 1);
  reponses.refus = "Demande incomplète";
  await visibles.suivre();
  assert.equal(demandes.length, 3, "le refus d'une note n'empêche pas l'envoi des autres");
  reponses.refus = undefined;
  await visibles.suivre();
  await visibles.suivre();
  assert.equal(demandes.length, 5);
});

test("un niveau inconnu ne rend jamais une note visible, et un contact ne montre pas son texte", () => {
  for (const ecrit of [undefined, "", "Publique", "note"]) assert.equal(lireNiveauNote("idees", ecrit), "invisible");
  for (const [type, ecrit, niveau] of [["idees", "lecture", "note"], ["idees", "Métadonnées seulement", "titre"], ["contacts", "Métadonnées seulement", "titre"]]) assert.equal(lireNiveauNote(type, ecrit), niveau);
  assert.equal(lireNiveauNote("contacts", "Écriture"), "ecriture");
  assert.equal(ecrireNiveau("contacts", "public"), null);
  assert.equal(ecrireNiveau("idees", "invisible"), null);
});

test("l'accès du groupe limite celui d'une note, et un accès plus ouvert attend la confirmation de l'auteur", async (t) => {
  const { locales, demandes, reponses, ouvrir, lire } = preparer(t, { idees: "titre" });
  creerIdee(locales, "Balade");
  reponses.acces = { idees: "note" };
  await ouvrir().suivre([]);
  assert.equal(demandes.at(-1).niveau, "titre", "le texte attend la confirmation");
  assert.deepEqual(["note", "titre", "invisible"].map((idees) => estAConfirmer("idees", "Métadonnées seulement", { idees })), [true, false, false]);
  assert.deepEqual([estAConfirmer("idees", undefined, { idees: "titre" }), estAConfirmer("idees", undefined, undefined)], [true, false]);
  const [{ source }] = demandes;
  reponses.acces = { idees: "invisible" };
  await ouvrir().suivre([source]);
  assert.deepEqual(demandes.at(-1), { source, niveau: "invisible" });
  assert.match(lire("Idées/Balade"), /Métadonnées seulement/, "la note ne change pas");
  demandes.length = 0;
  reponses.acces = undefined;
  await ouvrir().suivre([]);
  assert.equal(demandes.length, 0, "sans réglage connu, rien n'est envoyé");
});

test("le menu et la fenêtre nomment les mêmes champs", () => {
  assert.deepEqual([decrireNiveau("idees", "titre"), nommerContenu("idees", "titre")], ["Titre, type, état et mots-clés", "le titre, le type, l'état et les mots-clés"]);
  assert.equal(decrireNiveau("projets", "titre"), "Titre, responsable, participants, état, échéance, etc.");
  assert.deepEqual([decrireNiveau("contacts", "titre"), decrireNiveau("idees", "note"), decrireNiveau("idees", "invisible"), nommerContenu("idees", "note")], ["Nom, poste, organisation et courriel", "Consulter et commenter les notes", "Aucune note n'est visible", "cette note"]);
});

test("le serveur apprend la suppression et la restauration d'une note dont il a l'historique", async (t) => {
  const { locales, demandes, ouvrir, lire, ecrire } = preparer(t);
  const id = creerIdee(locales, "Balade");
  await ouvrir().suivre([], [{ id, estLisible: false }]);
  assert.deepEqual(demandes, [], "la note existe encore : rien à annoncer");
  await ouvrir().suivre([], [{ id, estLisible: false, estSupprimee: true }]);
  assert.deepEqual(demandes.map(({ source, niveau, supprimee }) => [source, niveau, supprimee]), [[id, "invisible", undefined]], "restaurée");
  ecrire("Idées/Balade", lire("Idées/Balade").replace("---\n", "---\nvisibilite: Lecture\n"));
  await ouvrir().suivre([], []);
  await locales.supprimer(id);
  await ouvrir().suivre([id], [{ id, estLisible: true }]);
  assert.deepEqual([demandes.at(-1).source, demandes.at(-1).niveau, demandes.at(-1).supprimee], [id, "invisible", true]);
  const nombre = demandes.length;
  await ouvrir().suivre([], [{ id, estLisible: false, estSupprimee: true }]);
  assert.equal(demandes.length, nombre, "le serveur le sait déjà");
});
