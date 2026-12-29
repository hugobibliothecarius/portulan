// Vérifie le dossier iCloud Drive d'une note. Tous les dossiers sont temporaires.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirIntegrations } from "../src/main/dossiers-synchronises.js";
import { ouvrirICloud, trouverICloud } from "../src/main/icloud.js";
import { ouvrirOneDrive } from "../src/main/onedrive.js";

const NOTES = [{ cle: "p1", domaine: "Projets", nom: "Guide" }, { cle: "j1", domaine: "Journal/2026/2026-12" }, { cle: "g1", domaine: "" }];

function preparer(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const [bases, nuage] = ["bases", "iCloud"].map((nom) => join(racine, nom));
  for (const dossier of [bases, nuage]) mkdirSync(dossier);
  const ouvrir = (groupe = "Sons") => ouvrirICloud({ integrations: ouvrirIntegrations(bases), lireGroupe: () => groupe, trouver: () => (existsSync(nuage) ? nuage : undefined) });
  return { racine, bases, nuage, groupe: join(nuage, "Portulan", "Sons"), ouvrir };
}

test("Le dossier de iCloud Drive est celui de l'ordinateur", () => {
  const trouver = () => [{ nom: "OneDrive", chemin: "/o" }, { nom: "iCloud Drive", chemin: "/i" }];
  assert.equal(trouverICloud({ environnement: {}, trouver }), "/i");
  assert.equal(trouverICloud({ environnement: {}, trouver: () => [] }), undefined);
  assert.equal(trouverICloud({ environnement: { ICLOUD_DOSSIER: "/essai" }, trouver }), "/essai");
});

test("Un dossier est créé seulement après l'activation, et son lien demeure sur l'appareil", (t) => {
  const { racine, groupe, ouvrir } = preparer(t);
  assert.match(ouvrir().creer("p1", NOTES), /introuvable/);
  assert.match(ouvrir().activer({ dossier: join(racine, "ailleurs") }), /pas dans iCloud/);
  assert.equal(ouvrir().activer({ dossier: groupe }), "");
  assert.equal(existsSync(groupe), false);
  const icloud = ouvrir();
  for (const { cle } of NOTES) assert.equal(icloud.creer(cle, NOTES), "");
  assert.deepEqual(ouvrir().lire().liens, { p1: "Portulan / Sons / Projets / Guide", j1: "Portulan / Sons / Journal / 2026 / 2026-12", g1: "Portulan / Sons" });
  assert.equal(ouvrir().trouverLocal("p1"), join(groupe, "Projets", "Guide"));
  icloud.retirer("p1");
  assert.equal(ouvrir().trouverLocal("p1"), undefined);
  assert.ok(existsSync(join(groupe, "Projets", "Guide"))); // le dossier demeure
  icloud.desactiver();
  assert.equal(ouvrir().lire().dossier, undefined);
  assert.equal(ouvrir().trouverLocal("g1"), groupe); // les liens existants demeurent
  assert.equal(ouvrir("Voix").activer(ouvrir("Voix").lire().precedent), ""); // le nom du groupe a changé pendant la désactivation
  ouvrir("Voix").suivreGroupe();
  assert.equal(ouvrir("Voix").lire().dossier, join(groupe, "..", "Voix"));
  assert.equal(ouvrir("Voix").lire().precedent, undefined);
});

test("Le dossier suit le titre, les archives, le partage et le nom du groupe", (t) => {
  const { nuage, groupe, ouvrir } = preparer(t);
  ouvrir().activer({ dossier: groupe });
  for (const { cle } of NOTES) ouvrir().creer(cle, NOTES);
  writeFileSync(join(groupe, "Projets", "Guide", "note.txt"), "texte");
  mkdirSync(join(groupe, "Projets", "Manuel"));
  const suivre = (note, sons) => ouvrir(sons).suivreNotes([{ cle: "p1", ...note }, ...NOTES.slice(1)]);
  suivre({ domaine: "Projets", nom: "Manuel" });
  assert.equal(readFileSync(join(groupe, "Projets", "Manuel (2)", "note.txt"), "utf8"), "texte");
  suivre({ domaine: "Projets/Archives", nom: "Manuel" });
  assert.ok(existsSync(join(groupe, "Projets", "Archives", "Manuel", "note.txt")));
  ouvrir().suivrePartages((cle) => (cle === "p1" ? "e1/n1" : undefined));
  assert.equal(ouvrir().trouverLocal("e1/n1"), join(groupe, "Projets", "Archives", "Manuel"));
  ouvrir("Voix").suivreGroupe();
  assert.equal(ouvrir("Voix").trouverLocal("e1/n1"), join(nuage, "Portulan", "Voix", "Projets", "Archives", "Manuel"));
  assert.equal(ouvrir("Voix").trouverLocal("g1"), join(nuage, "Portulan", "Voix"));
  assert.equal(existsSync(groupe), false);
});

test("Un dossier déjà déplacé par un autre appareil est retrouvé", (t) => {
  const { groupe, ouvrir } = preparer(t);
  ouvrir().activer({ dossier: groupe });
  ouvrir().creer("p1", NOTES);
  renameSync(join(groupe, "Projets", "Guide"), join(groupe, "Projets", "Manuel"));
  ouvrir().suivreNotes(NOTES);
  assert.equal(ouvrir().trouverLocal("p1"), undefined);
  ouvrir().suivreNotes([{ cle: "p1", domaine: "Projets", nom: "Manuel" }]);
  assert.equal(ouvrir().trouverLocal("p1"), join(groupe, "Projets", "Manuel"));
});

test("Une application ou un raccourci vers un autre dossier ne s'ouvre pas", (t) => {
  const { racine, groupe, ouvrir } = preparer(t);
  ouvrir().activer({ dossier: groupe });
  const notes = ["Outil.app", "Plan", "Ailleurs"].map((nom) => ({ cle: nom, domaine: "Idées", nom }));
  mkdirSync(join(groupe, "Idées"), { recursive: true });
  symlinkSync(racine, join(groupe, "Idées", "Ailleurs"));
  for (const { cle } of notes) assert.equal(ouvrir().creer(cle, notes), "");
  mkdirSync(join(groupe, "Idées", "Plan", "Contents"));
  for (const { cle } of notes) assert.equal(ouvrir().trouverLocal(cle), undefined);
});

test("OneDrive et iCloud Drive conservent chacun leurs réglages", (t) => {
  const { racine, bases, nuage, groupe } = preparer(t);
  const integrations = ouvrirIntegrations(bases);
  const travail = join(racine, "OneDrive");
  mkdirSync(travail);
  const onedrive = ouvrirOneDrive({ integrations, comptes: () => [{ nom: "Exemple", chemin: travail }] });
  const icloud = ouvrirICloud({ integrations, trouver: () => nuage });
  icloud.activer({ dossier: groupe });
  onedrive.activer({ dossier: join(travail, "Portulan"), adresse: "https://exemple-my.sharepoint.com/personal/alice/Documents" });
  icloud.creer("p1", NOTES);
  onedrive.creer("p1", NOTES);
  icloud.desactiver();
  assert.deepEqual(Object.keys(ouvrirIntegrations(bases).lire()).sort(), ["dossiers", "dossiersICloud", "icloudPrecedent", "onedrive"]);
});
