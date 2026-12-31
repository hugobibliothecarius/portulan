// Vérifie les profils des membres : textes, photo, demandes refusées et suppression au départ d'une personne.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { calculerEmpreinte } from "../src/server/acces.js";
import { lireTexte, remplacerFichier } from "../src/server/conservation.js";
import { corrigerReglages, LIVREES } from "../src/shared/listes-equipe.js";
import { attribuerValeur, creerMandat, creerProjet, demanderProjets, modifierPhoto, modifierProfil, modifierReglages, modifierRole, retirerMembre } from "../src/shared/projets.js";
import { attribuerValeur as conserverValeur, corrigerProfil, estPhoto, lireProfils, modifierPhoto as conserverPhoto, modifierProfil as conserverProfil, supprimerProfil, verifierProfil } from "../src/server/profils.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4395;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const SERVEUR = join(import.meta.dirname, "..", "src", "server", "serveur.js");
const VIDE = { fonction: "", unite: "", organisation: "", courriel: "", presentation: "" };
const creerPhoto = (longueur) => `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff]), Buffer.alloc(longueur)]).toString("base64")}`;

function creerDossier(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  return donnees;
}

test("un profil conserve la photo quand ses textes changent, et l'inverse", (t) => {
  const donnees = creerDossier(t);
  assert.deepEqual(lireProfils(donnees), {}, "sans profils.json");
  conserverProfil(donnees, "alice", { ...VIDE, fonction: "Archiviste" });
  conserverPhoto(donnees, "alice", creerPhoto(10));
  conserverProfil(donnees, "alice", { ...VIDE, unite: "Archives sonores" });
  conserverProfil(donnees, "benoit", { ...VIDE, fonction: "Photographe" });
  assert.deepEqual(lireProfils(donnees), { alice: { unite: "Archives sonores", photo: creerPhoto(10) }, benoit: { fonction: "Photographe" } });
  conserverPhoto(donnees, "alice", null);
  assert.deepEqual(lireProfils(donnees).alice, { unite: "Archives sonores" });
  conserverValeur(donnees, "alice", "Son");
  conserverProfil(donnees, "alice", { ...VIDE, unite: "Archives" });
  assert.deepEqual(lireProfils(donnees).alice, { unite: "Archives", attribution: "Son" }, "la valeur attribuée demeure");
  conserverValeur(donnees, "alice", "");
  assert.deepEqual(lireProfils(donnees).alice, { unite: "Archives" });
  supprimerProfil(donnees, "alice");
  assert.deepEqual(Object.keys(lireProfils(donnees)), ["benoit"]);
  for (const abime of ["", "[]", '{ "alice": 1 }']) {
    remplacerFichier(situerRegistre(donnees, "profils"), abime);
    assert.throws(() => conserverPhoto(donnees, "benoit", null), undefined, "un fichier abîmé n'est jamais remplacé");
  }
});

test("un texte trop long, une adresse et une image invalides sont refusés", () => {
  assert.deepEqual(corrigerProfil({ ...VIDE, fonction: "  Chargée   de projet ", autre: "x" }), { ...VIDE, fonction: "Chargée de projet" });
  assert.equal(corrigerProfil({ fonction: "Archiviste" }), null);
  assert.equal(verifierProfil({ ...VIDE, courriel: "alice.martin@exemple.org" }), "");
  for (const courriel of ["alice", "alice@exemple.org?bcc=autre@exemple.org", "a b@exemple.org"]) assert.match(verifierProfil({ ...VIDE, courriel }), /courriel/);
  assert.match(verifierProfil({ ...VIDE, fonction: "a".repeat(101) }), /100 caractères/);

  assert.equal(estPhoto(creerPhoto(1000)), true);
  assert.equal(estPhoto(creerPhoto(40_000)), false, "trop lourde");
  for (const photo of [undefined, "", "https://exemple.org/a.jpg", creerPhoto(3).replace("jpeg", "svg+xml"), `data:image/jpeg;base64,${Buffer.from("<svg>").toString("base64")}`, `${creerPhoto(3)}" onerror="`]) assert.equal(estPhoto(photo), false);
});

test("chaque membre modifie son profil, tous le voient, et il est supprimé à son départ", { timeout: 15_000 }, async (t) => {
  const donnees = creerDossier(t);
  const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy") }, projets: {} }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Équipe", proprietaire: "alice", administrateurs: [], retires: [] }));
  const serveur = spawn(process.execPath, [SERVEUR], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => { serveur.kill(); await once(serveur, "exit"); });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  const lireEquipe = async (id) => (await demanderProjets(ADRESSE, `jeton-${id}`)).equipe;

  assert.equal((await lireEquipe("benoit")).id, "benoit");
  assert.deepEqual((await lireEquipe("alice")).membres.map(({ profil }) => profil), [{}, {}]);
  // La demande ne peut pas désigner quelqu'un d'autre.
  assert.equal(await modifierProfil(ADRESSE, "jeton-benoit", { ...VIDE, id: "alice", fonction: "Photographe" }), undefined);
  assert.equal(await modifierPhoto(ADRESSE, "jeton-benoit", { photo: creerPhoto(20_000) }), undefined);
  assert.deepEqual((await lireEquipe("alice")).membres.map(({ profil }) => profil), [{}, { fonction: "Photographe", photo: creerPhoto(20_000) }]);
  assert.match(await modifierProfil(ADRESSE, "jeton-benoit", { fonction: "Photographe" }), /incomplète/);
  assert.match(await modifierProfil(ADRESSE, "jeton-benoit", { ...VIDE, courriel: "benoit" }), /courriel/);
  for (const photo of [undefined, "data:image/svg+xml,<svg/>", creerPhoto(60_000)]) assert.match(await modifierPhoto(ADRESSE, "jeton-benoit", { photo }), /photo/);
  assert.match(await modifierProfil(ADRESSE, "jeton-inconnu", VIDE), /./);

  // Une valeur est attribuée par le propriétaire et les administrateurs seulement.
  const attribuer = (qui, id, valeur) => attribuerValeur(ADRESSE, `jeton-${qui}`, { id, valeur });
  const lireValeurs = async () => (await lireEquipe("benoit")).membres.map(({ profil }) => profil.attribution);
  assert.match(await attribuer("alice", "benoit", "Son"), /n'est plus disponible/, "aucun champ attribué aux membres");
  const champs = [...LIVREES.projets.champs, { cle: "specialite", nom: "Spécialité", type: "Sélection unique", membres: true, valeurs: [{ nom: "Son" }, { nom: "Image" }, { nom: "Externe", projetsSeulement: true }] }];
  assert.equal(await modifierReglages(ADRESSE, "jeton-alice", { reglages: corrigerReglages({ projets: { champs } }), avant: {} }), undefined);
  assert.match(await attribuer("benoit", "benoit", "Son"), /Seuls le propriétaire/);
  for (const valeur of ["Externe", "Inconnue"]) assert.match(await attribuer("alice", "benoit", valeur), /n'est plus disponible/);
  assert.match(await attribuer("alice", "inconnu", "Son"), /plus membre/);
  assert.match(await attribuer("alice", "benoit", 1), /incomplète/);
  assert.equal(await attribuer("alice", "benoit", "Image"), undefined);
  assert.equal(await attribuer("alice", "alice", "Son"), undefined);
  assert.deepEqual(await lireValeurs(), ["Son", "Image"]);
  // Un projet ou un mandat est créé avec la valeur choisie, sinon avec celle de la personne.
  const creer = async (action, qui, texte) => {
    const id = randomUUID();
    const { erreur } = await action(ADRESSE, `jeton-${qui}`, { id, nom: `Titre ${id}`, texte });
    return erreur ?? lireTexte(join(donnees, "notes", "textes"), id).match(/^specialite: (.*)$/m)[1];
  };
  // Une autre personne peut être responsable : la valeur est alors la sienne, et celle qui crée la note conserve l'accès.
  const autre = randomUUID();
  assert.equal((await creerMandat(ADRESSE, "jeton-benoit", { id: autre, nom: "Prêt", texte: "", responsable: "alice" })).erreur, undefined);
  assert.match(lireTexte(join(donnees, "notes", "textes"), autre), /^specialite: Son$/m);
  const pret = Object.values(JSON.parse(readFileSync(situerRegistre(donnees, "projets"), "utf8"))).find(({ nom }) => nom === "Prêt");
  assert.deepEqual([pret.responsable, pret.membres], ["alice", { alice: "modification", benoit: "modification" }]);
  assert.match((await creerMandat(ADRESSE, "jeton-benoit", { id: randomUUID(), nom: "Prêt", texte: "", responsable: "alice" })).erreur, /Alice Martin a déjà un mandat/);
  assert.match((await creerProjet(ADRESSE, "jeton-benoit", { id: randomUUID(), nom: "Autre", texte: "", responsable: "inconnu" })).erreur, /plus membre/);
  const ecrire = (valeur) => `---\ntype: projet\nspecialite: ${valeur}\n---\n`;
  assert.deepEqual([await creer(creerProjet, "alice", ""), await creer(creerMandat, "alice", "")], ["Son", "Son"]);
  assert.deepEqual([await creer(creerProjet, "alice", ecrire("Externe")), await creer(creerProjet, "alice", ecrire("Inconnue"))], ["Externe", "Son"]);
  assert.deepEqual([await creer(creerMandat, "alice", ecrire("Image")), await creer(creerMandat, "alice", ecrire("Externe"))], ["Image", "Son"], "une valeur réservée aux projets n'est pas celle d'un mandat");
  assert.match(await creer(creerMandat, "alice", "---\ntype: [\n---\n"), /illisible/);

  assert.equal(await modifierProfil(ADRESSE, "jeton-benoit", { ...VIDE, attribution: "Son" }), undefined);
  assert.deepEqual(await lireValeurs(), ["Son", "Image"], "la personne ne la change pas");
  assert.equal(await modifierRole(ADRESSE, "jeton-alice", { id: "benoit", role: "administrateur" }), undefined);
  assert.equal(await attribuer("benoit", "alice", ""), undefined, "un administrateur, pour le propriétaire");
  assert.deepEqual(await lireValeurs(), [undefined, "Image"]);
  for (const action of [creerProjet, creerMandat]) assert.match(await creer(action, "alice", ""), /Le champ « Attribution » est vide.* Choisissez-en une dans les réglages/, "la propriétaire peut le faire");
  assert.equal(await creer(creerProjet, "alice", ecrire("Image")), "Image");

  assert.equal(await retirerMembre(ADRESSE, "jeton-alice", { id: "benoit" }), undefined);
  assert.deepEqual(JSON.parse(readFileSync(situerRegistre(donnees, "profils"), "utf8")), {});
});
