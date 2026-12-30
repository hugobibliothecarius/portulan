// Vérifie l'importation de OneNote : copies de sauvegarde, conversion en Markdown et suivi des pages à préparer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { ouvrirActivites } from "../src/main/activites.js";
import { ouvrirLocales } from "../src/main/locales.js";
import { listerCopies, listerDossiers, lireCopies, nommerSection } from "../src/main/onenote-copies.js";
import { ecrireMarkdown } from "../src/main/onenote-markdown.js";
import { situerRegistre } from "../src/server/fichiers-internes.js";
import { composerEspaces } from "../src/shared/espace.js";
import { decrirePage, preparerTexte, retenirPages } from "../src/shared/onenote-pages.js";
import { ouvrirOnenote } from "../src/main/onenote.js";

const EXEMPLE = join(import.meta.dirname, "exemples", "section.one"); // tiré des essais de onenote.rs
const DIRECT = (_, __, renommer) => renommer();

// contenu : { « carnet/section » : [{ cle, titre, texte }] }, à la place de vrais fichiers. ecrire(section, pages) : une nouvelle copie de sauvegarde.
function preparer(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const [textes, bases, dossier, corbeille] = ["textes", "bases", "copies", "corbeille"].map((nom) => join(racine, nom));
  mkdirSync(corbeille);
  mkdirSync(dossier);
  let moment = 1_800_000_000;
  function ecrire(section, pages) {
    const chemin = join(dossier, `${section}.one`);
    mkdirSync(dirname(chemin), { recursive: true });
    writeFileSync(chemin, JSON.stringify(pages.map((page) => ({ creation: "2026-12-03T15:00:00.000Z", modification: "2026-12-20T15:00:00.000Z", ...page }))));
    utimesSync(chemin, moment += 60, moment);
  }
  const lues = [];
  const lire = async (chemins, surSection) => { for (const chemin of chemins) { lues.push(chemin); surSection({ chemin, pages: JSON.parse(readFileSync(chemin, "utf8")) }); } };
  const ouvertes = new Set();
  function ouvrir(options) {
    const locales = ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases, jeter: async (chemin) => renameSync(chemin, join(corbeille, "note.md")) });
    const activites = ouvrirActivites({ bases });
    return { locales, activites, onenote: ouvrirOnenote({ bases, locales, activites, deplacer: DIRECT, lire, estOuverte: (id) => ouvertes.has(id), ...options }) };
  }
  return { textes, bases, dossier, ecrire, ouvrir, lues, ouvertes, lireFichier: (nom) => readFileSync(join(textes, "Hors projets", `${nom}.md`), "utf8") };
}
const titres = (onenote) => onenote.lister().map((page) => page.nom).sort();
const PISTE = { cle: "a", titre: "Parcours sonore", texte: "Idée du comité." };

test("une vraie section de OneNote est lue hors du processus principal", async () => {
  const recues = [];
  await lireCopies([EXEMPLE, "/absent.one"], (section) => recues.push(section));
  assert.equal(recues.length, 2, "un fichier illisible n'empêche pas de lire les autres");
  assert.ok(recues[0].pages.length > 0);
  for (const { cle, creation, texte } of recues[0].pages) {
    assert.ok(cle);
    assert.match(creation, /^\d{4}-\d\d-\d\dT/);
    assert.equal(typeof texte, "string");
  }
  assert.ok(recues[1].erreur);
});

test("le nom d'une section perd la date de la copie, et conserve une autre parenthèse", () => {
  const noms = { "Défis le 2026-12-27.one": "Défis", "De\u0301fis le 2026-12-27.one": "Défis", "Pistes On 2026-12-27.one": "Pistes", "Bilan le 27.one": "Bilan le 27", "Rencontres (27-12-2026).one": "Rencontres", "Rencontres (On 2026-12-27).one": "Rencontres", "Méthodes.one": "Méthodes", "Budget (2026).one": "Budget (2026)", "Entrevues (suite) (27.12.2026).one": "Entrevues (suite)" };
  for (const [fichier, nom] of Object.entries(noms)) assert.equal(nommerSection(fichier), nom);
});

test("la copie la plus récente de chaque section est retenue, sans la corbeille de OneNote", (t) => {
  const { dossier, ecrire } = preparer(t);
  ecrire("Archives/Pistes (01-12-2026)", []);
  ecrire("Archives/Pistes (27-12-2026)", []);
  ecrire("Archives/Groupe/Pistes (27-12-2026)", []);
  ecrire("Archives/OneNote_RecycleBin/Vieille", []);
  assert.deepEqual(listerCopies(dossier).map(({ section, carnet, chemin }) => [section, carnet, chemin.includes("27-12-2026")]).sort(), [["Archives / Groupe / Pistes", "Archives", true], ["Archives / Pistes", "Archives", true]]);
});

test("les dossiers habituels dépendent du système", () => {
  assert.ok(listerDossiers({ plateforme: "darwin", personnel: "/x" })[0].endsWith(join("OneNote", "15.0", "Backup")));
  assert.ok(listerDossiers({ plateforme: "darwin", personnel: "/x" }).some((dossier) => dossier.endsWith(join("15.0", "Sauvegarder"))), "OneNote pour Mac en français");
  assert.ok(listerDossiers({ plateforme: "win32", local: "/x" })[0].endsWith(join("OneNote", "16.0", "Backup")));
  assert.deepEqual(listerDossiers({ plateforme: "linux" }), []);
});

test("les images voisines donnent une seule mention, et les signes de Markdown sont protégés", () => {
  const bloc = (contenu, suite = {}) => ({ contenu: [contenu].flat(), enfants: [], ...suite });
  const encre = bloc({ type: "encre" });
  assert.equal(ecrireMarkdown({ blocs: [encre, encre, bloc({ type: "texte", texte: "1. Pas *une* liste" }), encre] }), "*Écriture manuscrite non importée*\n\n1\\. Pas \\*une\\* liste\n\n*Écriture manuscrite non importée*");
  assert.equal(ecrireMarkdown({ blocs: [bloc({ type: "texte", texte: "Un" }, { liste: "nombres", enfants: [bloc({ type: "texte", texte: "Sous" }, { liste: "puces" })] }), bloc({ type: "texte", texte: "Deux" }, { liste: "nombres" })] }), "1. Un\n   - Sous\n2. Deux");
});

test("une page change de domaine : ses propriétés suivent, et ses mots-clés demeurent", () => {
  const page = { date: "2026-12-03", titre: "Marie-Ève Côté Roy" };
  const idee = preparerTexte("---\ntags: carte\n---\n\nTexte\n", "Idées", page);
  assert.match(idee, /type: idée/);
  assert.match(idee, /tags: carte/);
  const contact = preparerTexte(idee, "Contacts", page);
  assert.match(contact, /prenom: Marie-Ève\nnom: Côté Roy/);
  assert.doesNotMatch(contact, /etat|idée/);
  assert.match(preparerTexte(contact, "Contacts", { ...page, genre: "Organisation" }), /type: organisation/);
  assert.match(preparerTexte(contact, "Projets", page), /^---\ntags: carte\n---\n\nTexte\n$/);
  assert.equal(preparerTexte(preparerTexte("Texte\n", "Journal", page), "Projets", page), "Texte\n");
});

test("une page attend la personne, et n'est dans aucune liste de notes avant son importation", async (t) => {
  const { dossier, ecrire, ouvrir, lireFichier } = preparer(t);
  ecrire("Archives/Pistes", [PISTE, { cle: "vide", titre: "", texte: "" }]);
  const { locales, onenote, activites } = ouvrir();
  await onenote.ajouter([dossier]);
  assert.deepEqual(titres(onenote), ["Aucun/Parcours sonore"], "une page vide n'est pas offerte");
  assert.deepEqual(locales.lister(), []);
  const [{ id }] = onenote.lister();
  assert.match(onenote.importer([id]).erreur, /espace/);
  assert.equal(onenote.attribuer([id], { domaine: "Idées" }), "");
  assert.match(onenote.attribuer([id], { domaine: "../x" }), /n'existe pas/);
  assert.equal(onenote.marquer([id], "carte", true), "");
  assert.deepEqual(onenote.importer([id]), { importees: [{ id, titre: "Parcours sonore" }], erreur: "" });
  assert.deepEqual([locales.lister().map((note) => [note.id, note.nom, note.motsCles]), onenote.lister()], [[[id, "Idées/Parcours sonore", ["carte"]]], []]);
  assert.match(lireFichier("Idées/Parcours sonore"), /creation: 2026-12-03[\s\S]*\n\nIdée du comité\.\n$/);
  assert.deepEqual(activites.lire().map(({ action }) => action), ["importees", "preparees"]);
  assert.deepEqual(ouvrir().onenote.lister(), [], "le registre est conservé");
});

test("les prochaines pages d'une section ont le dernier domaine choisi pour elle", async (t) => {
  const { dossier, ecrire, ouvrir } = preparer(t);
  ecrire("Archives/Pistes", [PISTE]);
  const { onenote } = ouvrir();
  await onenote.ajouter([dossier]);
  onenote.attribuer([onenote.lister()[0].id], { domaine: "Idées" });
  await onenote.ajouter([dossier]);
  assert.equal(onenote.lister().length, 1, "une page inchangée n'est pas ajoutée une seconde fois");
  ecrire("Archives/Pistes", [PISTE, { cle: "b", titre: "Carte du marché", texte: "x" }]);
  await onenote.ajouter([dossier]);
  assert.deepEqual(titres(onenote), ["Idées/Carte du marché", "Idées/Parcours sonore"]);
});

test("une page va dans un espace que le groupe a ajouté, avec son nom pour type", async (t) => {
  const { dossier, ecrire, ouvrir } = preparer(t);
  const cle = "espace-0a1b2c3d";
  ecrire("Archives/Pistes", [PISTE]);
  const { locales, onenote } = ouvrir({ lireEspaces: () => composerEspaces({ espaces: [{ cle, nom: "Procédures" }, { cle: "idees", retire: true }] }) });
  await onenote.ajouter([dossier]);
  const [{ id }] = onenote.lister();
  assert.match(onenote.attribuer([id], { domaine: "Idées" }), /n'existe pas/, "un espace supprimé");
  assert.equal(onenote.attribuer([id], { domaine: cle }), "");
  assert.deepEqual(onenote.importer([id]).importees, [{ id, titre: "Parcours sonore" }]);
  assert.equal(locales.lireNom(id), `${cle}/Parcours sonore`);
  assert.match(locales.lireTexte(id), /^type: Procédures\ncreation: "?2026-12-03"?$/m);
});

test("une page retirée ou déjà importée revient dans la liste si la personne choisit de nouveau son fichier", async (t) => {
  const { dossier, ecrire, ouvrir } = preparer(t);
  ecrire("Archives/Pistes", [PISTE, { cle: "b", titre: "Carte", texte: "x" }]);
  const { locales, onenote, activites } = ouvrir();
  assert.deepEqual(await onenote.ajouter([dossier]), { nombre: 2, total: 2, erreur: "" });
  const [a, b] = ["Parcours sonore", "Carte"].map((titre) => onenote.lister().find(({ nom }) => nom.endsWith(titre)).id);
  onenote.attribuer([a, b], { domaine: "Idées" });
  onenote.importer([a]);
  locales.ecrireTexte(b, locales.lireTexte(b).replace("x", "préparée"));
  onenote.retirer([b], true);
  assert.deepEqual(onenote.lister(), []);
  assert.deepEqual(await onenote.ajouter([dossier]), { nombre: 2, total: 2, erreur: "" });
  assert.deepEqual(onenote.lister().map(({ nom, estDejaImportee }) => [nom, estDejaImportee]).sort(), [["Idées/Carte", false], ["Idées/Parcours sonore", true]]);
  assert.match(locales.lireTexte(b), /préparée/, "le travail fait avant le retrait est conservé");
  assert.deepEqual(await onenote.ajouter([dossier]), { nombre: 0, total: 2, erreur: "" }, "les pages sont déjà dans la liste");
  assert.equal(onenote.lister().length, 2);
  const nouvelle = onenote.lister().find(({ estDejaImportee }) => estDejaImportee).id;
  assert.deepEqual(onenote.importer([nouvelle]).importees.map(({ id }) => id), [a], "la note intacte est mise à jour, sans doublon");
  assert.equal(locales.lister().length, 1);
  assert.equal(activites.lire().filter(({ action }) => action === "preparees").length, 2);
});

test("une ancienne copie ne remplace pas la note importée d'une copie plus récente", async (t) => {
  const { dossier, ecrire, ouvrir } = preparer(t);
  ecrire("A/B", [{ ...PISTE, texte: "Récent." }]);
  const { locales, onenote } = ouvrir();
  await onenote.ajouter([dossier]);
  const [{ id }] = onenote.lister();
  onenote.attribuer([id], { domaine: "Idées" });
  onenote.importer([id]);
  ecrire("A/B", [{ ...PISTE, texte: "Ancien.", modification: "2026-12-04T15:00:00.000Z" }]);
  await onenote.ajouter([dossier]);
  onenote.importer(onenote.lister().map((page) => page.id));
  assert.match(locales.lireTexte(id), /Récent/);
  assert.deepEqual(locales.lister().map(({ nom }) => nom).sort(), ["Idées/Parcours sonore", "Idées/Parcours sonore 2026-12-04"]);
});

test("une page modifiée ici, ou affichée, n'est jamais remplacée. Sa nouvelle version revient après l'importation", async (t) => {
  const { dossier, ecrire, ouvrir, ouvertes } = preparer(t);
  ecrire("Archives/Pistes", [PISTE, { cle: "b", titre: "Carte", texte: "Avant" }]);
  const { locales, onenote } = ouvrir();
  await onenote.ajouter([dossier]);
  onenote.attribuer(onenote.lister().map(({ id }) => id), { domaine: "Idées" });
  const [a, b] = ["Parcours sonore", "Carte"].map((titre) => onenote.lister().find(({ nom }) => nom.endsWith(titre)).id);
  locales.ecrireTexte(a, locales.lireTexte(a).replace("comité", "groupe"));
  ouvertes.add(b);
  ecrire("Archives/Pistes", [{ ...PISTE, texte: "Suite." }, { cle: "b", titre: "Carte", texte: "Après" }]);
  await onenote.ajouter([dossier]);
  assert.match(locales.lireTexte(a), /Idée du groupe/);
  assert.match(locales.lireTexte(b), /Avant/);
  onenote.importer([a, b]);
  await onenote.ajouter([dossier]);
  assert.deepEqual(titres(onenote), ["Idées/Carte", "Idées/Parcours sonore"]);
  onenote.importer(onenote.lister().map(({ id }) => id));
  assert.match(locales.lireTexte(a), /Idée du groupe/, "la note modifiée demeure");
  assert.match(locales.lireTexte(b), /Après/, "la note intacte reçoit le nouveau texte");
  assert.deepEqual(locales.lister().map(({ nom }) => nom).sort(), ["Idées/Carte", "Idées/Parcours sonore", "Idées/Parcours sonore 2026-12-20"]);
});

test("une page d'une section renommée est à préparer une seule fois, dans sa version récente", async (t) => {
  const { dossier, ecrire, ouvrir } = preparer(t);
  ecrire("Archives/Pistes le 2026-12-27", [{ ...PISTE, texte: "Version récente.", modification: "2026-12-21T15:00:00.000Z" }]);
  ecrire("Archives/Nouvelle section 1 le 2026-12-27", [PISTE]); // l'ordre des fichiers ne compte pas
  const { onenote, locales } = ouvrir();
  await onenote.ajouter([dossier]);
  const [page, ...autres] = onenote.lister();
  assert.equal(autres.length, 0);
  assert.equal(page.section, "Archives / Pistes");
  assert.match(locales.lireTexte(page.id), /Version récente/);
  ecrire("Archives/Parcours le 2026-12-28", [{ ...PISTE, texte: "Version récente.", modification: "2026-12-21T15:00:00.000Z" }]);
  await onenote.ajouter([dossier]);
  assert.deepEqual(onenote.lister().map(({ section }) => section), ["Archives / Parcours"]);
});

test("une page mise à jour reprend les propriétés et la visibilité de sa note", async (t) => {
  const { dossier, ecrire, ouvrir } = preparer(t);
  ecrire("Archives/Pistes", [PISTE]);
  const { locales, onenote } = ouvrir();
  await onenote.ajouter([dossier]);
  onenote.attribuer(onenote.lister().map(({ id }) => id), { domaine: "Ressources" });
  const [{ id }] = onenote.lister();
  onenote.importer([id]);
  locales.ecrireTexte(id, locales.lireTexte(id).replace("---\n", "---\ntags: carte\nvisibilite: titre\n"));
  ecrire("Archives/Pistes", [{ ...PISTE, titre: "Parcours", texte: "Suite." }]);
  await onenote.ajouter([dossier]);
  const [page] = onenote.lister();
  assert.deepEqual([page.nom, page.motsCles, page.estDejaImportee], ["Ressources/Parcours", ["carte"], true]);
  assert.deepEqual(onenote.importer([page.id]).importees.map((note) => note.id), [id]);
  assert.match(locales.lireTexte(id), /visibilite: titre[\s\S]*Suite\./);
  assert.equal(locales.suivreFusions(page.id), id);
});

test("un projet ou un mandat du groupe passe par son formulaire, puis quitte la liste", async (t) => {
  const { textes, dossier, ecrire, ouvrir } = preparer(t);
  ecrire("Archives/Dossiers", [PISTE]);
  const { locales, onenote } = ouvrir();
  await onenote.ajouter([dossier]);
  onenote.attribuer(onenote.lister().map(({ id }) => id), { domaine: "Projets" });
  const [{ id }] = onenote.lister();
  assert.match(onenote.importer([id], (domaine) => domaine === "Projets").erreur, /formulaire/);
  assert.deepEqual(onenote.lirePage(id), { corps: "Idée du comité.", motsCles: [] });
  assert.equal(await onenote.terminerPartage(id, { projet: "abc", titre: "Parcours sonore" }), "");
  assert.deepEqual(onenote.lister(), []);
  assert.equal(existsSync(join(textes, "Hors projets/Importation/Projets/Parcours sonore.md")), false);
  assert.equal(locales.trouverPartage(id).projet, "abc");
});

test("deux pages du même titre, un titre refusé ou trop long et une page sans titre ont chacune un fichier", async (t) => {
  const { dossier, ecrire, ouvrir } = preparer(t);
  ecrire("A/B", [PISTE, { ...PISTE, cle: "b" }, { cle: "c", titre: "Coût : 50 % / 2 ?", texte: "x" }, { cle: "d", titre: "é".repeat(300), texte: "x" }, { cle: "e", titre: "", texte: "x" }, { cle: "f", titre: "..", texte: "x" }]);
  const { onenote } = ouvrir();
  await onenote.ajouter([dossier]);
  const noms = titres(onenote);
  assert.equal(noms.length, 6);
  assert.ok(["Aucun/Parcours sonore", "Aucun/Parcours sonore 2", "Aucun/Coût 50 % 2", "Aucun/Page sans titre", "Aucun/Page sans titre 2"].every((nom) => noms.includes(nom)), noms.join());
  const pages = onenote.lister().map(decrirePage);
  assert.equal(retenirPages(pages, 'section:A état:"À remplir"').length, 6);
  assert.equal(retenirPages(pages, "domaine:Aucun parcours").length, 2);
});

test("un titre se modifie pendant la préparation", async (t) => {
  const { dossier, ecrire, ouvrir } = preparer(t);
  ecrire("A/B", [PISTE, { cle: "b", titre: "Carte", texte: "x" }]);
  const { locales, onenote } = ouvrir();
  await onenote.ajouter([dossier]);
  onenote.attribuer(onenote.lister().map(({ id }) => id), { domaine: "Contacts", genre: "Personne" });
  const { id } = onenote.lister().find(({ nom }) => nom.endsWith("Carte"));
  assert.deepEqual(decrirePage(onenote.lister().find((page) => page.id === id)).manques, ["Nom"]);
  assert.match(locales.renommer(id, "Parcours sonore", (_, renommer) => renommer()), /déjà ce nom/);
  assert.equal(locales.renommer(id, "Jeanne Côté", (_, renommer) => renommer()), "");
  assert.equal(locales.inscrireNom(id, { prenom: "Jeanne", nom: "Côté" }), "");
  assert.deepEqual(onenote.importer([id]).importees, [{ id, titre: "Jeanne Côté" }]);
});

test("des fichiers choisis un à un sont lus, et leurs pages demeurent les mêmes dans le dossier de OneNote", async (t) => {
  const { dossier, ecrire, ouvrir, lues } = preparer(t);
  ecrire("A/Pistes (le 2026-12-27)", [PISTE]);
  ecrire("A/Défis (le 2026-12-27)", [{ ...PISTE, cle: "b", titre: "Second parcours" }]);
  const { onenote } = ouvrir();
  const pistes = join(dossier, "A", "Pistes (le 2026-12-27).one");
  assert.deepEqual(await onenote.ajouter([pistes]), { nombre: 1, total: 1, erreur: "" });
  assert.deepEqual(lues, [pistes]);
  assert.deepEqual(onenote.lister().map(({ section }) => section), ["Pistes"]);
  const { id } = onenote.lister()[0];
  assert.deepEqual(await onenote.ajouter([dossier]), { nombre: 1, total: 2, erreur: "" });
  assert.deepEqual(onenote.lister().map(({ section }) => section).sort(), ["A / Défis", "A / Pistes"]);
  assert.ok(onenote.lister().some((page) => page.id === id), "la page n'est pas ajoutée une seconde fois");
});

test("rien n'est lu sans une demande, même si une version antérieure a conservé un emplacement", async (t) => {
  const { bases, dossier, ecrire, ouvrir, lues } = preparer(t);
  ecrire("A/B", [PISTE]);
  const avant = ouvrir();
  await avant.onenote.ajouter([dossier]);
  const registre = situerRegistre(bases, "onenote");
  writeFileSync(registre, JSON.stringify({ ...JSON.parse(readFileSync(registre, "utf8")), dossier, precedent: { dossier }, copies: {}, sections: ["A / B"] }));
  avant.activites.signaler("importation", [{ raison: "L'appareil n'a pas donné accès au dossier.", elements: [] }]);
  ecrire("A/B", [PISTE, { cle: "b", titre: "Carte", texte: "x" }]);
  const { onenote, activites } = ouvrir();
  assert.equal(lues.length, 1);
  assert.equal(onenote.lister().length, 1, "la page à préparer demeure");
  assert.equal(activites.lire()[0].action, "resolue", "l'erreur de l'ancienne lecture n'est plus à résoudre");
  await onenote.ajouter([dossier]);
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(registre, "utf8"))).sort(), ["domaines", "pages"]);
});

test("une page importée, puis supprimée des notes, revient sans la mention « Déjà importée »", async (t) => {
  const { dossier, ecrire, ouvrir } = preparer(t);
  ecrire("A/B", [PISTE]);
  const { locales, onenote } = ouvrir();
  await onenote.ajouter([dossier]);
  const [{ id }] = onenote.lister();
  onenote.attribuer([id], { domaine: "Idées" });
  onenote.importer([id]);
  await locales.supprimer(id);
  assert.equal((await onenote.ajouter([dossier])).nombre, 1);
  assert.deepEqual(onenote.lister().map(({ nom, estDejaImportee }) => [nom, estDejaImportee]), [["Idées/Parcours sonore", false]]);
});

test("un emplacement absent ou vide et une section illisible sont annoncés à la personne", async (t) => {
  const { bases, dossier, ecrire, ouvrir } = preparer(t);
  const { onenote, locales, activites } = ouvrir();
  assert.match((await onenote.ajouter([join(dossier, "absent")])).erreur, /introuvable/);
  assert.match((await onenote.ajouter([dossier])).erreur, /Aucun fichier/);
  assert.deepEqual(activites.lire(), [], "l'erreur est affichée dès le choix, sans autre trace");
  ecrire("A/B", [PISTE]);
  const refusee = ouvrirOnenote({ bases, locales, activites, deplacer: DIRECT, lire: async ([chemin], surSection) => surSection({ chemin, erreur: "x" }) });
  assert.deepEqual(await refusee.ajouter([dossier]), { nombre: 0, total: 0, erreur: "Section illisible : A / B." });
});
