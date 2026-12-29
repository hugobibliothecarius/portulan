// Installe vraiment le serveur comme service, puis le retire. Le test modifie l'ordinateur : il est lancé seulement
// sur demande, avec sudo et ESSAI_SERVICE=oui, sur une machine de GitHub. Il refuse un ordinateur où Portulan est installé.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import * as Y from "yjs";
import { calculerEmpreinte } from "../src/server/acces.js";
import { conserverNote } from "../src/server/conservation.js";

const MAC = process.platform === "darwin";
const EXECUTABLE = join(import.meta.dirname, "..", "executables", "portulan-serveur");
const COMMANDE = "/usr/local/bin/portulan-serveur";
const DONNEES = MAC ? "/usr/local/var/portulan" : "/var/lib/portulan";
const COMPTE = MAC ? "_portulan" : "portulan";

const lancer = (programme, ...options) => execFileSync(programme, options, { encoding: "utf8" });
// L'attente laisse à fetch le temps d'oublier une connexion fermée par le serveur précédent.
const demanderProjets = async (jeton, port = 4321) => {
  await attendre(100);
  return fetch(`http://127.0.0.1:${port}/projets`, { headers: { Authorization: `Bearer ${jeton}` } });
};
const inviter = (nom, commande = COMMANDE) => lancer(commande, "inviter", nom).match(/Jeton : (\w+)/)[1];

test("le service s'installe, se met à jour et se retire", { skip: process.env.ESSAI_SERVICE !== "oui", timeout: 180_000 }, async () => {
  assert.ok(!existsSync(COMMANDE) && !existsSync(DONNEES), "Portulan est déjà installé sur cet ordinateur");

  assert.match(lancer(EXECUTABLE, "installer"), /installé/);
  const alice = inviter("Alice");
  assert.equal((await demanderProjets(alice)).status, 200);

  // Le serveur fonctionne sous le compte réservé, qui ne peut modifier ni son code ni le registre.
  assert.match(lancer("ps", "-axo", "user,args"), new RegExp(`^${COMPTE.slice(0, 7)}.*portulan-serveur`, "m"));
  assert.equal(statSync(join(DONNEES, "registres", "acces.json")).uid, 0);
  for (const chemin of [join(DONNEES, "registres", "acces.json"), MAC ? "/usr/local/portulan" : "/usr/local/lib/portulan"]) {
    assert.throws(() => lancer("sudo", "-u", COMPTE, "test", "-w", chemin), `modifiable : ${chemin}`);
  }

  // Une mise à jour emploie la même commande et conserve les accès.
  const registre = readFileSync(join(DONNEES, "registres", "acces.json"), "utf8");
  lancer(EXECUTABLE, "installer");
  assert.equal(readFileSync(join(DONNEES, "registres", "acces.json"), "utf8"), registre);
  assert.equal((await demanderProjets(alice)).status, 200);

  assert.match(lancer(COMMANDE, "desinstaller"), /désinstallé/);
  await assert.rejects(demanderProjets(alice));
  assert.ok(existsSync(join(DONNEES, "registres", "acces.json")) && !existsSync(COMMANDE));
});

test("l'installation reprend les notes d'un autre dossier", { skip: process.env.ESSAI_SERVICE !== "oui", timeout: 120_000 }, async () => {
  rmSync(DONNEES, { recursive: true, force: true }); // données laissées par le test précédent
  const origine = mkdtempSync(join(tmpdir(), "portulan-"));
  const document = new Y.Doc();
  document.getText("contenu").insert(0, "# Plan\n");
  conserverNote(join(origine, "notes", "textes"), "n1", Y.encodeStateAsUpdate(document));
  const projets = { atelier: { nom: "Atelier", membres: { alice: "modification" } } };
  mkdirSync(join(origine, "registres"));
  writeFileSync(join(origine, "registres", "acces.json"), JSON.stringify({ personnes: { alice: { nom: "Alice", empreinte: calculerEmpreinte("jeton-alice") } }, projets }));
  writeFileSync(join(origine, "registres", "notes.json"), JSON.stringify({ n1: { projet: "atelier", nom: "plan" } }));

  const chemin = join(origine, "registres", "acces.json");
  const avant = readFileSync(chemin, "utf8");
  assert.match(lancer(EXECUTABLE, "installer", "--reprendre", origine), /est installé/);
  const { projets: [projet] } = await (await demanderProjets("jeton-alice")).json();
  assert.deepEqual(projet.notes.map(({ nom }) => nom), ["plan"]);

  // Le serveur écrit dans les données reprises : l'ouverture d'une nouvelle note y inscrit un identifiant.
  const reponse = await fetch("http://127.0.0.1:4321/notes", {
    method: "POST", headers: { Authorization: "Bearer jeton-alice" }, body: JSON.stringify({ projet: "atelier", nom: "idées" }),
  });
  assert.equal(reponse.status, 200);
  assert.match(readFileSync(join(DONNEES, "registres", "notes.json"), "utf8"), /idées/);

  assert.equal(readFileSync(chemin, "utf8"), avant, "le dossier d'origine reste intact");
  assert.throws(() => lancer(EXECUTABLE, "installer", "--reprendre", origine), /existent déjà/);
  assert.equal((await demanderProjets("jeton-alice")).status, 200, "le serveur reste en marche après un refus");
  lancer(COMMANDE, "desinstaller");
  rmSync(origine, { recursive: true });
  rmSync(DONNEES, { recursive: true });
});

test("plusieurs groupes ont chacun leur serveur sur la même machine", { skip: process.env.ESSAI_SERVICE !== "oui", timeout: 300_000 }, async () => {
  const commandes = { recherche: `${COMMANDE}-recherche`, archives: `${COMMANDE}-archives`, verification: `${COMMANDE}-verification` };
  for (const groupe of Object.keys(commandes)) assert.ok(!existsSync(commandes[groupe]) && !existsSync(`${DONNEES}-${groupe}`), `Le groupe « ${groupe} » est déjà installé sur cet ordinateur`);
  const installer = (groupe) => Number(lancer(EXECUTABLE, "installer", "--groupe", groupe).match(/127\.0\.0\.1:(\d+)/)[1]);

  // Le lien de création s'obtient avant l'ajout d'un premier membre.
  installer("recherche");
  assert.match(lancer(commandes.recherche, "lien", "wss://machine.exemple.org:8443"), /Lien du serveur/);
  assert.notEqual(statSync(join(`${DONNEES}-recherche`, "registres", "invitations.json")).uid, 0, "le serveur modifie ce fichier quand la personne crée le groupe");

  // Un serveur sans nom de groupe et deux groupes fonctionnent ensemble. Le jeton d'un groupe est refusé par les autres.
  lancer(EXECUTABLE, "installer");
  const serveurs = [
    { port: 4321, jeton: inviter("Alice") },
    { port: installer("recherche"), jeton: inviter("Alice", commandes.recherche) },
    { port: installer("archives"), jeton: inviter("Alice", commandes.archives) },
  ];
  const [, recherche, archives] = serveurs;
  assert.equal(new Set(serveurs.map(({ port }) => port)).size, 3);
  for (const { port } of serveurs) {
    for (const { port: autre, jeton } of serveurs) assert.equal((await demanderProjets(jeton, port)).status === 200, port === autre);
  }

  // Le compte d'un groupe ne lit pas les données d'un autre.
  assert.throws(() => lancer("sudo", "-u", `${COMPTE}-recherche`, "ls", `${DONNEES}-archives`));
  lancer("sudo", "-u", `${COMPTE}-recherche`, "ls", `${DONNEES}-recherche`);

  // Mettre à jour ou retirer un groupe ne touche pas aux autres.
  assert.throws(() => lancer(commandes.recherche, "installer"), /nouvel exécutable/);
  assert.equal(installer("recherche"), recherche.port);
  assert.equal((await demanderProjets(recherche.jeton, recherche.port)).status, 200);
  assert.match(lancer(commandes.recherche, "desinstaller"), /désinstallé/);
  await assert.rejects(demanderProjets(recherche.jeton, recherche.port));
  assert.ok(existsSync(join(`${DONNEES}-recherche`, "registres", "acces.json")) && !existsSync(commandes.recherche));
  assert.equal((await demanderProjets(serveurs[0].jeton)).status, 200);
  assert.equal((await demanderProjets(archives.jeton, archives.port)).status, 200);

  // Une nouvelle installation retrouve les données et le port.
  assert.equal(installer("recherche"), recherche.port);
  assert.equal((await demanderProjets(recherche.jeton, recherche.port)).status, 200);

  // Les données d'un groupe se reprennent dans un autre pendant que tous les serveurs fonctionnent : une sauvegarde est ainsi testée sans rien arrêter.
  const port = Number(lancer(EXECUTABLE, "installer", "--groupe", "verification", "--reprendre", `${DONNEES}-recherche`).match(/127\.0\.0\.1:(\d+)/)[1]);
  assert.ok(!serveurs.some((serveur) => serveur.port === port));
  assert.equal((await demanderProjets(recherche.jeton, port)).status, 200);
  lancer(commandes.verification, "desinstaller");

  lancer(EXECUTABLE, "desinstaller", "--groupe", "recherche");
  lancer(commandes.archives, "desinstaller");
  assert.equal((await demanderProjets(serveurs[0].jeton)).status, 200);
  lancer(COMMANDE, "desinstaller");
  for (const suffixe of ["", "-recherche", "-archives", "-verification"]) rmSync(DONNEES + suffixe, { recursive: true });
});
