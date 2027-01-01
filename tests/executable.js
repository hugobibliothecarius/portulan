// Vérifie que l'exécutable du serveur démarre et répond. Le test est ignoré tant que l'exécutable n'est pas créé.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { NtExecutable, NtExecutableResource, Resource } from "resedit";
import * as Y from "yjs";
import { calculerEmpreinte } from "../src/server/acces.js";
import { lireTexte } from "../src/server/conservation.js";
import { relierFenetre } from "../src/server/fenetre.js";

const PORT = 4397;
const NOM = process.platform === "win32" ? "portulan-serveur.exe" : "portulan-serveur";
const EXECUTABLE = join(import.meta.dirname, "..", "executables", NOM);

// D'autres messages, comme « Données créées », précèdent l'ouverture du port.
async function attendrePret(sortie) {
  let recu = "";
  for await (const texte of sortie.setEncoding("utf8").iterator({ destroyOnReturn: false })) {
    recu += texte;
    if (recu.includes("Serveur prêt")) return;
  }
  throw new Error("L'exécutable n'a pas annoncé qu'il est prêt");
}

test("l'exécutable contient les licences de Portulan, de Node.js et des bibliothèques", { skip: !existsSync(EXECUTABLE) }, () => {
  const textes = execFileSync(EXECUTABLE, ["licences"], { encoding: "utf8", maxBuffer: 10_000_000 });
  for (const nom of ["Portulan", "Node.js", "@hocuspocus/server", "yjs", "yaml", "fflate"]) assert.ok(textes.includes(`==== ${nom}`), nom);
});

test("l'exécutable a l'icône et le nom de Portulan sous Windows", { skip: process.platform !== "win32" || !existsSync(EXECUTABLE) }, () => {
  const { entries } = NtExecutableResource.from(NtExecutable.from(readFileSync(EXECUTABLE), { ignoreCert: true })); // l'exécutable est signé avant ce test
  const [groupe] = Resource.IconGroupEntry.fromEntries(entries);
  assert.deepEqual(groupe.icons.map(({ width }) => width || 256), [16, 20, 24, 32, 40, 48, 64, 128, 256]); // 0 : 256 pixels
  const [informations] = Resource.VersionInfo.fromEntries(entries);
  assert.equal(informations.getStringValues(informations.getAllLanguagesForStringValues()[0]).FileDescription, "Serveur de Portulan");
});

const PROGRAMME = join(import.meta.dirname, "..", "executables", "portulan-service.exe");
test("la fenêtre d'installation affiche un écran, puis se ferme", { skip: process.platform !== "win32" || !existsSync(PROGRAMME), timeout: 30_000 }, async () => {
  const fenetre = relierFenetre(PROGRAMME, ["--suite"]);
  const clic = fenetre.attendre();
  fenetre.afficher({ titre: "Essai", champ: { libelle: "Adresse", valeur: "é", modifiable: true }, copier: "Copier", note: "Note", lien: { texte: "Guide", adresse: "https://exemple.org" }, principal: "Continuer", bouclier: true, fermer: "Fermer" });
  await attendre(2_000); // une erreur d'affichage fermerait le programme avec un autre code
  assert.equal(await fenetre.fermer(), 0);
  assert.equal(await clic, null);
});

// Service de Windows : la fin de l'entrée remplace le signal d'arrêt. Sans exécutable, le code du serveur est testé.
test("la fin de l'entrée arrête le serveur, qui écrit d'abord les dernières modifications", { timeout: 15_000 }, async (t) => {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  mkdirSync(join(donnees, "registres"));
  writeFileSync(join(donnees, "registres", "acces.json"), JSON.stringify({ personnes: { alice: { nom: "Alice", empreinte: calculerEmpreinte("jeton-alice") } }, projets: { atelier: { nom: "Atelier", membres: { alice: "modification" } } } }));
  writeFileSync(join(donnees, "registres", "notes.json"), JSON.stringify({ n1: { projet: "atelier", nom: "plan" } }));
  const commande = existsSync(EXECUTABLE) ? [EXECUTABLE] : [process.execPath, join(import.meta.dirname, "..", "src", "server", "serveur.js")];
  const serveur = spawn(commande[0], commande.slice(1), { env: { ...process.env, PORT, DONNEES: donnees, ARRET: "entree" } });
  t.after(() => serveur.kill());
  await attendrePret(serveur.stdout);
  const document = new Y.Doc();
  const connexion = new HocuspocusProvider({ url: `ws://127.0.0.1:${PORT}`, name: "atelier/n1", document, token: "jeton-alice" });
  t.after(() => connexion.destroy());
  const attendreEtat = async (condition) => { for (let essai = 0; !condition(); essai += 1) { assert.ok(essai < 250, "aucune synchronisation"); await attendre(20); } };
  await attendreEtat(() => connexion.synced);
  document.getText("contenu").insert(0, "Dernière phrase");
  await attendreEtat(() => !connexion.hasUnsyncedChanges);
  serveur.stdin.end();
  const [code] = await once(serveur, "exit");
  assert.equal(code, 0);
  assert.equal(lireTexte(join(donnees, "notes", "textes"), "n1"), "Dernière phrase");
});

test("l'exécutable démarre et répond", { skip: !existsSync(EXECUTABLE), timeout: 30_000 }, async () => {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  const env = { ...process.env, PORT, DONNEES: dossier };
  const serveur = spawn(EXECUTABLE, [], { env }); // premier lancement : le dossier est vide
  try {
    await Promise.race([
      attendrePret(serveur.stdout),
      once(serveur, "exit").then(() => { throw new Error("L'exécutable s'est arrêté"); }),
    ]);
    const reponse = await fetch(`http://127.0.0.1:${PORT}`);
    assert.match(await reponse.text(), /Hocuspocus/);
    const refus = await fetch(`http://127.0.0.1:${PORT}/projets`, { headers: { Authorization: "Bearer inconnu" } });
    assert.equal(refus.status, 401);
    const [, jeton] = execFileSync(EXECUTABLE, ["inviter", "Zoé Côté"], { env, encoding: "utf8" }).match(/Jeton : (\w+)/);
    const acces = await fetch(`http://127.0.0.1:${PORT}/projets`, { headers: { Authorization: `Bearer ${jeton}` } });
    const { nom, projets } = await acces.json();
    assert.deepEqual({ nom, projets }, { nom: "Zoé Côté", projets: [] });
  } finally {
    if (serveur.exitCode === null) {
      serveur.kill();
      await once(serveur, "exit");
    }
    rmSync(dossier, { recursive: true });
  }
});
