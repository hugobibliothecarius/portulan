// Vérifie le dossier de code et le répertoire GitHub d'un projet. git et gh sont remplacés par une fonction : rien n'est envoyé.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirIntegrations } from "../src/main/dossiers-synchronises.js";
import { GITIGNORE, nommerRepertoire, ouvrirGitHub } from "../src/main/github.js";

const PROJET = { cle: "p1", nom: "Guide d'entrevue" };
const refuser = (avis, code = 1) => { throw Object.assign(new Error("échec"), { avis, code }); };

// echouer(commande, valeurs) : rejette une commande.
function preparer(t, { echouer = () => {}, trouver = () => "gh", estActif = true } = {}) {
  const accueil = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(accueil, { recursive: true }));
  t.mock.method(console, "error", () => {});
  const racine = join(accueil, "Developer");
  mkdirSync(racine);
  const appels = [];
  const executer = async (commande, valeurs) => {
    appels.push([commande, ...valeurs].join(" ").replaceAll(accueil, "~"));
    echouer(commande, valeurs);
    return "alice";
  };
  const github = ouvrirGitHub({ integrations: ouvrirIntegrations(accueil), trouver, executer, accueil });
  if (estActif) assert.equal(github.activer({ dossier: racine, compte: "exemple" }), "");
  return { appels, github, racine, dossier: join(racine, "guide_d_entrevue") };
}

test("Le nom du répertoire est en minuscules, sans accents ni espaces", () => {
  assert.equal(nommerRepertoire("Guide d\u2019entrevue : l'été"), "guide_d_entrevue_l_ete");
  assert.equal(nommerRepertoire("Œuvres"), "oeuvres");
  assert.equal(nommerRepertoire("../.. ; rm"), "rm");
  assert.equal(nommerRepertoire("a".repeat(150)).length, 100);
});

test("Le dossier de code et le répertoire privé sont créés, avec un envoi du seul fichier .gitignore", async (t) => {
  const { appels, github, dossier } = preparer(t);
  assert.deepEqual(github.annoncer(PROJET), { dossier: "Developer", nom: "guide_d_entrevue", compte: "exemple", visibilite: "prive" });
  assert.deepEqual(await github.creer(PROJET), { adresse: "https://github.com/exemple/guide_d_entrevue" });
  assert.deepEqual(appels, [
    "git -C ~/Developer/guide_d_entrevue init -b main",
    "git -C ~/Developer/guide_d_entrevue add .gitignore",
    "git -C ~/Developer/guide_d_entrevue commit -m Création du projet",
    "gh repo create exemple/guide_d_entrevue --private --source ~/Developer/guide_d_entrevue --remote origin --push",
  ]);
  assert.equal(readFileSync(join(dossier, ".gitignore"), "utf8"), GITIGNORE);
});

test("Un répertoire public vient d'un réglage ou d'un choix, et une autre valeur est refusée", async (t) => {
  const { appels, github, racine } = preparer(t);
  assert.match(github.activer({ dossier: racine, compte: "exemple", visibilite: "--public" }), /visibilité/);
  assert.match((await github.creer(PROJET, "--push")).erreur, /visibilité/);
  assert.equal(github.activer({ dossier: racine, compte: "exemple", visibilite: "public" }), "");
  await github.creer(PROJET);
  assert.match(appels.at(-1), / --public /);
  await github.creer({ cle: "p2", nom: "Autre" }, "prive");
  assert.match(appels.at(-1), / --private /);
});

test("Un dossier qui existe déjà n'est pas modifié, et rien n'est envoyé", async (t) => {
  const { appels, github, dossier } = preparer(t);
  mkdirSync(dossier);
  assert.match((await github.creer(PROJET)).erreur, /existe déjà/);
  assert.deepEqual(appels, []);
  assert.equal(existsSync(join(dossier, ".gitignore")), false);
});

test("Après un refus de GitHub, le dossier créé est retiré : un nouvel essai est possible", async (t) => {
  for (const [avis, code, motif] of [["GraphQL: Name already exists on this account", 1, /a déjà ce nom/], ["To get started, run: gh auth login", 4, /n'est pas connecté/], ["réseau", 1, /n'a pas créé/]]) {
    const { github, dossier } = preparer(t, { echouer: (commande) => commande === "gh" && refuser(avis, code) });
    assert.match((await github.creer(PROJET)).erreur, motif);
    assert.equal(existsSync(dossier), false);
  }
});

test("Si seul l'envoi échoue, le répertoire et son dossier demeurent", async (t) => {
  const envoi = preparer(t, { echouer: (commande, valeurs) => valeurs[1] === "create" && refuser("failed to push") });
  const reponse = await envoi.github.creer(PROJET);
  assert.equal(reponse.adresse, "https://github.com/exemple/guide_d_entrevue");
  assert.match(reponse.avis, /premier envoi n'est pas fait/);
  assert.equal(existsSync(envoi.dossier), true);
  const commit = preparer(t, { echouer: (commande, valeurs) => valeurs.includes("commit") && refuser("Please tell me who you are") });
  assert.match((await commit.github.creer(PROJET)).avis, /premier envoi/);
  assert.doesNotMatch(commit.appels.at(-1), /--push/);
});

test("Un double clic ne crée qu'un répertoire", async (t) => {
  const { appels, github } = preparer(t);
  const reponses = await Promise.all([github.creer(PROJET), github.creer(PROJET)]);
  assert.equal(reponses.filter(({ adresse }) => adresse).length, 1);
  assert.equal(appels.filter((appel) => appel.startsWith("gh")).length, 1);
});

test("L'activation vérifie gh, le dossier et le compte, et ses réglages sont repris", async (t) => {
  const { github, racine, appels } = preparer(t, { estActif: false });
  assert.match((await github.creer(PROJET)).erreur, /pas activé/);
  assert.match(github.activer({ dossier: tmpdir(), compte: "exemple" }), /pas disponible/);
  assert.match(github.activer({ dossier: racine, compte: "--public" }), /compte GitHub/);
  assert.match(github.activer({ dossier: "", compte: "exemple" }), /Aucun dossier/);
  assert.equal(github.activer({ dossier: tmpdir(), compte: "exemple" }, () => true), "");
  github.desactiver();
  assert.deepEqual(github.lire().precedent, { dossier: tmpdir(), compte: "exemple", visibilite: "prive" });
  assert.equal(github.activer(github.lire().precedent), "");
  assert.deepEqual(await github.lireCompte(), { compte: "alice" });
  assert.deepEqual(appels, ["gh api user --jq .login"]);
  assert.match(preparer(t, { estActif: false, trouver: () => undefined }).github.activer({ dossier: racine, compte: "exemple" }), /pas installé/);
});
