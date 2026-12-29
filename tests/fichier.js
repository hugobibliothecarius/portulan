// Vérifie le lien entre la note et son fichier .md, dans un dossier temporaire.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import * as Y from "yjs";
import { relierFichier } from "../src/main/fichier.js";

function preparer(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  return { notes: join(dossier, "notes"), fichier: join(dossier, "notes", "note.md"), base: join(dossier, "base", "note.yjs") };
}

// Joue le rôle de la page : une note reliée au fichier.
function ouvrirNote(t, { fichier, base }, { modifiable = true, note = new Y.Doc() } = {}) {
  const texte = note.getText("contenu");
  const ecrire = () => lien.ecrire(texte.toString(), Y.encodeStateAsUpdate(note));
  const appliquer = ({ etat }) => {
    if (etat) Y.applyUpdate(note, etat);
    ecrire();
  };
  const lien = relierFichier(fichier, base, appliquer);
  t.after(() => lien.fermer());
  appliquer(lien.ouvrir(modifiable, Y.encodeStateAsUpdate(note)));
  return { note, texte, ecrire, fermer: lien.fermer, separer: lien.separer };
}
const lire = (chemin) => readFileSync(chemin, "utf8");

test("une modification externe est reprise pendant que la note est ouverte", async (t) => {
  const chemins = preparer(t);
  const { texte, ecrire } = ouvrirNote(t, chemins);
  texte.insert(0, "Bonjour");
  ecrire();
  writeFileSync(chemins.fichier, "Bonjour externe");
  await attendre(600);
  assert.equal(texte.toString(), "Bonjour externe");
});

test("une écriture n'écrase pas une modification externe encore non lue", (t) => {
  const chemins = preparer(t);
  const { texte, ecrire } = ouvrirNote(t, chemins);
  texte.insert(0, "un\ndeux\n");
  ecrire();
  writeFileSync(chemins.fichier, "UN\ndeux\n");
  texte.insert(texte.length, "trois\n");
  ecrire();
  assert.equal(texte.toString(), "UN\ndeux\ntrois\n");
  assert.equal(lire(chemins.fichier), "UN\ndeux\ntrois\n");
});

test("une modification externe faite note fermée est reprise à l'ouverture", (t) => {
  const chemins = preparer(t);
  const premiere = ouvrirNote(t, chemins);
  premiere.texte.insert(0, "un\ndeux\n");
  premiere.ecrire();
  premiere.fermer();
  writeFileSync(chemins.fichier, "UN\ndeux\n");
  premiere.texte.insert(premiere.texte.length, "trois\n"); // ajout d'une autre personne
  const { texte } = ouvrirNote(t, chemins, { note: premiere.note });
  assert.equal(texte.toString(), "UN\ndeux\ntrois\n");
});

test("après la perte des notes du serveur, le fichier est conservé", (t) => {
  const chemins = preparer(t);
  const premiere = ouvrirNote(t, chemins);
  premiere.texte.insert(0, "Bonjour");
  premiere.ecrire();
  premiere.fermer();
  const { texte } = ouvrirNote(t, chemins); // note vide, comme après un redémarrage
  assert.equal(texte.toString(), "Bonjour");
  assert.equal(lire(chemins.fichier), "Bonjour");
});

test("en lecture seule, le texte externe est copié et le fichier est rétabli", async (t) => {
  const chemins = preparer(t);
  const note = new Y.Doc();
  note.getText("contenu").insert(0, "Partagé");
  const { texte } = ouvrirNote(t, chemins, { modifiable: false, note });
  writeFileSync(chemins.fichier, "Modifié sans droit");
  await attendre(600);
  assert.equal(texte.toString(), "Partagé");
  assert.equal(lire(chemins.fichier), "Partagé");
  const copies = readdirSync(chemins.notes).filter((nom) => nom.includes("copie"));
  assert.equal(copies.length, 1);
  assert.equal(lire(join(chemins.notes, copies[0])), "Modifié sans droit");
});

test("un fichier supprimé ne vide pas la note", async (t) => {
  const chemins = preparer(t);
  const { texte, ecrire } = ouvrirNote(t, chemins);
  texte.insert(0, "Bonjour");
  ecrire();
  rmSync(chemins.fichier);
  await attendre(600);
  assert.equal(texte.toString(), "Bonjour");
});

test("un texte refusé par le serveur devient une copie à l'ouverture suivante", async (t) => {
  const chemins = preparer(t);
  const { note, texte, ecrire, separer } = ouvrirNote(t, chemins);
  texte.insert(0, "Texte partagé.");
  ecrire();
  const partagee = new Y.Doc(); // la note du serveur, qui n'a pas reçu la suite
  Y.applyUpdate(partagee, Y.encodeStateAsUpdate(note));
  texte.insert(0, "Hors ligne. ");
  writeFileSync(chemins.fichier, "Zed"); // modification externe que l'application n'a pas encore lue
  separer(texte.toString());
  ecrire(); // écriture en retard, sans effet
  assert.equal(lire(chemins.fichier), "Hors ligne. Texte partagé.");

  ouvrirNote(t, chemins, { modifiable: false, note: partagee });
  assert.equal(partagee.getText("contenu").toString(), "Texte partagé.");
  assert.equal(lire(chemins.fichier), "Texte partagé.");
  const copies = readdirSync(chemins.notes).filter((nom) => nom.includes("copie")).map((nom) => lire(join(chemins.notes, nom)));
  assert.deepEqual(copies.sort(), ["Hors ligne. Texte partagé.", "Zed"]);
});
