// Vérifie l'importation d'un coffre de Portulan pour Obsidian : lecture, conversion, deuxième importation et pièces jointes. Le coffre est temporaire et fictif.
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
import { A_IMPORTER, analyserCoffre, convertirNote, decrireConversion, IMPORTEES, NON_IMPORTEES } from "../src/shared/coffre.js";
import { ESPACE, MANDATS } from "../src/shared/espace.js";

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
  const locales = ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases, jeter: async (chemin) => rmSync(chemin), lireVisibilite: () => ({ journal: "note", ressources: "note" }) });
  const lire = ({ projet, note }) => (projet === ESPACE
    ? { texte: locales.lireTexte(note), ecrire: (texte) => writeFileSync(join(textes, "Hors projets", `${locales.lireNom(note)}.md`), texte) }
    : { texte: fiches.get(projet).texte, ecrire: (texte) => { fiches.get(projet).texte = texte; } });
  const ouvrir = () => ouvrirObsidian({
    bases, locales, activites: ouvrirActivites({ bases }), lireNom: () => "Alice", offreMandats: () => true, delai: 1, lire,
    listerFiches: () => [...fiches.values()].map(({ id, nom, domaine }) => ({ id, nom, domaine })),
    creerFiche: async (domaine, { id, nom, texte }) => {
      demandes.push(id);
      if (reglages.refus) return { erreur: reglages.refus };
      fiches.set(`p-${id}`, { id: `p-${id}`, note: id, nom, domaine, texte });
      return { projet: `p-${id}`, nom };
    },
    associer: async () => "", nommer: (id) => { const fiche = [...fiches.values()].find(({ note }) => note === id); return fiche && `${fiche.domaine}/${fiche.nom}/${fiche.nom}`; },
    actualiser: async () => {}, aOneDrive: () => reglages.onedrive !== undefined, preparerPieces: async () => ({ chemin: nuage, ...(reglages.onedrive && { adresse: reglages.onedrive }) }),
  });
  const trouver = (titre) => [...fiches.values()].find(({ nom }) => nom === titre)?.texte ?? locales.lireTexte(locales.lister().find(({ nom }) => nom.endsWith(`/${titre}`)).id);
  return { coffre, nuage, reglages, ouvrir, trouver, fiches, demandes, locales };
}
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

test("un dossier qui n'est pas un coffre de Portulan est refusé", async (t) => {
  const { nuage, ouvrir } = preparer(t);
  const obsidian = ouvrir();
  assert.notEqual(await obsidian.choisir(nuage), "");
  assert.equal(obsidian.lister(), null);
});

test("un duo devient une rencontre avec l'autre personne", () => {
  const chemin = "0. Journal/2026/2026-12/2026-12-10 Louis.md";
  const { notes: [duo] } = analyserCoffre({ notes: [{ chemin, texte: COFFRE[chemin], modification: 0 }], personne: "Alice" });
  assert.equal(duo.raison, "");
  assert.ok(decrireConversion(duo).converti.includes("Duo en rencontre"));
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
  assert.deepEqual(obsidian.lister().find(({ id }) => id === "1. Projets/Atlas").manque, ["Modifiée aussi dans Portulan"]);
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
