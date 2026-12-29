// Vérifie la copie de la sauvegarde d'un serveur dédié chez le propriétaire : contenu, remplacement, 30 conservées, échecs et droits.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { setTimeout as attendre } from "node:timers/promises";
import { calculerEmpreinte } from "../src/server/acces.js";
import { ouvrirCopieServeur } from "../src/main/copie-serveur.js";
import { demanderProjets, demanderSauvegarde } from "../src/shared/projets.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerDossierSauvegarde, situerRegistre } from "../src/server/fichiers-serveur.js";

function creerDossier(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true, force: true }));
  return dossier;
}
// Serveur simulé : son archive a trois parties.
function preparer(t) {
  const racine = creerDossier(t);
  const [bases, dossier] = [join(racine, "bases"), join(racine, "OneDrive")];
  mkdirSync(dossier);
  const serveur = { nom: "Archives orales 2026-12-01.zip", date: "2026-12-01T10:00:00Z", contenu: Buffer.from("abcdefgh"), demandes: [] };
  const demander = async (demande) => {
    serveur.demandes.push(demande.action);
    if (serveur.coupures > 0) return { erreur: "Hors ligne", estCoupee: Boolean(serveur.coupures--) };
    if (serveur.estLisible) return { estLisible: true };
    if (demande.action === "lire") return demande.date === serveur.date ? { contenu: serveur.contenu.subarray(demande.debut, demande.debut + 3).toString("base64") } : { erreur: "changée" };
    if (!serveur.nom) return {};
    if (demande.connue === serveur.date) return { date: serveur.date };
    return { date: serveur.date, nom: serveur.nom, taille: serveur.contenu.length, empreinte: serveur.empreinte ?? createHash("sha256").update(serveur.contenu).digest("hex") };
  };
  const ouvrir = () => ouvrirCopieServeur({ bases, demander, situer: (choisi) => join(choisi, "Portulan", "Serveur"), estChiffree: () => serveur.estChiffree ?? true, surChangement() {} });
  const lister = () => (existsSync(join(dossier, "Portulan")) ? readdirSync(join(dossier, "Portulan", "Serveur")).sort() : []);
  return { dossier, serveur, ouvrir, lister };
}

test("la sauvegarde est copiée dans le dossier choisi, une seule fois, et rien ne l'est sans ce choix", async (t) => {
  const { dossier, serveur, ouvrir, lister } = preparer(t);
  await ouvrir().copier();
  assert.deepEqual(serveur.demandes, []);
  await ouvrir().choisir(dossier);
  assert.deepEqual(lister(), ["Archives orales 2026-12-01.zip"]);
  assert.equal(readFileSync(join(dossier, "Portulan", "Serveur", lister()[0]), "utf8"), "abcdefgh");
  serveur.demandes = [];
  const copie = ouvrir();
  await copie.copier();
  assert.deepEqual(serveur.demandes, ["decrire"]);
  assert.equal(copie.lire().dossier, dossier);
  rmSync(join(dossier, "Portulan", "Serveur", lister()[0]));
  await copie.copier();
  assert.equal(lister().length, 1, "une copie retirée est créée de nouveau");
  await copie.choisir(null);
  assert.equal(copie.lire().dossier, undefined);
  assert.equal(lister().length, 1, "les copies demeurent");
});

test("la copie du jour est remplacée, 30 sont conservées, et les fichiers d'un autre groupe demeurent", async (t) => {
  const { dossier, serveur, ouvrir, lister } = preparer(t);
  mkdirSync(join(dossier, "Portulan", "Serveur"), { recursive: true });
  const autre = join(dossier, "Portulan", "Serveur", serveur.nom);
  writeFileSync(autre, "autre groupe");
  const copie = ouvrir();
  await copie.choisir(dossier);
  Object.assign(serveur, { date: "2026-12-01T11:00:00Z", contenu: Buffer.from("nouveau") });
  await copie.copier();
  assert.deepEqual(lister(), ["Archives orales 2026-12-01 (2).zip", "Archives orales 2026-12-01.zip"]);
  assert.equal(readFileSync(join(dossier, "Portulan", "Serveur", lister()[0]), "utf8"), "nouveau");
  for (let jour = 2; jour <= 31; jour += 1) {
    const date = `2026-12-${String(jour).padStart(2, "0")}`;
    Object.assign(serveur, { nom: `Archives orales ${date}.zip`, date });
    await copie.copier();
  }
  assert.equal(lister().length, 31, "30 copies, et le fichier de l'autre groupe");
  assert.equal(readFileSync(autre, "utf8"), "autre groupe");
});

test("un échec est signalé avec sa cause, puis oublié après un essai réussi", async (t) => {
  t.mock.method(console, "error", () => {});
  const { dossier, serveur, ouvrir, lister } = preparer(t);
  const copie = ouvrir();
  serveur.estLisible = true;
  await copie.choisir(dossier);
  assert.equal(copie.lire().probleme, "lisible");
  serveur.estLisible = false;
  serveur.estChiffree = false; // le serveur se trompe : l'application vérifie aussi
  await copie.copier();
  assert.equal(copie.lire().probleme, "lisible");
  assert.deepEqual(lister(), []);
  serveur.estChiffree = true;
  serveur.empreinte = "autre";
  await copie.copier();
  assert.equal(copie.lire().probleme, "echec");
  assert.deepEqual(lister(), [], "aucun fichier incomplet");
  delete serveur.empreinte;
  serveur.coupures = 2; // une réponse perdue est redemandée
  await copie.copier();
  assert.equal(copie.lire().probleme, undefined);
  assert.equal(lister().length, 1);
  renameSync(dossier, `${dossier}-absent`);
  await copie.copier();
  assert.equal(copie.lire().probleme, "introuvable");
  assert.ok(copie.lire().date, "la date de la dernière copie demeure");
  assert.ok(!existsSync(dossier), "le dossier d'un disque débranché n'est pas créé");
  renameSync(`${dossier}-absent`, dossier);
  serveur.coupures = 9;
  await copie.copier();
  assert.equal(copie.lire().probleme, "introuvable", "sans réponse du serveur, rien ne change");
});

test("un nom de fichier qui sort du dossier est refusé", async (t) => {
  t.mock.method(console, "error", () => {});
  const { dossier, serveur, ouvrir, lister } = preparer(t);
  for (const nom of ["../ailleurs.zip", "a\\b.zip", "script.sh"]) {
    serveur.nom = nom;
    const copie = ouvrir();
    await copie.choisir(dossier);
    assert.equal(copie.lire().probleme, "echec", nom);
  }
  assert.deepEqual(lister(), []);
});

test("le serveur donne sa sauvegarde au propriétaire seulement, et jamais sans chiffrement", async (t) => {
  const [donnees, archives] = [creerDossier(t), creerDossier(t)];
  const personne = (id) => ({ nom: id, empreinte: calculerEmpreinte(`jeton-${id}`) });
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: personne("alice"), benoit: personne("benoit") }, projets: {} }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: ["benoit"], retires: [] }));
  writeFileSync(situerDossierSauvegarde(donnees), `${archives}\n`);
  const adresse = "ws://127.0.0.1:4467";
  const processus = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT: "4467", DONNEES: donnees } });
  let journal = "";
  processus.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => { processus.kill(); await once(processus, "exit"); });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  const demander = (id, demande) => demanderSauvegarde(adresse, `jeton-${id}`, demande);
  assert.match((await demander("benoit", { action: "decrire" })).erreur, /propriétaire/);
  assert.deepEqual(await demander("alice", { action: "decrire" }), {});
  assert.deepEqual(await demander("alice", { action: "reessayer" }), {});
  assert.equal(readdirSync(archives).length, 1);
  assert.deepEqual(await demander("alice", { action: "decrire" }), { estLisible: true });
  assert.match((await demander("alice", { action: "lire", date: "autre", debut: 0 })).erreur, /changé/);
  assert.match((await demander("alice", { action: "inconnue" })).erreur, /incomplète/);
  const lireDossier = async (id) => (await demanderProjets(adresse, `jeton-${id}`)).equipe.sauvegarde.dossier;
  assert.equal(await lireDossier("alice"), archives);
  assert.equal(await lireDossier("benoit"), undefined);
});
