// Installe vraiment le serveur comme service, puis le retire. Le test modifie l'ordinateur : il est lancé seulement
// sur demande, avec les droits d'administrateur et ESSAI_SERVICE=oui, sur une machine de GitHub. Il refuse un ordinateur où Portulan est installé.
import { afterEach, test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import * as Y from "yjs";
import { calculerEmpreinte } from "../src/server/acces.js";
import { conserverNote } from "../src/server/conservation.js";
import { lireLien } from "../src/shared/lien-invitation.js";
import { accepterInvitation } from "../src/shared/projets.js";

const MAC = process.platform === "darwin";
const WINDOWS = process.platform === "win32";
const EXECUTABLE = join(import.meta.dirname, "..", "executables", WINDOWS ? "portulan-serveur.exe" : "portulan-serveur");
const situerCommande = (suffixe = "") => (WINDOWS ? `C:\\Program Files\\portulan-serveur${suffixe}\\portulan-serveur.exe` : `/usr/local/bin/portulan-serveur${suffixe}`);
const COMMANDE = situerCommande();
const RACINE = "C:\\ProgramData\\Portulan";
const DONNEES = WINDOWS ? `${RACINE}\\donnees\\portulan` : MAC ? "/usr/local/var/portulan" : "/var/lib/portulan";
const COMPTE = MAC ? "_portulan" : "portulan";

const lancer = (programme, ...options) => execFileSync(programme, options, { encoding: "utf8" });
// L'attente laisse à fetch le temps d'oublier une connexion fermée par le serveur précédent.
const demanderProjets = async (jeton, port = 4321) => {
  await attendre(100);
  return fetch(`http://127.0.0.1:${port}/projets`, { headers: { Authorization: `Bearer ${jeton}` } });
};
// Windows supprime l'exécutable installé juste après la fin de la commande, qui vient de lui.
async function verifierRetrait(commande) {
  for (let essai = 0; WINDOWS && essai < 60 && existsSync(commande); essai += 1) await attendre(500);
  assert.ok(!existsSync(commande), `encore présent : ${commande}`);
}
async function attendreFichier(chemin, contenu) {
  for (let essai = 0; essai < 60; essai += 1) {
    if (existsSync(chemin) && readFileSync(chemin, "utf8").includes(contenu)) return readFileSync(chemin, "utf8");
    await attendre(500);
  }
  throw new Error(`${chemin} ne contient pas « ${contenu} »`);
}
// Lance un fichier de commandes sous le compte réservé, à la place du service. Retourne ce qu'il a pu faire.
async function essayerDroits() {
  const journaux = `${RACINE}\\journaux\\portulan`;
  const [script, resultat, registres] = [`${journaux}\\essai.cmd`, `${journaux}\\resultat.txt`, `${DONNEES}\\registres`];
  const essais = {
    "écrire un registre": `(echo x> "${registres}\\essai.txt")`,
    "lire les accès": `type "${registres}\\acces.json" >nul`,
    "modifier les accès": `(echo x>> "${registres}\\acces.json")`,
    "supprimer les accès": `(del /f "${registres}\\acces.json" & if exist "${registres}\\acces.json" exit /b 1)`,
    "renommer les accès": `ren "${registres}\\acces.json" autre.json`,
    "renommer les registres": `ren "${registres}" autres`,
    "renommer les données": `ren "${DONNEES}" autre`,
    "modifier le code": `(echo x> "C:\\Program Files\\portulan-serveur\\essai.txt")`,
    "lire les données d'un autre groupe": `dir "${DONNEES}-autre\\*" >nul`,
  };
  mkdirSync(`${DONNEES}-autre`);
  const lignes = Object.values(essais).map((commande, rang) => `cmd /c "${commande}" && echo essai${rang}.>> resultat.txt`);
  writeFileSync(script, ["@echo off", 'cd /d "%~dp0"', "type nul> resultat.txt", ...lignes, "echo fin>> resultat.txt", ""].join("\r\n"));
  lancer("sc.exe", "stop", "portulan");
  await assert.rejects(async () => { for (;;) await demanderProjets("aucun"); });
  lancer("sc.exe", "config", "portulan", "binPath=", `C:\\Windows\\System32\\cmd.exe /c "${script}"`);
  assert.throws(() => lancer("sc.exe", "start", "portulan")); // ce n'est pas un vrai service : Windows signale un échec, mais le fichier est lancé
  const obtenu = await attendreFichier(resultat, "fin");
  // Le compte qui a créé le fichier est celui du service.
  const compte = lancer("powershell.exe", "-NoProfile", "-Command", `[IO.File]::GetAccessControl('${registres}\\essai.txt').GetOwner([Security.Principal.NTAccount]).Value`).trim();
  for (const chemin of [script, resultat, `${registres}\\essai.txt`, `${DONNEES}-autre`]) rmSync(chemin, { recursive: true, force: true });
  return { compte, reussis: Object.keys(essais).filter((_, rang) => obtenu.includes(`essai${rang}.`)) };
}
const inviter = (nom, commande = COMMANDE) => lancer(commande, "inviter", nom).match(/Jeton : (\w+)/)[1];

// Sans le journal, un échec sur une machine de GitHub demeurerait inexpliqué.
afterEach((t) => {
  const journal = `${RACINE}\\journaux\\portulan\\portulan.log`;
  if (WINDOWS && !t.passed && existsSync(journal)) console.log(readFileSync(journal, "utf8").slice(-3_000));
});

test("le service s'installe, se met à jour et se retire", { skip: process.env.ESSAI_SERVICE !== "oui", timeout: 240_000 }, async () => {
  assert.ok(!existsSync(COMMANDE) && !existsSync(DONNEES), "Portulan est déjà installé sur cet ordinateur");

  // Un dossier préparé d'avance par un autre utilisateur de Windows est refusé.
  if (WINDOWS) {
    mkdirSync(RACINE);
    lancer("icacls.exe", RACINE, "/setowner", "*S-1-5-32-545");
    assert.throws(() => lancer(EXECUTABLE, "installer"), /administrateur/);
    rmSync(RACINE, { recursive: true });
  }

  assert.match(lancer(EXECUTABLE, "installer"), /installé/);
  const alice = inviter("Alice");
  assert.equal((await demanderProjets(alice)).status, 200);

  // Le serveur fonctionne sous le compte réservé, qui ne peut modifier ni son code ni le registre.
  if (WINDOWS) {
    assert.match(lancer("sc.exe", "qc", "portulan"), /AUTO_START[\s\S]*NT SERVICE\\portulan/);
    lancer("taskkill.exe", "/F", "/IM", "portulan-serveur.exe");
    await attendreFichier(`${RACINE}\\journaux\\portulan\\portulan.log`, "Windows le relance");
    for (let essai = 0; essai < 60 && !await demanderProjets(alice).catch(() => null); essai += 1) await attendre(500);
    assert.equal((await demanderProjets(alice)).status, 200, "le service relance un serveur arrêté brusquement");
    assert.deepEqual(await essayerDroits(), { compte: "NT SERVICE\\portulan", reussis: ["écrire un registre", "lire les accès"] });
  } else {
    assert.match(lancer("ps", "-axo", "user,args"), new RegExp(`^${COMPTE.slice(0, 7)}.*portulan-serveur`, "m"));
    assert.equal(statSync(join(DONNEES, "registres", "acces.json")).uid, 0);
    for (const chemin of [join(DONNEES, "registres", "acces.json"), MAC ? "/usr/local/portulan" : "/usr/local/lib/portulan"]) {
      assert.throws(() => lancer("sudo", "-u", COMPTE, "test", "-w", chemin), `modifiable : ${chemin}`);
    }
  }

  // Une mise à jour emploie la même commande et conserve les accès.
  const registre = readFileSync(join(DONNEES, "registres", "acces.json"), "utf8");
  lancer(EXECUTABLE, "installer");
  assert.equal(readFileSync(join(DONNEES, "registres", "acces.json"), "utf8"), registre);
  assert.equal((await demanderProjets(alice)).status, 200);

  assert.match(lancer(COMMANDE, "desinstaller"), /désinstallé/);
  await assert.rejects(demanderProjets(alice));
  assert.ok(existsSync(join(DONNEES, "registres", "acces.json")));
  await verifierRetrait(COMMANDE);
});

test("l'installation reprend les notes d'un autre dossier", { skip: process.env.ESSAI_SERVICE !== "oui", timeout: 180_000 }, async () => {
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
  await verifierRetrait(COMMANDE);
  rmSync(origine, { recursive: true });
  rmSync(DONNEES, { recursive: true });
});

test("plusieurs groupes ont chacun leur serveur sur la même machine", { skip: process.env.ESSAI_SERVICE !== "oui", timeout: 480_000 }, async () => {
  const commandes = { recherche: situerCommande("-recherche"), archives: situerCommande("-archives"), verification: situerCommande("-verification") };
  for (const groupe of Object.keys(commandes)) assert.ok(!existsSync(commandes[groupe]) && !existsSync(`${DONNEES}-${groupe}`), `Le groupe « ${groupe} » est déjà installé sur cet ordinateur`);
  const installer = (groupe) => Number(lancer(EXECUTABLE, "installer", "--groupe", groupe).match(/127\.0\.0\.1:(\d+)/)[1]);

  // Le serveur crée le groupe avec le lien, puis modifie des registres que la commande de l'administrateur vient d'écrire.
  const creation = installer("creation");
  const { code } = lireLien(lancer(situerCommande("-creation"), "lien", "wss://machine.exemple.org").match(/https:\S+/)[0]);
  assert.equal(await accepterInvitation(`ws://127.0.0.1:${creation}`, { code, nom: "Alice", jeton: "a".repeat(64) }), undefined);
  assert.equal((await demanderProjets("a".repeat(64), creation)).status, 200);
  lancer(EXECUTABLE, "desinstaller", "--groupe", "creation");
  assert.ok(!existsSync(situerCommande("-creation")));
  rmSync(`${DONNEES}-creation`, { recursive: true });

  // Le lien de création s'obtient avant l'ajout d'un premier membre.
  installer("recherche");
  assert.match(lancer(commandes.recherche, "lien", "wss://machine.exemple.org:8443"), /Lien du serveur/);
  if (!WINDOWS) assert.notEqual(statSync(join(`${DONNEES}-recherche`, "registres", "invitations.json")).uid, 0, "le serveur modifie ce fichier quand la personne crée le groupe");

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
  if (!WINDOWS) {
    assert.throws(() => lancer("sudo", "-u", `${COMPTE}-recherche`, "ls", `${DONNEES}-archives`));
    lancer("sudo", "-u", `${COMPTE}-recherche`, "ls", `${DONNEES}-recherche`);
  }

  // Mettre à jour ou retirer un groupe ne touche pas aux autres.
  assert.throws(() => lancer(commandes.recherche, "installer"), /nouvel exécutable/);
  assert.equal(installer("recherche"), recherche.port);
  assert.equal((await demanderProjets(recherche.jeton, recherche.port)).status, 200);
  assert.match(lancer(commandes.recherche, "desinstaller"), /désinstallé/);
  await assert.rejects(demanderProjets(recherche.jeton, recherche.port));
  assert.ok(existsSync(join(`${DONNEES}-recherche`, "registres", "acces.json")));
  await verifierRetrait(commandes.recherche);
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
