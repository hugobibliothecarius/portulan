// Vérifie les dossiers des notes, des fichiers internes et des journaux. Tous les dossiers sont temporaires.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { ouvrirEmplacements } from "../src/main/emplacements.js";
import { decrireDossiers, situerJournaux, situerRegistre } from "../src/server/fichiers-internes.js";
import { nommerDossier as nommer } from "../src/shared/noms-dossiers.js";

const SERVEUR = "ws://a";
const ALICE = { personne: "alice", serveur: SERVEUR };
const ecrire = (chemin, contenu) => {
  mkdirSync(dirname(chemin), { recursive: true });
  writeFileSync(chemin, contenu);
};
function preparer(t) {
  const maison = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(maison, { recursive: true }));
  const [donnees, racine] = [join(maison, "application"), join(maison, "Portulan")];
  const ouvrir = (demande = ALICE, options) => ouvrirEmplacements({ accueil: maison, donnees, ...options }).ouvrir(demande);
  const nommer = (bases, nom, serveur = SERVEUR) => ecrire(situerRegistre(bases, "liste"), JSON.stringify({ [serveur]: { equipe: { nom } } }));
  return { donnees, racine, ouvrir, nommer };
}

test("le nom d'un dossier est permis par macOS, Windows et OneDrive", () => {
  assert.equal(nommer("Archives orales", "Groupe"), "Archives orales");
  assert.equal(nommer(" .Projets: a/b\\c? . ", "Groupe"), "Projets- a-b-c-");
  assert.equal(nommer("../..", "Groupe"), "-");
  assert.equal(nommer("e\u0301quipe", "Groupe"), "\u00e9quipe");
  assert.equal(nommer("con", "Groupe"), "Groupe con");
  for (const vide of [undefined, "", " .. "]) assert.equal(nommer(vide, "Groupe"), "Groupe");
});

test("le dossier s'appelle « Groupe », puis prend le nom du groupe au lancement suivant", (t) => {
  const { ouvrir, nommer, racine } = preparer(t);
  const premier = ouvrir();
  assert.deepEqual([premier.textes, premier.groupe, premier.ancienGroupe], [join(racine, "Groupe"), "Groupe", undefined]);
  ecrire(join(premier.textes, "a/Note.md"), "x");
  nommer(premier.bases, "Archives orales");
  const second = ouvrir();
  assert.deepEqual([second.groupe, second.ancienGroupe, second.bases], ["Archives orales", "Groupe", premier.bases]);
  assert.equal(readFileSync(join(racine, "Archives orales/a/Note.md"), "utf8"), "x");
  assert.equal(existsSync(join(racine, "Groupe")), false);
  assert.equal(ouvrir().ancienGroupe, undefined, "annoncé une seule fois");
});

test("un autre serveur a son propre dossier", (t) => {
  const { ouvrir, nommer, racine } = preparer(t);
  ecrire(join(ouvrir().textes, "Journal/Note.md"), "x");
  nommer(ouvrir().bases, "Archives orales");
  ouvrir();
  const autre = { ...ALICE, serveur: "ws://b" };
  const { bases } = ouvrir(autre);
  nommer(bases, "ARCHIVES ORALES", "ws://b");
  assert.equal(ouvrir(autre).groupe, "ARCHIVES ORALES (2)", "macOS et Windows ne distinguent pas les majuscules");
  assert.equal(ouvrir().groupe, "Archives orales");
  assert.ok(existsSync(join(racine, "Archives orales")));
});

test("un groupe créé à l'adresse d'un groupe supprimé ne reprend pas ses notes", (t) => {
  const maison = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(maison, { recursive: true }));
  const { ouvrir, oublier } = ouvrirEmplacements({ accueil: maison, donnees: join(maison, "application") });
  const demande = { personne: "personne", serveur: "ws://127.0.0.1:43210", nom: "Archives orales" };
  const ancien = ouvrir(demande);
  ecrire(join(ancien.textes, "Journal/Note.md"), "Note non partagée");
  assert.equal(ouvrir(demande).id, ancien.id);
  oublier("personne", demande.serveur);
  const nouveau = ouvrir(demande);
  assert.notEqual(nouveau.id, ancien.id);
  assert.equal(nouveau.groupe, "Archives orales (2)");
  assert.ok(existsSync(join(ancien.textes, "Journal/Note.md")), "les notes de l'ancien demeurent");
});

test("un changement de majuscules renomme le dossier, sans numéro", (t) => {
  const { ouvrir, nommer } = preparer(t);
  const { bases } = ouvrir();
  nommer(bases, "archives");
  mkdirSync(ouvrir().textes, { recursive: true });
  nommer(bases, "Archives");
  assert.deepEqual([ouvrir().groupe, existsSync(ouvrir().textes)], ["Archives", true]);
});

test("un groupe ne prend ni le dossier des sauvegardes ni un dossier déjà présent", (t) => {
  const { ouvrir, nommer, racine } = preparer(t);
  const { bases } = ouvrir();
  nommer(bases, "MacBook");
  assert.equal(ouvrir(ALICE, { reserves: ["macbook"] }).groupe, "MacBook (2)");
  mkdirSync(join(racine, "Budget"), { recursive: true });
  nommer(bases, "Budget");
  assert.equal(ouvrir().groupe, "Budget (2)");
});

test("plusieurs personnes sur un ordinateur ont chacune leur dossier", (t) => {
  const { ouvrir, racine } = preparer(t);
  const deux = ["alice", "benoit"].map((personne) => ouvrir({ personne, serveur: SERVEUR, estSeule: false }).textes);
  assert.deepEqual(deux, [join(racine, "alice/Groupe"), join(racine, "benoit/Groupe")]);
  assert.equal(ouvrir().textes, deux[0], "le dossier demeure le même si une seule personne reste");
});

test("un registre des groupes illisible arrête l'ouverture", (t) => {
  const { ouvrir, donnees } = preparer(t);
  ecrire(situerRegistre(donnees, "groupes"), "{");
  assert.throws(() => ouvrir(), SyntaxError);
});

test("les journaux ont le dossier prévu par le système", () => {
  assert.equal(situerJournaux({ donnees: "/d/Portulan/donnees", accueil: "/m", plateforme: "darwin" }), join("/m", "Library/Logs/Portulan"));
  assert.equal(situerJournaux({ donnees: "/d/Portulan/donnees", accueil: "/m", plateforme: "win32" }), join("/d/Portulan/journaux"));
  assert.equal(situerJournaux({ donnees: "/d/Portulan/donnees", accueil: "/m", plateforme: "darwin", estTest: true }), join("/d/Portulan/journaux"));
});

test("LISEZ-MOI.txt est écrit s'il manque ou s'il a changé", (t) => {
  const chemin = join(preparer(t).donnees, "LISEZ-MOI.txt");
  decrireDossiers(dirname(chemin));
  const texte = readFileSync(chemin, "utf8");
  for (const dossier of ["registres", "groupes", "notes", "corbeille"]) assert.match(texte, new RegExp(`^ *${dossier} : `, "m"));
  writeFileSync(chemin, "modifié");
  decrireDossiers(dirname(chemin));
  assert.equal(readFileSync(chemin, "utf8"), texte);
});

