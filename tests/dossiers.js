import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync, utimesSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { test } from "node:test";
import * as Y from "yjs";
import { ouvrirDossiers } from "../src/server/dossiers.js";
import { relierFichier } from "../src/main/fichier.js";
import { situerRegistre, situerVersion } from "../src/server/fichiers-internes.js";
import { ouvrirFichiers } from "../src/main/fichiers.js";
import { traduireLiens } from "../src/shared/liens-dossiers.js";
import { choisirLibre, classerJour, nommerDossier } from "../src/shared/noms-dossiers.js";
import { ouvrirNoms } from "../src/main/noms.js";

const projet = (id, nom, notes = [], autres = {}) => ({ id, nom, notes: notes.map((note, rang) => ({ id: `${id}-${rang}`, nom: note })), ...autres });
const AUJOURDHUI = new Date().toLocaleDateString("sv-SE");
const LISTE = {
  nom: "Alice Martin",
  projets: [projet("guide", "Guide de transcription", ["Protocole"]), projet("cartes", "Cartes : 1900-1950", ["Inventaire"])],
  mandats: [projet("orale", "Histoire orale", [], { sorte: "mandat" })],
  espaceEquipe: projet("equipe", "Équipe", ["Rencontre"], { sorte: "equipe" }),
  notesPartagees: [projet("p1", "Note partagée", ["Idées/Carte sonore"], { sorte: "partagee", responsable: "Benoît Roy" })],
  espacesVisibles: [projet("v1", "Notes visibles", ["Idées/Balado", "Journal/Visite"], { sorte: "visibles", responsable: "Benoît Roy" })],
};

// Arborescence de test : { textes, bases, ecrire, lire, lister, ouvrir }.
function preparer(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true, force: true }));
  const [textes, bases] = [join(racine, "Portulan", "Archives"), join(racine, "bases")];
  mkdirSync(textes, { recursive: true });
  mkdirSync(bases);
  const ecrire = (chemin, texte) => {
    mkdirSync(dirname(join(textes, chemin)), { recursive: true });
    writeFileSync(join(textes, chemin), texte);
  };
  const lister = () => readdirSync(textes, { recursive: true, withFileTypes: true }).filter((element) => element.isFile()).map(({ parentPath, name }) => relative(textes, join(parentPath, name))).sort();
  return { textes, bases, ecrire, lister, lire: (chemin) => readFileSync(join(textes, chemin), "utf8"), ouvrir: (liste = LISTE) => ouvrirDossiers({ textes, bases, liste }) };
}

test("chaque note va dans le dossier de son domaine, avec le vrai nom de son projet", (t) => {
  const dossiers = preparer(t).ouvrir();
  const attendus = {
    "guide/Protocole": "Projets/Guide de transcription/Protocole",
    "cartes/Inventaire": "Projets/Cartes - 1900-1950/Inventaire",
    "orale/Histoire orale": "Mandats/Histoire orale/Histoire orale",
    "equipe/Rencontre": "Rencontre",
    "p1/Idées/Carte sonore": "Idées/Carte sonore/Carte sonore",
    "v1/Idées/Balado": "Idées/Balado/Balado",
    "v1/Journal/Visite": `${classerJour(AUJOURDHUI)}/Visite`,
    "Hors projets/Journal/2027-01-08": "Journal/2027/2027-01/2027-01-08",
    "Hors projets/Ressources": "Ressources/Ressources",
    "Hors projets/Mandats/Formation": "Mandats/Formation/Formation",
    "guide/rencontres/Janvier": "Projets/Guide de transcription/rencontres/Janvier",
  };
  for (const [note, attendu] of Object.entries(attendus)) assert.equal(dossiers.nommer(note), attendu);
  assert.equal(dossiers.lireNom("cartes"), "Cartes - 1900-1950");
});

test("deux projets du même nom ont deux dossiers, qui ne s'échangent pas", (t) => {
  const { ouvrir } = preparer(t);
  const [a, b] = [projet("a", "Balado"), projet("b", "balado")];
  assert.equal(ouvrir({ projets: [a, b] }).nommer("b/x"), "Projets/balado (2)/x");
  const suivant = ouvrir();
  suivant.suivre({ projets: [b, a] });
  assert.equal(suivant.nommer("a/x"), "Projets/Balado/x");
  assert.equal(suivant.nommer("b/x"), "Projets/balado (2)/x");
});

test("les noms de dossier refusés sont corrigés, et un nom pris reçoit un numéro", () => {
  assert.equal(nommerDossier("Plan : 2027/2028"), "Plan - 2027-2028");
  assert.equal(nommerDossier(" . "), "Sans titre");
  assert.equal(nommerDossier("CON"), "Sans titre CON");
  assert.equal(choisirLibre("Plan", (nom) => ["plan", "plan (2)"].includes(nom)), "Plan (3)");
});

const LIENS = `---
lien: '[Guide](../guide/Guide%20de%20transcription.md)'
---
[Protocole](Protocole.md), [cartes](../cartes/Inventaire.md#section), [idée](../Hors%20projets/Id%C3%A9es/Balado.md)
[angle](<../cartes/Inventaire des cartes.md>), [Web](https://exemple.org/a.md), [[Protocole]], [ailleurs](../../../x.md)
[sans accès](../secret/Note.md), [soi](../guide/Protocole.md)

\`\`\`
[exemple](../cartes/Inventaire.md)
\`\`\`
`;

test("les liens du fichier mènent aux dossiers, et le texte partagé ne change pas", (t) => {
  const { ouvrir, lire } = preparer(t);
  const dossiers = ouvrir();
  dossiers.ecrire("guide/Protocole", LIENS);
  const brut = lire("Projets/Guide de transcription/Protocole.md");
  assert.match(brut, /'\[Guide\]\(Guide%20de%20transcription\.md\)'/);
  assert.match(brut, /\[Protocole\]\(Protocole\.md\), \[cartes\]\(\.\.\/Cartes%20-%201900-1950\/Inventaire\.md#section\), \[idée\]\(\.\.\/\.\.\/Id%C3%A9es\/Balado\/Balado\.md\)/);
  assert.match(brut, /\[angle\]\(<\.\.\/Cartes%20-%201900-1950\/Inventaire des cartes\.md>\)/);
  assert.match(brut, /\[sans accès\]\(\.\.\/\.\.\/Sans%20acc%C3%A8s\/secret\/Note\.md\), \[soi\]\(Protocole\.md\)/);
  assert.match(brut, /```\n\[exemple\]\(\.\.\/cartes\/Inventaire\.md\)/);
  assert.equal(dossiers.lire("guide/Protocole", LIENS), LIENS);
  const relu = dossiers.lire("guide/Protocole"); // sans version connue, seul un lien vers le projet de la note est écrit plus court
  assert.equal(relu, LIENS.replaceAll("../guide/", ""));
});

test("un lien écrit dans un autre éditeur désigne la même note dans Portulan", (t) => {
  const { ouvrir, ecrire } = preparer(t);
  const dossiers = ouvrir();
  dossiers.ecrire("v1/Idées/Balado", "Texte");
  ecrire("Journal/Jour.md", "[a](../Projets/Guide%20de%20transcription/Protocole.md) [b](../Mandats/Histoire%20orale/Histoire%20orale.md) [c](../Idées/Balado/Balado.md)");
  assert.deepEqual(dossiers.lister("Journal"), ["Journal/Jour"]);
  assert.equal(dossiers.lire("Hors projets/Journal/Jour"), "[a](../../guide/Protocole.md) [b](../../orale/Histoire%20orale.md) [c](../../v1/Id%C3%A9es/Balado.md)");
});

test("un projet qui change de nom change de dossier, et les liens des autres notes le suivent", (t) => {
  const { textes, ouvrir, lire, lister } = preparer(t);
  const dossiers = ouvrir();
  dossiers.ecrire("cartes/Inventaire", "Texte");
  dossiers.ecrire("guide/Protocole", "[cartes](../cartes/Inventaire.md)");
  const date = new Date("2026-01-02T03:04:05Z");
  utimesSync(join(textes, "Projets/Guide de transcription/Protocole.md"), date, date);
  const renommee = { ...LISTE, projets: [LISTE.projets[0], { ...LISTE.projets[1], nom: "Atlas de l'île" }] };
  let suspensions = 0;
  dossiers.suivre(renommee, (action) => { suspensions += 1; action(); });
  dossiers.suivre(renommee, () => assert.fail("aucun changement"));
  assert.equal(suspensions, 1);
  assert.deepEqual(lister(), ["Projets/Atlas de l'île/Inventaire.md", "Projets/Guide de transcription/Protocole.md"]);
  assert.equal(lire("Projets/Guide de transcription/Protocole.md"), "[cartes](../Atlas%20de%20l%27%C3%AEle/Inventaire.md)");
  assert.equal(statSync(join(textes, "Projets/Guide de transcription/Protocole.md")).mtime.toISOString(), date.toISOString());
  assert.equal(dossiers.lire("guide/Protocole"), "[cartes](../cartes/Inventaire.md)");
  assert.equal(ouvrir().nommer("cartes/Inventaire"), "Projets/Atlas de l'île/Inventaire");
  // Un ancien lien, écrit par un autre éditeur, est encore compris.
  writeFileSync(join(textes, "Projets/Guide de transcription/Protocole.md"), "[cartes](../Cartes%20-%201900-1950/Inventaire.md)");
  assert.equal(dossiers.lire("guide/Protocole"), "[cartes](../cartes/Inventaire.md)");
});

test("une note ouverte suit le nouveau dossier de son projet, et reçoit encore les modifications externes", async (t) => {
  const { textes, bases, ouvrir, lire } = preparer(t);
  const dossiers = ouvrir();
  const recues = [];
  const fichiers = ouvrirFichiers((note, surModification) => relierFichier(dossiers.acceder(note), situerVersion(bases, note), surModification));
  t.after(() => fichiers.detacher(1));
  const document = new Y.Doc();
  document.getText("contenu").insert(0, "Avant [c](../cartes/Inventaire.md)");
  fichiers.relier("n", "guide/Protocole", 1, (resultat) => recues.push(resultat));
  fichiers.ouvrir("n", 1, true, Y.encodeStateAsUpdate(document));
  fichiers.ecrire("n", 1, document.getText("contenu").toString(), Y.encodeStateAsUpdate(document));
  dossiers.suivre({ ...LISTE, projets: [{ ...LISTE.projets[0], nom: "Règles" }, { ...LISTE.projets[1], nom: "Atlas" }] }, fichiers.suspendre);
  assert.equal(recues.length, 0);
  assert.equal(lire("Projets/Règles/Protocole.md"), "Avant [c](../Atlas/Inventaire.md)");
  writeFileSync(join(textes, "Projets/Règles/Protocole.md"), "Après [c](../Atlas/Inventaire.md)");
  await new Promise((resoudre) => setTimeout(resoudre, 600));
  assert.equal(recues.length, 1);
  Y.applyUpdate(document, recues[0].etat);
  assert.equal(document.getText("contenu").toString(), "Après [c](../cartes/Inventaire.md)");
  assert.equal(existsSync(join(textes, "Projets/Guide de transcription")), false);
});

test("un projet créé pendant que l'application est ouverte reçoit ensuite son nom", (t) => {
  const { ouvrir, lister } = preparer(t);
  const dossiers = ouvrir({});
  dossiers.ecrire("p1/Idées/Carte sonore", "Texte");
  dossiers.ecrire("orale/Histoire orale", "Texte");
  assert.deepEqual(lister(), ["Projets/orale/Histoire orale.md", "Projets/p1/Idées/Carte sonore.md"]);
  dossiers.suivre(LISTE);
  assert.deepEqual(lister(), ["Idées/Carte sonore/Carte sonore.md", "Mandats/Histoire orale/Histoire orale.md"]);
  assert.equal(dossiers.lire("p1/Idées/Carte sonore"), "Texte");
});

test("une note supprimée, restaurée ou renommée conserve ses liens et sa date", (t) => {
  const { textes, bases, ouvrir, lire } = preparer(t);
  const dossiers = ouvrir();
  const texte = "[c](../../cartes/Inventaire.md)";
  dossiers.ecrire("Hors projets/Idées/Plan", texte);
  const ailleurs = join(bases, "Plan.md");
  dossiers.sortir("Hors projets/Idées/Plan", ailleurs);
  assert.equal(readFileSync(ailleurs, "utf8"), texte);
  assert.equal(existsSync(join(textes, "Idées/Plan")), false);
  dossiers.entrer(ailleurs, "Hors projets/Idées/Plan");
  assert.equal(lire("Idées/Plan/Plan.md"), "[c](../../Projets/Cartes%20-%201900-1950/Inventaire.md)");
  const noms = ouvrirNoms(dossiers, bases, "ws://a");
  dossiers.ecrire("guide/Protocole", "Texte");
  noms.suivre("n", "guide/Protocole");
  noms.suivre("n", "guide/Règles");
  assert.equal(lire("Projets/Guide de transcription/Règles.md"), "Texte");
  assert.equal(existsSync(join(textes, "Projets/Guide de transcription/Protocole.md")), false);
});

test("les dossiers d'un projet retiré disparaissent s'ils sont vides", (t) => {
  const { textes, ouvrir } = preparer(t);
  const dossiers = ouvrir();
  mkdirSync(join(textes, "Projets/Guide de transcription"), { recursive: true });
  dossiers.ecrire("cartes/Copie", "Texte");
  dossiers.retirer("guide");
  dossiers.retirer("cartes");
  assert.equal(existsSync(join(textes, "Projets/Guide de transcription")), false);
  assert.equal(dossiers.lire("cartes/Copie"), "Texte");
});

test("un texte sans lien à traduire demeure intact", () => {
  const texte = "Texte [a](b.md) et ![image](images/a.png) [c](../cartes/plan.pdf)\r\n";
  assert.equal(traduireLiens(texte, { avant: ["guide"], apres: ["Projets", "Guide"], convertir: ([, ...reste]) => ["Projets", "Guide", ...reste] }), texte);
});


test("la note principale du groupe a le nom du groupe, et une note du même titre reçoit un numéro", (t) => {
  const { bases, textes, lister, lire, ouvrir } = preparer(t);
  let dossiers = ouvrir();
  dossiers.ecrire("equipe/Équipe", "Principale");
  dossiers.ecrire("equipe/Rencontre", "Rencontre [r](Ressources.md)");
  dossiers.ecrire("equipe/Ressources", "Du groupe");
  dossiers.ecrire("Hors projets/Ressources", "Adresses");
  dossiers.ecrire("Hors projets/Ressources/Ressources", "Titre réservé");
  assert.deepEqual(lister(), ["Archives.md", "Rencontre.md", "Ressources.md", "Ressources/Ressources (2).md", "Ressources/Ressources.md"]);
  assert.equal(lire("Ressources/Ressources.md"), "Adresses");
  dossiers.ecrire("equipe/Archives", "Autre note [r](Ressources.md)");
  assert.equal(lire("Archives (2).md"), "Autre note [r](Ressources.md)");
  dossiers.ecrire("guide/Protocole", "[a](../equipe/Archives.md)");
  assert.equal(lire("Projets/Guide de transcription/Protocole.md"), "[a](../../Archives%20%282%29.md)");
  assert.equal(dossiers.lire("guide/Protocole"), "[a](../equipe/Archives.md)");
  // Le groupe a un nouveau nom.
  const nouveau = join(dirname(textes), "Fonds sonores");
  renameSync(textes, nouveau);
  dossiers = ouvrirDossiers({ textes: nouveau, bases, liste: LISTE });
  assert.equal(readFileSync(join(nouveau, "Fonds sonores.md"), "utf8"), "Principale");
  assert.deepEqual([dossiers.lire("equipe/Équipe"), dossiers.lire("equipe/Archives")], ["Principale", "Autre note [r](Ressources.md)"]);
});

test("une note de Journal suit sa date, avec ses liens, même ouverte", (t) => {
  const { bases, ouvrir, lire, lister } = preparer(t);
  const dossiers = ouvrir();
  const note = "Hors projets/Journal/Rencontre";
  dossiers.ecrire(note, "---\ndate: 2026-11-03\n---\n[p](../../guide/Protocole.md)");
  dossiers.ecrire("guide/Protocole", "[r](../Hors%20projets/Journal/Rencontre.md)");
  assert.equal(lire("Projets/Guide de transcription/Protocole.md"), "[r](../../Journal/2026/2026-11/Rencontre.md)");
  const fichiers = ouvrirFichiers((autre, surModification) => relierFichier(dossiers.acceder(autre), situerVersion(bases, autre), surModification));
  t.after(() => fichiers.detacher(1));
  const document = new Y.Doc();
  const texte = document.getText("contenu");
  texte.insert(0, "---\ndate: 2026-11-03\n---\n[p](../../guide/Protocole.md)");
  fichiers.relier("n", note, 1, () => assert.fail("aucune modification externe"));
  fichiers.ouvrir("n", 1, true, Y.encodeStateAsUpdate(document));
  texte.delete(10, 10);
  texte.insert(10, "2025-02-01");
  fichiers.ecrire("n", 1, texte.toString(), Y.encodeStateAsUpdate(document));
  dossiers.suivre(LISTE, fichiers.suspendre);
  assert.deepEqual(lister(), ["Journal/2025/2025-02/Rencontre.md", "Projets/Guide de transcription/Protocole.md"]);
  assert.match(lire("Journal/2025/2025-02/Rencontre.md"), /\[p\]\(\.\.\/\.\.\/\.\.\/Projets\/Guide%20de%20transcription\/Protocole\.md\)/);
  assert.equal(lire("Projets/Guide de transcription/Protocole.md"), "[r](../../Journal/2025/2025-02/Rencontre.md)");
  assert.equal(dossiers.lire("guide/Protocole"), "[r](../Hors%20projets/Journal/Rencontre.md)");
});

test("deux notes du même titre ont deux fichiers, et un fichier ajouté par un autre logiciel est une note de la personne", (t) => {
  const { ouvrir, ecrire, lire, lister } = preparer(t);
  const dossiers = ouvrir();
  dossiers.ecrire("Hors projets/Idées/Balado", "La mienne");
  dossiers.ecrire("v1/Idées/Balado", "De Benoît");
  dossiers.ecrire("orale/Histoire orale", "Du groupe");
  dossiers.ecrire("Hors projets/Mandats/Histoire orale", "Le mien");
  ecrire("Mandats/Formation.md", "Ajouté");
  ecrire("Journal/2026/2026-12/Jour.md", "Ajouté");
  assert.deepEqual(lister(), ["Idées/Balado (2)/Balado.md", "Idées/Balado/Balado.md", "Journal/2026/2026-12/Jour.md", "Mandats/Formation.md", "Mandats/Histoire orale (2)/Histoire orale.md", "Mandats/Histoire orale/Histoire orale.md"]);
  assert.deepEqual([dossiers.lister("Idées"), dossiers.lister("Mandats").sort(), dossiers.lister("Journal")], [["Idées/Balado"], ["Mandats/Formation", "Mandats/Histoire orale"], ["Journal/Jour"]]);
  assert.equal(lire("Idées/Balado (2)/Balado.md"), "De Benoît");
  assert.equal(ouvrir().lire("v1/Idées/Balado"), "De Benoît");
  dossiers.deplacer("Hors projets/Mandats/Histoire orale", "Hors projets/Mandats/Entrevues");
  assert.equal(lire("Mandats/Entrevues/Entrevues.md"), "Le mien");
  dossiers.retirer("v1");
  assert.equal(dossiers.lister("Idées").length, 2); // son fichier est encore présent : il n'est à personne d'autre
});

test("un déplacement interrompu par une panne est terminé ou annulé au lancement suivant", (t) => {
  const { textes, bases, ouvrir, lister } = preparer(t);
  ouvrir().ecrire("Hors projets/Idées/Plan", "Texte");
  const registre = situerRegistre(bases, "dossiers");
  const { fichiers, ...reste } = JSON.parse(readFileSync(registre, "utf8"));
  const [ancienne, note] = ["Hors projets/Idées/Plan", "Hors projets/Idées/Carte"];
  const interrompre = () => writeFileSync(registre, JSON.stringify({ ...reste, fichiers: { "Hors projets/Ressources": "Ressources/Ressources", [note]: "Idées/Carte/Carte" }, enCours: { ancienne, note, de: "Idées/Plan/Plan", vers: "Idées/Carte/Carte" } }));
  assert.equal(fichiers[ancienne], "Idées/Plan/Plan");
  interrompre();
  assert.equal(ouvrir().lire(ancienne), "Texte");
  interrompre();
  renameSync(join(textes, "Idées/Plan"), join(textes, "Idées/Carte")); // panne avant le nom du fichier
  assert.equal(ouvrir().lire(note), "Texte");
  assert.deepEqual(lister(), ["Idées/Carte/Carte.md"]);
});

test("une note archivée va dans « Archives » avec tout son dossier, et revient", (t) => {
  const { ouvrir, ecrire, lire, lister } = preparer(t);
  const dossiers = ouvrir();
  const avecEtat = (liste, etat) => ({ ...liste, projets: [{ ...LISTE.projets[0], suivi: { etat } }, LISTE.projets[1]], mandats: [{ ...LISTE.mandats[0], suivi: { etat: etat === "Terminé" ? "Inactif" : "Actif" } }] });
  dossiers.ecrire("guide/Protocole", "[i](../Hors%20projets/Id%C3%A9es/Plan.md) [c](../cartes/Inventaire.md) [g](Guide.md)");
  ecrire("Projets/Guide de transcription/image.png", "image");
  dossiers.ecrire("cartes/Inventaire", "[p](../guide/Protocole.md)");
  dossiers.ecrire("orale/Histoire orale", "Mandat");
  dossiers.ecrire("Hors projets/Idées/Plan", "---\netat: Abandonnée\n---\n[p](../../guide/Protocole.md)");
  ecrire("Idées/Archives/Plan/croquis.png", "image");
  dossiers.ecrire("Hors projets/Contacts/Jeanne Côté", "---\ntype: contact\n---\n");
  dossiers.ecrire("Hors projets/Ressources/Aide", "---\narchive: true\n---\n");
  assert.equal(lire("Idées/Archives/Plan/Plan.md"), "---\netat: Abandonnée\n---\n[p](../../../Projets/Guide%20de%20transcription/Protocole.md)");
  dossiers.ecrire("Hors projets/Contacts/Jeanne Côté", "---\ntype: contact\narchive: true\n---\n");
  dossiers.suivre(avecEtat(LISTE, "Terminé"));
  assert.deepEqual(lister(), ["Contacts/Archives/Jeanne Côté/Jeanne Côté.md", "Idées/Archives/Plan/Plan.md", "Idées/Archives/Plan/croquis.png", "Mandats/Archives/Histoire orale/Histoire orale.md",
    "Projets/Archives/Guide de transcription/Protocole.md", "Projets/Archives/Guide de transcription/image.png", "Projets/Cartes - 1900-1950/Inventaire.md", "Ressources/Archives/Aide.md"]);
  assert.equal(lire("Projets/Archives/Guide de transcription/Protocole.md"), "[i](../../../Id%C3%A9es/Archives/Plan/Plan.md) [c](../../Cartes%20-%201900-1950/Inventaire.md) [g](Guide.md)");
  assert.equal(lire("Projets/Cartes - 1900-1950/Inventaire.md"), "[p](../Archives/Guide%20de%20transcription/Protocole.md)");
  assert.equal(dossiers.lire("cartes/Inventaire"), "[p](../guide/Protocole.md)");
  assert.equal(dossiers.lireDossier("guide"), "Projets/Archives/Guide de transcription");
  assert.deepEqual([dossiers.lister("Idées"), dossiers.lister("Ressources"), dossiers.lister("Contacts")], [["Idées/Plan"], ["Ressources/Aide"], ["Contacts/Jeanne Côté"]]);
  // Tout revient, et aucun dossier « Archives » ne demeure vide.
  dossiers.ecrire("Hors projets/Idées/Plan", "[p](../../guide/Protocole.md)");
  dossiers.ecrire("Hors projets/Contacts/Jeanne Côté", "");
  dossiers.ecrire("Hors projets/Ressources/Aide", "");
  dossiers.suivre(avecEtat(LISTE, "En cours"));
  assert.deepEqual(lister(), ["Contacts/Jeanne Côté/Jeanne Côté.md", "Idées/Plan/Plan.md", "Idées/Plan/croquis.png", "Mandats/Histoire orale/Histoire orale.md",
    "Projets/Cartes - 1900-1950/Inventaire.md", "Projets/Guide de transcription/Protocole.md", "Projets/Guide de transcription/image.png", "Ressources/Aide.md"]);
  assert.equal(dossiers.lire("guide/Protocole"), "[i](../Hors%20projets/Id%C3%A9es/Plan.md) [c](../cartes/Inventaire.md) [g](Guide.md)");
  assert.equal(lire("Idées/Plan/Plan.md"), "[p](../../Projets/Guide%20de%20transcription/Protocole.md)");
  for (const domaine of ["Projets", "Mandats", "Idées", "Contacts", "Ressources"]) assert.equal(lister().some((fichier) => fichier.startsWith(`${domaine}/Archives/`)), false, domaine);
  // Un état que le groupe a nommé, et dont l'effet est d'archiver.
  dossiers.suivre({ ...avecEtat(LISTE, "Livré"), equipe: { reglages: { projets: { etats: [{ nom: "Livré", effet: "archive" }] } } } });
  assert.equal(dossiers.nommer("guide/Protocole"), "Projets/Archives/Guide de transcription/Protocole");
  // Des propriétés illisibles ne changent rien.
  dossiers.suivre({ ...LISTE, projets: [{ ...LISTE.projets[0], suivi: { erreur: "Métadonnées illisibles, ligne 2" } }] });
  assert.equal(dossiers.lireDossier("guide"), "Projets/Archives/Guide de transcription");
});

test("« Archives » est un nom réservé, et une panne pendant l'archivage d'un projet est réparée", (t) => {
  const { textes, bases, ouvrir, lire } = preparer(t);
  const dossiers = ouvrir({ projets: [projet("a", "Archives"), projet("guide", "Guide"), projet("cartes", "Cartes")] });
  assert.equal(dossiers.nommer("a/x"), "Projets/Archives (2)/x");
  dossiers.ecrire("Hors projets/Idées/Archives", "Idée");
  assert.equal(lire("Idées/Archives (2)/Archives.md"), "Idée");
  assert.deepEqual(dossiers.lister("Idées"), ["Idées/Archives"]);
  dossiers.ecrire("guide/Protocole", "[c](../cartes/Inventaire.md)");
  const registre = situerRegistre(bases, "dossiers");
  const contenu = JSON.parse(readFileSync(registre, "utf8"));
  contenu.espaces.guide.dossier = "Projets/Archives/Guide";
  writeFileSync(registre, JSON.stringify({ ...contenu, enCours: { projet: "guide", de: "Projets/Guide", vers: "Projets/Archives/Guide" } }));
  mkdirSync(join(textes, "Projets/Archives"));
  renameSync(join(textes, "Projets/Guide"), join(textes, "Projets/Archives/Guide"));
  assert.equal(ouvrir().lire("guide/Protocole"), "[c](../cartes/Inventaire.md)");
  assert.equal(lire("Projets/Archives/Guide/Protocole.md"), "[c](../../Cartes/Inventaire.md)");
});
