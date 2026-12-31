// Vérifie l'importation d'un coffre d'Obsidian : lecture, domaines, métadonnées, conversion, deuxième importation et pièces jointes. Le coffre est temporaire et fictif.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { ouvrirActivites } from "../src/main/activites.js";
import { lireCoffre } from "../src/main/coffre-lecture.js";
import { ouvrirLocales } from "../src/main/locales.js";
import { ouvrirObsidian } from "../src/main/obsidian.js";
import { A_IMPORTER, analyserCoffre, compterMetadonnees, convertirNote, IMPORTEES, listerManque, NON_IMPORTEES, retenirCoffre } from "../src/shared/coffre.js";
import { analyserMetadonnees, decrireMetadonnees } from "../src/shared/coffre-champs.js";
import { CONTACTS, ESPACE, IDEES, JOURNAL, MANDATS, RESSOURCES } from "../src/shared/espace.js";
import { partagerLiens } from "../src/shared/lien.js";
import { PROJETS } from "../src/shared/espace.js";
import { parler } from "../src/shared/langue.js";
import { suivreLangueGroupe } from "../src/shared/langue-groupe.js";
import { lireCheminNote } from "../src/shared/note.js";

const ADRESSE = "https://exemple-my.sharepoint.com/personal/alice/Documents/Portulan";
const COFFRE = {
  "Portulan/Machines/cle.md": "secret",
  ".obsidian/app.json": "{}",
  "1. Projets/Atlas.md": "---\ntype: projet\netat: En cours\n---\nVoir [[Règles]] et [[Absente]].\n",
  "2. Dossiers/Collections/Collections.md": "---\ntype: dossier\n---\nSuivi.\n",
  "3. Ressources/Règles.md": "---\ntype: référence\nprojet: \"[[Atlas]]\"\n---\nUn titre.\n\n![[plan.png|200]]\n",
  "0. Journal/2026/2026-12/2026-12-10 Louis.md": "---\ntype: rencontre en duo\ndate: 2026-12-10\navec: \"Louis\"\nparticipants:\n  - \"Alice\"\n---\n```portulan\npartager\n```\n## Agenda\n\nSuite de [[Atlas]].\n",
  "Pièces jointes/plan.png": "image",
  "Pièces jointes/orpheline.pdf": "document",
  "Tableau.base": "views: []",
};

function ecrireCoffre(racine, fichiers) {
  for (const [nom, texte] of Object.entries(fichiers)) {
    mkdirSync(dirname(join(racine, nom)), { recursive: true });
    writeFileSync(join(racine, nom), texte);
  }
}
const relever = (racine) => readdirSync(racine, { recursive: true, withFileTypes: true }).filter((entree) => entree.isFile())
  .map((entree) => join(entree.parentPath, entree.name)).sort().map((chemin) => [chemin, readFileSync(chemin, "utf8"), statSync(chemin).mtimeMs]);

// Un faux serveur conserve les projets et les mandats en mémoire. reglages.onedrive : absent, sans adresse (« ») ou avec une adresse.
function preparer(t, reglages = {}) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const [textes, bases, coffre, nuage] = ["textes", "bases", "coffre", "nuage"].map((nom) => join(racine, nom));
  mkdirSync(nuage);
  ecrireCoffre(coffre, COFFRE);
  const fiches = new Map();
  const demandes = [];
  const ouvrirLesLocales = () => ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases, jeter: async (chemin) => { rmSync(chemin); await reglages.jete?.(); }, lireVisibilite: () => ({ journal: "note", ressources: "note" }) });
  const associees = new Map(); // ressources que le serveur a reçues dans un projet : { titre, projet, texte }
  let locales = ouvrirLesLocales();
  const lire = ({ projet, note }) => (projet === ESPACE
    ? { texte: locales.lireTexte(note), ecrire: (texte) => writeFileSync(join(textes, "Hors projets", `${locales.lireNom(note)}.md`), texte) }
    : ((conservee) => ({ texte: conservee.texte, ecrire: (texte) => { conservee.texte = texte; } }))(associees.get(note) ?? fiches.get(projet)));
  const lectures = []; // une entrée par lecture des réglages du groupe
  const ouvrir = () => ouvrirObsidian({
    bases, locales, activites: ouvrirActivites({ bases }), lireNom: () => "Alice", lireReglages: () => (lectures.push("réglages"), reglages.groupe), lireMembre: () => ({ profil: { attribution: reglages.attribution } }), offreMandats: () => true, delai: 1, lire,
    listerFiches: () => [...fiches.values()].map(({ id, nom, domaine }) => ({ id, nom, domaine })),
    creerFiche: async (domaine, { id, nom, texte }) => {
      demandes.push(id);
      await reglages.attente;
      if (reglages.refus) return { erreur: reglages.refus };
      fiches.set(`p-${id}`, { id: `p-${id}`, note: id, nom, domaine, texte });
      return { projet: `p-${id}`, nom };
    },
    associer: async (id, { projet, titre }) => {
      if (!reglages.associe) return "";
      await reglages.associe(associees.size);
      associees.set(id, { projet, titre, texte: locales.lirePartage(id, projet, { estEnLot: true }) });
      return locales.partager(id, { projet, titre, note: id, estEnLot: true });
    },
    nommer: (id) => { if (associees.has(id)) return `${associees.get(id).projet}/${associees.get(id).titre}`; const fiche = [...fiches.values()].find(({ note }) => note === id); return fiche && `${fiche.domaine}/${fiche.nom}/${fiche.nom}`; },
    actualiser: async () => {}, aOneDrive: () => reglages.onedrive !== undefined, preparerPieces: async () => ({ chemin: nuage, ...(reglages.onedrive && { adresse: reglages.onedrive }) }),
  });
  const trouver = (titre) => [...fiches.values()].find(({ nom }) => nom === titre)?.texte ?? locales.lireTexte(locales.lister().find(({ nom }) => nom.endsWith(`/${titre}`)).id);
  // Comme ouvrir, après une fermeture de l'application : les notes sont relues sur l'appareil.
  const rouvrir = () => {
    locales = ouvrirLesLocales();
    return ouvrir();
  };
  return { coffre, nuage, reglages, ouvrir, rouvrir, trouver, fiches, associees, demandes, lectures, get locales() { return locales; } };
}
// Champs d'un groupe dont les noms diffèrent de ceux du coffre, et un projet du coffre.
const creerListe = (...noms) => noms.map((nom) => ({ nom }));
const GROUPE = { projets: { champs: [
  { cle: "attribution", nom: "Attribution", type: "Sélection unique", membres: true, valeurs: creerListe("Médiation", "Collections") },
  { cle: "secteur", nom: "Secteur", type: "Sélection unique", valeurs: creerListe("Musées") },
  { cle: "collaborateurs", nom: "Collaborateurs", type: "Personne" }, { cle: "statistiques", nom: "Statistiques", type: "Case à cocher" },
] } };
const ANCIEN = "---\ntype: projet\nvolet: Médiation\nsecteur: Écoles\ncollaborateurs_rcs:\n  - \"[[Louis]]\"\nstats_rcs: false\nbudget: \"012\"\nmois:\n  - 2026-12\n---\nTexte.\n";
const retenir = (obsidian, portee) => obsidian.lister().filter((element) => element.portee === portee).map(({ id }) => id).sort();
async function toutImporter(obsidian, coffre) {
  assert.equal(await obsidian.choisir(coffre), "");
  return obsidian.importer(retenir(obsidian, A_IMPORTER));
}

test("le dossier « Portulan » et les dossiers masqués du coffre ne sont pas lus", async (t) => {
  const { coffre } = preparer(t);
  const { notes, fichiers } = await lireCoffre(coffre);
  assert.ok(notes.length > 0);
  assert.ok([...notes.map(({ chemin }) => chemin), ...fichiers].every((chemin) => !/^(Portulan|\.obsidian)\//.test(chemin)));
});

test("un dossier sans note est refusé", async (t) => {
  const { nuage, ouvrir } = preparer(t);
  const obsidian = ouvrir();
  assert.notEqual(await obsidian.choisir(nuage), "");
  assert.equal(obsidian.lister(), null);
});

test("un duo devient une rencontre avec l'autre personne", () => {
  const chemin = "0. Journal/2026/2026-12/2026-12-10 Louis.md";
  const { notes: [duo] } = analyserCoffre({ notes: [{ chemin, texte: COFFRE[chemin], modification: 0 }], personne: "Alice" });
  assert.equal(duo.raison, "");
  assert.equal(duo.estDuo, true);
  assert.deepEqual(listerManque(duo), []);
  assert.deepEqual(decrireMetadonnees(duo, undefined, []).map(({ propriete, metadonnee }) => [propriete, metadonnee]), [["date", "Date"], ["avec", "Participants"], ["participants", "Participants"]]);
  const texte = convertirNote(duo);
  assert.match(texte, /^type: rencontre$/m);
  assert.match(texte, /participants:\n {2}- Louis\n/);
  assert.doesNotMatch(texte, /```portulan|Alice/);
});

test("l'importation crée chaque note une fois et laisse le coffre intact", async (t) => {
  const { coffre, ouvrir, trouver, fiches } = preparer(t);
  const avant = relever(coffre);
  const { nombre, erreur } = await toutImporter(ouvrir(), coffre);
  assert.deepEqual([nombre, erreur], [4, ""]);
  assert.deepEqual([...fiches.values()].map(({ domaine }) => domaine === MANDATS).sort(), [false, true]);
  assert.match(trouver("Atlas"), /\[Règles\]\([^)]+\.md\) et \[\[Absente\]\]/, "un lien sans note demeure");
  const suivante = ouvrir(); // l'application est fermée, puis ouverte
  assert.equal((await toutImporter(suivante, coffre)).nombre, 0);
  assert.equal(retenir(suivante, IMPORTEES).length, 4);
  assert.equal(fiches.size, 2);
  assert.deepEqual(relever(coffre), avant);
});

test("les réglages du groupe ne sont pas lus une fois par note", async (t) => {
  const { coffre, ouvrir, lectures } = preparer(t);
  ecrireCoffre(coffre, Object.fromEntries(Array.from({ length: 60 }, (_, rang) => [`3. Ressources/Fiche ${rang}.md`, "---\nannee: 2026\n---\nTexte.\n"])));
  const obsidian = ouvrir();
  const { nombre } = await toutImporter(obsidian, coffre);
  assert.ok(nombre > 60);
  assert.ok(lectures.length < 20, `${lectures.length} lectures`);
});

test("un duo ne reçoit pas l'accès que le groupe donne au Journal", async (t) => {
  const { coffre, ouvrir, trouver } = preparer(t);
  await toutImporter(ouvrir(), coffre);
  assert.doesNotMatch(trouver("2026-12-10 Louis"), /visibilite/);
  assert.match(trouver("Règles"), /visibilite/, "les autres notes le reçoivent");
});

test("une note modifiée dans le coffre est mise à jour, sauf si elle l'est aussi dans Portulan", async (t) => {
  const { coffre, ouvrir, trouver, fiches } = preparer(t);
  const obsidian = ouvrir();
  await toutImporter(obsidian, coffre);
  ecrireCoffre(coffre, { "1. Projets/Atlas.md": `${COFFRE["1. Projets/Atlas.md"]}Ajout, voir [[Règles]].\n` });
  await obsidian.choisir(coffre);
  assert.deepEqual(retenir(obsidian, A_IMPORTER), ["1. Projets/Atlas"]);
  await obsidian.importer(["1. Projets/Atlas"]);
  assert.match(trouver("Atlas"), /Ajout, voir \[Règles\]\(/);
  ecrireCoffre(coffre, { "1. Projets/Atlas.md": "---\ntype: projet\n---\nAutre texte.\n" });
  [...fiches.values()].find(({ nom }) => nom === "Atlas").texte += "Texte écrit dans Portulan.\n";
  await obsidian.choisir(coffre);
  assert.deepEqual(retenir(obsidian, A_IMPORTER), []);
  assert.deepEqual(obsidian.lister().find(({ id }) => id === "1. Projets/Atlas").manque, ["Également modifiée dans Portulan"]);
  assert.match(trouver("Atlas"), /Texte écrit dans Portulan/);
});

test("une demande sans réponse est reprise avec le même identifiant", async (t) => {
  const { coffre, reglages, ouvrir, demandes, fiches } = preparer(t, { refus: "Le serveur ne répond pas" });
  const obsidian = ouvrir();
  assert.match((await toutImporter(obsidian, coffre)).erreur, /Le serveur ne répond pas/);
  reglages.refus = "";
  await toutImporter(ouvrir(), coffre);
  assert.equal(demandes.length, 4);
  assert.equal(new Set(demandes).size, 2);
  assert.equal(fiches.size, 2);
});

test("une pièce jointe est copiée dans OneDrive, sans remplacer un autre fichier", async (t) => {
  const { coffre, nuage, ouvrir, trouver } = preparer(t, { onedrive: ADRESSE });
  writeFileSync(join(nuage, "plan.png"), "autre image");
  await toutImporter(ouvrir(), coffre);
  assert.equal(readFileSync(join(nuage, "plan.png"), "utf8"), "autre image");
  assert.equal(readFileSync(join(nuage, "plan (2).png"), "utf8"), "image");
  assert.ok(trouver("Règles").includes(`[plan.png](${ADRESSE}/plan%20%282%29.png)`));
  await toutImporter(ouvrir(), coffre);
  assert.deepEqual(readdirSync(nuage).sort(), ["plan (2).png", "plan.png"]);
});

test("sans l'adresse de OneDrive, la pièce jointe est copiée et le lien demeure", async (t) => {
  const { coffre, nuage, ouvrir, trouver } = preparer(t, { onedrive: "" });
  await toutImporter(ouvrir(), coffre);
  assert.ok(existsSync(join(nuage, "plan.png")));
  assert.match(trouver("Règles"), /!\[\[plan\.png\|200\]\]/);
});

test("une pièce jointe se copie plus tard, quand OneDrive est activé", async (t) => {
  const { coffre, nuage, reglages, ouvrir, trouver } = preparer(t);
  const obsidian = ouvrir();
  await toutImporter(obsidian, coffre);
  assert.deepEqual(readdirSync(nuage), []);
  assert.ok(retenir(obsidian, NON_IMPORTEES).includes("Pièces jointes/plan.png"));
  reglages.onedrive = ADRESSE;
  assert.deepEqual(retenir(obsidian, A_IMPORTER), ["3. Ressources/Règles"]);
  await toutImporter(obsidian, coffre);
  assert.ok(trouver("Règles").includes(`[plan.png](${ADRESSE}/plan.png)`));
  assert.deepEqual(retenir(obsidian, A_IMPORTER), []);
  const restants = retenir(obsidian, NON_IMPORTEES);
  assert.ok(restants.includes("Pièces jointes/orpheline.pdf") && restants.includes("Tableau.base") && !restants.includes("Pièces jointes/plan.png"));
});

test("les métadonnées du coffre vont dans les champs du groupe", async (t) => {
  const { coffre, reglages, ouvrir, trouver } = preparer(t, { groupe: GROUPE, attribution: "Collections" });
  ecrireCoffre(coffre, { "1. Projets/Atlas.md": ANCIEN });
  const obsidian = ouvrir();
  await obsidian.choisir(coffre);
  assert.deepEqual(obsidian.listerMetadonnees().map(({ nom, choisi }) => [nom, choisi]), [["budget", ""], ["collaborateurs_rcs", "collaborateurs"], ["secteur", "secteur"], ["stats_rcs", "statistiques"], ["volet", "attribution"]]);
  const atlas = () => obsidian.lister().find(({ id }) => id === "1. Projets/Atlas");
  assert.equal(compterMetadonnees(atlas()), 4);
  assert.ok(atlas().manque.includes("Propriété «\u00a0budget\u00a0»"));
  assert.deepEqual(atlas().metadonnees.filter(({ avis }) => avis.length > 0).map(({ propriete, avis }) => [propriete, avis]), [["secteur", ["«\u00a0Écoles\u00a0» n'est pas dans la liste."]]]);
  await obsidian.importer(["1. Projets/Atlas"]);
  assert.match(trouver("Atlas"), /attribution: Médiation\n/);
  assert.match(trouver("Atlas"), /collaborateurs:\n {2}- "\[\[Louis\]\]"\n/);
  assert.match(trouver("Atlas"), /statistiques: false\n/);
  assert.match(trouver("Atlas"), /secteur: Écoles\n/, "une valeur hors de la liste demeure");
  assert.match(trouver("Atlas"), /budget: "012"\n/, "une métadonnée sans champ demeure");
  assert.doesNotMatch(trouver("Atlas"), /volet|_rcs/);
  assert.equal(atlas().portee, IMPORTEES);
  reglages.groupe = { projets: { champs: [...GROUPE.projets.champs, { cle: "fonds", nom: "Fonds", type: "Texte" }] } };
  assert.equal(atlas().portee, IMPORTEES);
});

test("dans un groupe anglais, une note importée prend les propriétés et les valeurs anglaises, sauf celles du groupe", async (t) => {
  suivreLangueGroupe(() => "en");
  t.after(() => suivreLangueGroupe(() => "fr"));
  const { coffre, ouvrir, trouver } = preparer(t, { groupe: GROUPE, attribution: "Collections" });
  ecrireCoffre(coffre, { "1. Projets/Atlas.md": ANCIEN.replace("type: projet\n", "type: projet\netat: En cours\necheance: 2027-02-01\n") });
  const avant = relever(coffre);
  const obsidian = ouvrir();
  const { nombre, erreur } = await toutImporter(obsidian, coffre);
  assert.deepEqual([nombre, erreur], [4, ""]);
  assert.match(trouver("Atlas"), /^type: project$/m);
  assert.match(trouver("Atlas"), /^status: In progress$/m);
  assert.match(trouver("Atlas"), /^due: "?2027-02-01"?$/m);
  assert.match(trouver("Atlas"), /^focus: Médiation$/m, "une valeur du groupe n'est pas traduite");
  assert.match(trouver("Atlas"), /^secteur: Écoles$/m);
  assert.doesNotMatch(trouver("Atlas"), /^(etat|echeance|attribution|volet):/m);
  assert.match(trouver("2026-12-10 Louis"), /^type: meeting$/m);
  assert.equal((await toutImporter(obsidian, coffre)).nombre, 0);
  assert.deepEqual(relever(coffre), avant);
});

test("les champs proposés ne dépendent pas de la langue de la personne", () => {
  const { notes } = analyserCoffre({ notes: [{ chemin: "1. Projets/Atlas.md", texte: ANCIEN, modification: 0 }], personne: "Alice" });
  const proposer = () => analyserMetadonnees(notes, GROUPE).proprietes.map(({ nom, choisi }) => [nom, choisi]);
  assert.deepEqual(parler("en", proposer), proposer());
  assert.ok(proposer().some(([nom, choisi]) => nom === "stats_rcs" && choisi === "statistiques"));
});

test("une métadonnée reçoit un champ après l'importation, sans remplacer une valeur écrite dans Portulan", async (t) => {
  const { coffre, reglages, ouvrir, trouver, fiches } = preparer(t);
  ecrireCoffre(coffre, { "1. Projets/Atlas.md": ANCIEN, "1. Projets/Balado.md": ANCIEN });
  const obsidian = ouvrir();
  await toutImporter(obsidian, coffre);
  assert.match(trouver("Atlas"), /volet: Médiation/);
  assert.deepEqual(retenir(obsidian, A_IMPORTER), []);
  reglages.groupe = GROUPE;
  const balado = [...fiches.values()].find(({ nom }) => nom === "Balado");
  balado.texte = balado.texte.replace("type: projet\n", "type: projet\nattribution: Collections\n");
  assert.deepEqual(retenir(obsidian, A_IMPORTER), ["1. Projets/Atlas", "1. Projets/Balado"]);
  await obsidian.importer(retenir(obsidian, A_IMPORTER));
  assert.match(trouver("Atlas"), /attribution: Médiation/);
  assert.match(balado.texte, /attribution: Collections/);
  assert.match(balado.texte, /volet: Médiation/);
  assert.deepEqual(retenir(obsidian, A_IMPORTER), []);
});

test("le choix de la personne remplace le champ proposé et demeure", async (t) => {
  const { coffre, ouvrir, trouver } = preparer(t, { groupe: GROUPE, attribution: "Collections" });
  ecrireCoffre(coffre, { "1. Projets/Atlas.md": ANCIEN });
  const obsidian = ouvrir();
  await obsidian.choisir(coffre);
  obsidian.associerMetadonnees({ volet: "", budget: "collaborateurs", collaborateurs_rcs: "" });
  const suivante = ouvrir();
  await toutImporter(suivante, coffre);
  assert.match(trouver("Atlas"), /volet: Médiation/);
  assert.match(trouver("Atlas"), /collaborateurs:\n {2}- "012"/);
});

test("« Aucune » sans autre choix ne bloque pas un champ ajouté ensuite", async (t) => {
  const { coffre, reglages, ouvrir } = preparer(t, { groupe: GROUPE, attribution: "Collections" });
  ecrireCoffre(coffre, { "1. Projets/Atlas.md": ANCIEN });
  const obsidian = ouvrir();
  assert.deepEqual(obsidian.listerMetadonnees(), []);
  await obsidian.choisir(coffre);
  const lireBudget = () => obsidian.listerMetadonnees().find(({ nom }) => nom === "budget").choisi;
  obsidian.associerMetadonnees({ budget: "" });
  reglages.groupe = { projets: { champs: [...GROUPE.projets.champs, { cle: "sommes", nom: "Budget", type: "Texte" }] } };
  assert.equal(lireBudget(), "sommes");
  obsidian.associerMetadonnees({ budget: "" });
  assert.equal(lireBudget(), "");
});

test("un projet sans attribution attend celle de la personne", async (t) => {
  const { coffre, reglages, ouvrir } = preparer(t, { groupe: GROUPE });
  ecrireCoffre(coffre, { "1. Projets/Atlas.md": ANCIEN, "1. Projets/Balado.md": ANCIEN.replace("Médiation", "Absente") });
  const obsidian = ouvrir();
  await obsidian.choisir(coffre);
  const lire = (id) => obsidian.lister().find((element) => element.id === id);
  assert.equal(lire("1. Projets/Atlas").portee, A_IMPORTER);
  for (const id of ["1. Projets/Balado", "2. Dossiers/Collections/Collections"]) assert.deepEqual(lire(id).manque, ["Attribution à choisir dans les réglages du groupe"]);
  reglages.attribution = "Collections";
  assert.equal(lire("2. Dossiers/Collections/Collections").portee, A_IMPORTER);
  assert.deepEqual(lire("1. Projets/Balado").metadonnees.find(({ propriete }) => propriete === "volet").avis, ["«\u00a0Absente\u00a0» devient «\u00a0Collections\u00a0»."]);
  assert.ok(lire("1. Projets/Balado").manque.includes("Attribution «\u00a0Absente\u00a0»"));
  assert.deepEqual(lire("2. Dossiers/Collections/Collections").metadonnees, [{ valeurs: ["Collections"], metadonnee: "Attribution", avis: [] }]);
});

// --- Coffre d'une autre structure ---

const AUTRE = {
  "Projets/Balado.md": "---\nstatus: En cours\ndeadline: 2027-02-01\npriority: Interne\nauteur: Alice\n---\nVoir [[Échéancier]].\n",
  "Projets/Refonte/Échéancier.md": "Étapes.\n",
  "Projets/Refonte/Images/Maquettes.md": "Ébauches.\n",
  "Projets/Archives/Vieux site.md": "Ancien.\n",
  "Projets/Archives/Notes.md": "Ancien.\n",
  "02 Areas/Formation/Notes.md": "---\ntype: article\n---\nPlan.\n",
  "Lectures/Notes.md": "Lu.\n",
  "Daily Notes/2026-12-04.md": "Appel.\n",
  "Lectures/2026-12-05 Comité.md": "Ordre du jour.\n",
  "Clients/Louis Tremblay.md": "Fiche.\n",
  "Idées/Exposition.md": "Piste.\n",
  "Citation.md": "Phrase.\n",
};
const lireDomaines = (obsidian) => Object.fromEntries(obsidian.lister().map(({ id, domaine }) => [id, domaine]));
function preparerAutre(t, reglages) {
  const essai = preparer(t, reglages);
  const autre = join(dirname(essai.coffre), "autre");
  ecrireCoffre(autre, AUTRE);
  return { ...essai, autre };
}

test("le nom des dossiers donne le domaine des notes d'un autre coffre", async (t) => {
  const { autre, ouvrir } = preparerAutre(t);
  const obsidian = ouvrir();
  assert.equal(await obsidian.choisir(autre), "");
  assert.deepEqual(lireDomaines(obsidian), {
    "Projets/Balado": PROJETS, "Projets/Refonte/Refonte": PROJETS, "Projets/Refonte/Échéancier": RESSOURCES, "Projets/Refonte/Images/Maquettes": RESSOURCES,
    "Projets/Archives/Vieux site": PROJETS, "Projets/Archives/Notes": PROJETS, "02 Areas/Formation/Formation": MANDATS, "02 Areas/Formation/Notes": RESSOURCES, "Lectures/Notes": RESSOURCES,
    "Daily Notes/2026-12-04": JOURNAL, "Lectures/2026-12-05 Comité": JOURNAL, "Clients/Louis Tremblay": CONTACTS, "Idées/Exposition": IDEES, "Citation": RESSOURCES,
  });
  const lire = (id) => obsidian.lister().find((element) => element.id === id);
  assert.equal(lire("Projets/Refonte/Refonte").estDossier, true);
  for (const id of ["Projets/Refonte/Échéancier", "Projets/Refonte/Images/Maquettes"]) assert.deepEqual(lire(id).metadonnees, [{ valeurs: ["Refonte"], metadonnee: "Association", avis: [] }]);
  assert.deepEqual(["02 Areas/Formation/Notes", "Lectures/Notes"].map((id) => lire(id).titre), ["Notes (Formation)", "Notes (Lectures)"]);
  assert.deepEqual(lire("02 Areas/Formation/Notes").manque, ["Propriété «\u00a0type\u00a0»"]);
  assert.deepEqual(retenirCoffre(obsidian.lister(), { portee: A_IMPORTER, filtre: 'dossier:"Lectures"' }).map(({ id }) => id).sort(), ["Lectures/2026-12-05 Comité", "Lectures/Notes"]);
});

test("un autre coffre est importé sans être modifié, et ses propriétés deviennent des métadonnées", async (t) => {
  const { autre, ouvrir, trouver, fiches } = preparerAutre(t);
  const avant = relever(autre);
  const obsidian = ouvrir();
  assert.deepEqual(await toutImporter(obsidian, autre), { nombre: 14, erreur: "" });
  assert.deepEqual([...fiches.values()].map(({ nom }) => nom).sort(), ["Balado", "Formation", "Notes", "Refonte", "Vieux site"]);
  assert.match(trouver("Balado"), /etat: En cours\n/);
  assert.match(trouver("Balado"), /echeance: "?2027-02-01"?\n/);
  assert.match(trouver("Balado"), /priorite: 2\n/, "le rang de la priorité est écrit");
  assert.match(trouver("Balado"), /auteur: Alice\n/, "une propriété sans métadonnée demeure");
  assert.match(trouver("Balado"), /type: projet\n[\s\S]*\[Échéancier\]\(/);
  assert.match(trouver("Vieux site"), /archive: true/);
  assert.match(trouver("2026-12-05 Comité"), /date: "?2026-12-05"?\n/);
  assert.match(trouver("Louis Tremblay"), /type: contact\nprenom: Louis\nnom: Tremblay\n/);
  assert.match(trouver("Exposition"), /type: idée/);
  assert.deepEqual(retenir(obsidian, A_IMPORTER), []);
  assert.deepEqual(relever(autre), avant);
});

test("la personne change le domaine d'une note avant son importation, et son choix demeure", async (t) => {
  const { autre, ouvrir, trouver } = preparerAutre(t);
  const obsidian = ouvrir();
  await obsidian.choisir(autre);
  obsidian.attribuerDomaine(["Citation", "Lectures/Notes"], { domaine: CONTACTS, genre: "Organisation" });
  obsidian.attribuerDomaine(["Lectures/Notes"], { domaine: JOURNAL });
  const suivante = ouvrir();
  await suivante.choisir(autre);
  assert.deepEqual(["Citation", "Lectures/Notes", "02 Areas/Formation/Notes"].map((id) => lireDomaines(suivante)[id]), [CONTACTS, JOURNAL, RESSOURCES]);
  await suivante.importer(["Citation"]);
  assert.match(trouver("Citation"), /type: organisation/);
  suivante.attribuerDomaine(["Citation"], { domaine: IDEES });
  assert.equal(lireDomaines(suivante).Citation, CONTACTS, "une note importée conserve son domaine");
});

test("un dossier qui a le nom d'un espace ajouté donne cet espace, avec les champs du groupe", async (t) => {
  const cle = "espace-0a1b2c3d";
  const groupe = { espaces: [{ cle, nom: "Procédures" }, { cle: "espace-11111111", nom: "Balises", retire: true }], [cle]: { champs: [{ cle: "date_de_revision", nom: "Date de révision", type: "Date" }] } };
  const { coffre: autre, ouvrir, trouver, locales } = preparer(t, { groupe });
  rmSync(autre, { recursive: true });
  ecrireCoffre(autre, { "04 procédures/Entrevue.md": "---\ndate de révision: 2027-03-15\n---\nTexte.\n", "Balises/Libre.md": "Texte", "Projets/Procédures/Plan.md": "Texte", "Citation.md": "Texte" });
  const obsidian = ouvrir();
  assert.equal(await obsidian.choisir(autre), "");
  assert.deepEqual(lireDomaines(obsidian), { "04 procédures/Entrevue": cle, "Balises/Libre": RESSOURCES, "Projets/Procédures/Procédures": PROJETS, "Projets/Procédures/Plan": RESSOURCES, Citation: RESSOURCES });
  obsidian.attribuerDomaine(["Citation"], { domaine: cle });
  assert.deepEqual(await obsidian.importer(["04 procédures/Entrevue", "Citation"]), { nombre: 2, erreur: "" });
  assert.match(trouver("Entrevue"), /type: Procédures\n[\s\S]*date_de_revision: "?2027-03-15"?\n/);
  assert.match(trouver("Citation"), /type: Procédures/);
  assert.deepEqual(locales.lister().map(({ nom }) => nom).sort(), [`${cle}/Citation`, `${cle}/Entrevue`]);
});

test("deux coffres peuvent avoir une note du même nom", async (t) => {
  const { autre, ouvrir, trouver } = preparerAutre(t);
  const deuxieme = join(dirname(autre), "deuxieme");
  ecrireCoffre(deuxieme, { "Citation.md": "Texte d'un autre coffre.\n", "Seconde.md": "Deux.\n" });
  const obsidian = ouvrir();
  await toutImporter(obsidian, autre);
  await obsidian.choisir(deuxieme);
  assert.deepEqual(retenir(obsidian, A_IMPORTER), ["Seconde"]);
  assert.deepEqual(obsidian.lister().find(({ id }) => id === "Citation").manque, ["Ce titre existe déjà dans Portulan"]);
  assert.match(trouver("Citation"), /Phrase\./);
});

test("une propriété n'est proposée que pour une métadonnée qui accepte ses valeurs", async (t) => {
  const { autre, ouvrir } = preparerAutre(t);
  ecrireCoffre(autre, { "Projets/Balado.md": "---\nstatus: [En cours, Terminé]\ndeadline: bientôt\npriority: haute\n---\nTexte.\n" });
  const obsidian = ouvrir();
  await obsidian.choisir(autre);
  assert.deepEqual(obsidian.listerMetadonnees().map(({ nom, choisi, options }) => [nom, choisi, options.some(({ cle }) => cle === { deadline: "echeance", priority: "priorite", status: "etat" }[nom])]), [["deadline", "", false], ["priority", "", false], ["status", "", false]]);
  assert.deepEqual(obsidian.lister().find(({ id }) => id === "Projets/Balado").manque, ["Propriété «\u00a0status\u00a0»", "Propriété «\u00a0deadline\u00a0»", "Propriété «\u00a0priority\u00a0»"]);
});

// Un projet, ses deux ressources, un mandat et une note de Journal, qui se citent tous.
const LIEES = {
  "Portulan/Réglages.md": "", "1. Projets/Balado.md": "---\ntype: projet\n---\n[[Plan]] [[Bilan]]\n", "2. Dossiers/Radio/Radio.md": "---\ntype: dossier\n---\n[[Plan]] [[Bilan]]\n",
  "3. Ressources/Plan.md": '---\ntype: référence\nprojet: "[[Balado]]"\n---\n[[Bilan]]\n', "3. Ressources/Bilan.md": '---\ntype: référence\nprojet: "[[Balado]]"\n---\n[[Plan]]\n',
  "0. Journal/2026-12-01.md": "---\ntype: note du jour\n---\n[[Plan]] [[Bilan]]\n",
};
// Liens « Plan » et « Bilan » de chaque note, avec le chemin qu'ils désignent. projet : celui de « Balado ».
function verifierLiens({ fiches, associees, locales }) {
  const [balado, radio] = ["Balado", "Radio"].map((titre) => [...fiches.values()].find(({ nom }) => nom === titre));
  assert.deepEqual([...associees.values()].map(({ titre, projet }) => [titre, projet]).sort(), [["Bilan", balado.id], ["Plan", balado.id]]);
  const jour = locales.lister().find(({ nom }) => nom.endsWith("2026-12-01"));
  const textes = [[`${balado.domaine}/Balado/`, balado.texte], [`${radio.domaine}/Radio/`, radio.texte], [`${ESPACE}/${jour.nom.slice(0, jour.nom.lastIndexOf("/") + 1)}`, locales.lireTexte(jour.id)], ...[...associees.values()].map(({ texte }) => [`${balado.id}/`, texte])];
  for (const [dossier, texte] of textes) {
    const adresses = partagerLiens(texte.replace(/^---\n[\s\S]*?\n---\n/, "")).filter(({ titre }) => ["Plan", "Bilan"].includes(titre));
    assert.ok(adresses.length > 0, texte);
    for (const { titre, adresse } of adresses) assert.equal(lireCheminNote(adresse, dossier), `${balado.id}/${titre}`);
  }
}
const preparerLiees = (t, reglages) => {
  const essai = preparer(t, reglages);
  const liees = join(dirname(essai.coffre), "liees");
  ecrireCoffre(liees, LIEES);
  return Object.assign(essai, { liees });
};

test("les ressources importées avant leur projet le rejoignent ensuite, et les liens de toutes les notes suivent", async (t) => {
  const essai = preparerLiees(t, { associe: () => {} });
  const obsidian = essai.ouvrir();
  await obsidian.choisir(essai.liees);
  const [projets, autres] = [(id) => id.startsWith("1."), (id) => !id.startsWith("1.")].map((retenu) => retenir(obsidian, A_IMPORTER).filter(retenu));
  assert.equal((await obsidian.importer(autres)).nombre, 4);
  assert.equal(essai.associees.size, 0);
  assert.equal((await obsidian.importer(projets)).nombre, 1);
  verifierLiens(essai);
});

test("une fermeture pendant l'association des ressources : le choix du coffre termine l'importation", async (t) => {
  const essai = preparerLiees(t, { associe: (nombre) => (nombre === 1 ? new Promise(() => {}) : undefined) }); // la deuxième demande demeure sans réponse
  const premiere = essai.ouvrir();
  await premiere.choisir(essai.liees);
  const [projets, autres] = [(id) => id.startsWith("1."), (id) => !id.startsWith("1.")].map((retenu) => retenir(premiere, A_IMPORTER).filter(retenu));
  await premiere.importer(autres);
  void premiere.importer(projets);
  while (essai.associees.size === 0) await new Promise((suite) => { setTimeout(suite, 5); });
  essai.reglages.associe = () => {};
  const seconde = essai.ouvrir();
  assert.equal(await seconde.choisir(essai.liees), "");
  assert.deepEqual(retenir(seconde, A_IMPORTER), []);
  verifierLiens(essai);
});

test("une fermeture pendant le retrait de l'ancien fichier d'une ressource ne crée pas une deuxième note", async (t) => {
  const essai = preparerLiees(t, { associe: () => {}, jete: () => new Promise(() => {}) }); // le fichier est retiré, sans réponse
  const premiere = essai.ouvrir();
  await premiere.choisir(essai.liees);
  void premiere.importer(retenir(premiere, A_IMPORTER));
  while (essai.associees.size === 0) await new Promise((suite) => { setTimeout(suite, 5); });
  essai.reglages.jete = undefined;
  const seconde = essai.rouvrir();
  assert.equal(await seconde.choisir(essai.liees), "");
  assert.deepEqual(retenir(seconde, A_IMPORTER), []);
  for (const { texte } of [...essai.associees.values(), ...essai.fiches.values()]) assert.ok(!texte.replace(/^---\n[\s\S]*?\n---\n/, "").includes("[["), texte);
  verifierLiens(essai);
});

test("une ressource supprimée de son projet peut être importée de nouveau", async (t) => {
  const essai = preparerLiees(t, { associe: () => {} });
  const obsidian = essai.ouvrir();
  await toutImporter(obsidian, essai.liees);
  assert.deepEqual(retenir(obsidian, A_IMPORTER), []);
  const [supprimee] = [...essai.associees].find(([, { titre }]) => titre === "Plan");
  essai.associees.delete(supprimee);
  const offertes = retenir(obsidian, A_IMPORTER);
  assert.equal(offertes.length, 1);
  assert.match(offertes[0], /Plan/);
  assert.equal((await obsidian.importer(offertes)).nombre, 1);
  assert.deepEqual(retenir(obsidian, A_IMPORTER), []);
  verifierLiens(essai);
});

test("un autre coffre n'est pas choisi pendant une importation", async (t) => {
  const attente = Promise.withResolvers();
  const { autre, ouvrir } = preparerAutre(t, { attente: attente.promise });
  const deuxieme = join(dirname(autre), "deuxieme");
  ecrireCoffre(deuxieme, { "Seconde.md": "Deux.\n" });
  const obsidian = ouvrir();
  await obsidian.choisir(autre);
  const importation = obsidian.importer(["Projets/Balado"]);
  assert.equal(await obsidian.choisir(deuxieme), "Une importation est déjà en cours.");
  assert.notEqual(obsidian.attribuerDomaine(["Libre"], { domaine: IDEES }), "");
  assert.notEqual(obsidian.associerMetadonnees({ budget: "" }), "");
  attente.resolve();
  assert.equal((await importation).nombre, 1);
  assert.equal(await obsidian.choisir(deuxieme), "");
  assert.deepEqual(retenir(obsidian, A_IMPORTER), ["Seconde"]);
});
