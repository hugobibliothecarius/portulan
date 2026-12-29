// Vérifie l'archive des notes et son dépôt dans le dossier choisi. Tous les dossiers sont temporaires.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { unzipSync } from "fflate";
import { ouvrirActivites } from "../src/main/activites.js";
import { archiver, ecrireArchive } from "../src/main/archive.js";
import { decrireLieux, ouvrirSauvegarde, trouverDossiers } from "../src/main/sauvegarde.js";

function preparer(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const [textes, bases, nuage, maison] = ["alice", "bases", "OneDrive", "maison"].map((nom) => join(racine, nom));
  for (const dossier of [join(textes, "Hors projets/Journal"), join(textes, "balado"), bases, nuage, maison]) mkdirSync(dossier, { recursive: true });
  writeFileSync(join(textes, "Hors projets/Journal/Évènement à venir.md"), "Texte accentué : é, œ, «\u00a0»");
  writeFileSync(join(textes, "balado/Balado.md"), "# Balado");
  let changements = 0;
  const ouvrir = () => ouvrirSauvegarde({ textes, bases, surChangement: () => { changements += 1; }, trouver: () => [{ nom: "OneDrive", chemin: nuage }, { nom: "Cet appareil", chemin: maison, estDefaut: true }] });
  const lister = (dossier = nuage) => readdirSync(dossier, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => join(e.parentPath, e.name));
  return { racine, textes, nuage, maison, ouvrir, lister, compter: () => changements };
}
const lireArchive = (chemin) => Object.fromEntries(Object.entries(unzipSync(readFileSync(chemin))).map(([nom, octets]) => [nom, new TextDecoder().decode(octets)]));

test("l'archive contient les fichiers .md avec leurs dossiers, accents compris, et rien d'autre", async (t) => {
  const { textes, nuage } = preparer(t);
  writeFileSync(join(textes, "image.png"), "x");
  mkdirSync(join(textes, ".caché"));
  writeFileSync(join(textes, ".caché/Note.md"), "x");
  const cible = join(nuage, "a", "Portulan 2026-12-24.zip");
  assert.equal(await archiver({ textes, cible, nombre: 30 }), 2, "dans un fil séparé");
  assert.deepEqual(lireArchive(cible), { "Hors projets/Journal/Évènement à venir.md": "Texte accentué : é, œ, «\u00a0»", "balado/Balado.md": "# Balado" });
  assert.deepEqual(readdirSync(join(nuage, "a")), ["Portulan 2026-12-24.zip"], "aucun fichier partiel");
});

test("les archives les plus anciennes sont retirées, sans toucher aux autres fichiers", (t) => {
  const { textes, nuage } = preparer(t);
  writeFileSync(join(nuage, "Budget.zip"), "x");
  for (const jour of ["20", "21", "22", "23"]) ecrireArchive({ textes, cible: join(nuage, `Portulan 2026-12-${jour}.zip`), nombre: 3 });
  assert.deepEqual(readdirSync(nuage).sort(), ["Budget.zip", "Portulan 2026-12-21.zip", "Portulan 2026-12-22.zip", "Portulan 2026-12-23.zip"]);
});

test("la sauvegarde commence sur l'ordinateur, sans rien en ligne ni aucun avis", async (t) => {
  const { ouvrir, lister, maison, compter } = preparer(t);
  const sauvegarde = ouvrir();
  await sauvegarde.sauvegarder();
  assert.equal(lister(maison).length, 1);
  assert.deepEqual(lister(), [], "rien dans OneDrive");
  assert.deepEqual([sauvegarde.lireAvis(), compter()], ["", 0]);
});

test("un choix change l'emplacement, et « Désactivé » est conservé", async (t) => {
  const { ouvrir, lister, maison, nuage, textes } = preparer(t);
  const sauvegarde = ouvrir();
  await sauvegarde.sauvegarder();
  assert.equal(await sauvegarde.choisir(nuage), "");
  assert.deepEqual([lister().length, lister(maison).length], [1, 1], "l'archive déjà créée reste");
  assert.equal(await sauvegarde.choisir(null), "");
  writeFileSync(join(textes, "balado/Balado.md"), "# Autre");
  const suivante = ouvrir();
  rmSync(lister(maison)[0]);
  await suivante.sauvegarder();
  assert.deepEqual([lister(maison).length, suivante.lire().dossier, suivante.lire().emplacement], [0, null, undefined]);
  assert.equal(await suivante.reprendre(), "");
  assert.equal(ouvrir().lire().dossier, nuage, "le dernier emplacement est repris");
  await suivante.choisir(null);
  await suivante.choisir(null);
  rmSync(nuage, { recursive: true });
  assert.equal(await suivante.reprendre(), "");
  assert.equal(suivante.lire().dossier, maison, "un emplacement absent est remplacé par celui par défaut");
});

test("une archive est créée au choix du dossier, puis remplacée seulement si une note a changé", async (t) => {
  const { ouvrir, nuage, textes, lister } = preparer(t);
  const sauvegarde = ouvrir();
  assert.equal(await sauvegarde.choisir(nuage), "");
  const [archive, ...reste] = lister();
  assert.equal(reste.length, 0);
  assert.equal(archive.startsWith(join(sauvegarde.lire().emplacement, "Portulan ")), true, "« Réglages » montre le dossier de l'archive");
  assert.match(archive.slice(nuage.length), /^[\\/]Portulan[\\/][^\\/]+[\\/]Portulan \d{4}-\d{2}-\d{2}\.zip$/);
  writeFileSync(archive, "témoin");
  await ouvrir().sauvegarder();
  assert.equal(readFileSync(archive, "utf8"), "témoin", "aucune note n'a changé");
  writeFileSync(join(textes, "balado/Balado.md"), "# Balado des archives");
  await ouvrir().sauvegarder();
  assert.equal(lireArchive(archive)["balado/Balado.md"], "# Balado des archives");
  rmSync(archive);
  await ouvrir().sauvegarder();
  assert.deepEqual(lister(), [archive], "une archive retirée est créée de nouveau");
});

test("un dossier introuvable est refusé, ou annoncé, sans être créé", async (t) => {
  const { ouvrir, nuage, maison, racine, compter } = preparer(t);
  const sauvegarde = ouvrir();
  assert.match(await sauvegarde.choisir(join(racine, "absent")), /introuvable/);
  assert.equal(sauvegarde.lire().dossier, maison, "l'emplacement par défaut reste employé");
  await sauvegarde.choisir(nuage);
  rmSync(nuage, { recursive: true });
  await sauvegarde.sauvegarder();
  await sauvegarde.sauvegarder();
  assert.match(sauvegarde.lireAvis(), /^Sauvegarde automatique : l'emplacement choisi est introuvable\. La dernière sauvegarde date du \d{1,2}(er)? \S+ \d{4}\./);
  assert.equal(compter(), 1, "un seul avis");
  assert.equal(readdirSync(racine).includes("OneDrive"), false);
  mkdirSync(nuage);
  await sauvegarde.sauvegarder();
  assert.equal(sauvegarde.lireAvis(), "", "l'avis est retiré au retour du dossier");
});

test("les dossiers en ligne sont trouvés sur macOS et sur Windows, sans les bibliothèques partagées", (t) => {
  const { racine } = preparer(t);
  const services = join(racine, "Library/CloudStorage");
  for (const nom of ["OneDrive-Personal", "OneDrive-Organisation", "OneDrive-SharedLibraries-Organisation", "Autre"]) mkdirSync(join(services, nom), { recursive: true });
  mkdirSync(join(racine, "Library/Mobile Documents/com~apple~CloudDocs"), { recursive: true });
  const lister = (options) => trouverDossiers({ accueil: racine, environnement: {}, ...options }).map(({ nom }) => nom);
  assert.deepEqual(lister({ plateforme: "darwin" }), ["OneDrive", "OneDrive, Organisation", "iCloud Drive", "Cet appareil"]);
  const nuage = join(racine, "OneDrive");
  assert.deepEqual(lister({ plateforme: "win32", environnement: { OneDrive: nuage, OneDriveConsumer: nuage } }), ["OneDrive", "Cet appareil"]);
  assert.deepEqual(lister({ plateforme: "linux" }), ["Cet appareil"]);
  assert.deepEqual(lister({ environnement: { SAUVEGARDE_DOSSIER: join(racine, "archives") } }), ["archives"]);
});

test("chaque emplacement dit où sont les archives, et un compte est nommé seulement s'il y en a plusieurs", () => {
  const [accueil, nuages] = ["/Users/alice", "/Users/alice/Library/CloudStorage"];
  const [local, icloud, organisation, autre] = [{ nom: "Cet appareil", chemin: accueil }, { nom: "iCloud Drive", chemin: `${accueil}/iCloud` }, { nom: "OneDrive, Exempledequebec", chemin: `${nuages}/OneDrive-Exempledequebec` }, { nom: "OneDrive", chemin: `${nuages}/OneDrive-Personal` }];
  const decrire = (dossiers, dossier) => decrireLieux(dossiers, dossier, (choisi) => join(choisi, "Portulan", "MacBook", "Serveur"));
  const seul = decrire([organisation, icloud, local], organisation.chemin);
  assert.deepEqual([seul.nom, seul.lieu, seul.chemin], ["OneDrive", "OneDrive / Portulan / MacBook / Serveur", `${nuages}/OneDrive-Exempledequebec/Portulan/MacBook/Serveur`]);
  assert.equal(decrire([autre, organisation, local], organisation.chemin).lieu, "OneDrive, Exempledequebec / Portulan / MacBook / Serveur");
  const parcouru = decrire([organisation, local], `${organisation.chemin}/Travail/Copies`);
  assert.equal(parcouru.lieu, "OneDrive / Travail / Copies / Portulan / MacBook / Serveur");
  assert.equal(parcouru.nom, "Copies");
  assert.equal(decrire([local], "/Volumes/Disque").lieu, "Disque / Portulan / MacBook / Serveur");
  assert.deepEqual([decrire([local], undefined), decrire([local], null)], [{}, {}]);
});

test("un dossier déjà créé par Portulan mène à celui qui le contient, et la copie du serveur suit la sauvegarde", async (t) => {
  const { nuage, maison, ouvrir } = preparer(t);
  const sauvegarde = ouvrir();
  assert.equal(sauvegarde.proposer(), maison);
  await sauvegarde.choisir(nuage);
  assert.equal(sauvegarde.proposer(), nuage);
  const { emplacement } = sauvegarde.lire();
  for (const choisi of [nuage, join(nuage, "Portulan"), join(emplacement, ".")]) assert.equal(sauvegarde.remonter(choisi), nuage);
  assert.equal(sauvegarde.remonter(join(nuage, "Travail")), join(nuage, "Travail"));
});

test("les activités donnent l'archive créée, et l'emplacement introuvable jusqu'à sa résolution", async (t) => {
  const { racine, textes, maison } = preparer(t);
  const activites = ouvrirActivites({ bases: join(racine, "bases") });
  let chemin = join(racine, "absent");
  const sauvegarde = ouvrirSauvegarde({ textes, bases: join(racine, "bases"), surChangement: () => {}, activites, trouver: () => [{ nom: "Cet appareil", chemin, estDefaut: true }] });
  await sauvegarde.sauvegarder();
  assert.deepEqual(activites.lire().map(({ action, raisons }) => [action, raisons[0].raison]), [["echec", "L'emplacement choisi est introuvable."]]);
  chemin = maison;
  assert.equal(await sauvegarde.choisir(maison), "");
  assert.deepEqual(activites.lire().map(({ action }) => action), ["archive", "resolue"]);
  assert.match(activites.lire()[0].elements[0], /^Portulan \d{4}-\d{2}-\d{2}\.zip$/);
});

test("deux groupes du même ordinateur ont chacun leurs archives", async (t) => {
  const { textes, nuage } = preparer(t);
  const ecrireGroupe = (groupe, jour, nombre) => ecrireArchive({ textes, groupe, cible: join(nuage, `${groupe} 2026-12-${jour}.zip`), nombre });
  for (const groupe of ["Archives", "Archives orales"]) for (const jour of ["20", "21"]) ecrireGroupe(groupe, jour, 3);
  ecrireGroupe("Archives", "22", 1);
  assert.deepEqual(readdirSync(nuage).sort(), ["Archives 2026-12-22.zip", "Archives orales 2026-12-20.zip", "Archives orales 2026-12-21.zip"]);
});
