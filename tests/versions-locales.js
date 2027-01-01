// Vérifie l'historique et les commentaires des notes hors projet, conservés sur l'appareil.
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdtempSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { ouvrirLocales } from "../src/main/locales.js";

function preparer(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true }));
  const textes = join(racine, "textes");
  let rang = 0;
  const locales = ouvrirLocales({ dossiers: ouvrirDossiersDirects(textes), bases: join(racine, "bases"), jeter: async (chemin) => renameSync(chemin, join(racine, `jetee-${rang += 1}.md`)) });
  const fichier = (nom) => join(textes, "Hors projets", `${nom}.md`);
  return {
    locales, fichier,
    creer: (titre, description) => locales.creerIdee({ titre, etat: "À explorer", description, date: "2026-12-25" }).id,
    lire: (id) => locales.versions.lister(id).map((version) => locales.versions.lire(id, version)),
    saisir: (id, nom, texte) => locales.suivreSaisie(id, () => writeFileSync(fichier(nom), texte)),
  };
}

test("une séance forme une version, et une note déjà écrite conserve d'abord son texte", (t) => {
  const { locales, fichier, lire, saisir, creer } = preparer(t);
  creer("Autre", ""); // crée le dossier
  writeFileSync(fichier("Idées/Balade"), "Ancien");
  const { id } = locales.lister().find(({ nom }) => nom === "Idées/Balade");
  assert.deepEqual(lire(id), []);
  saisir(id, "Idées/Balade", "Ancien, un");
  saisir(id, "Idées/Balade", "Ancien, un, deux");
  assert.deepEqual(lire(id).map(({ texte, personnes, depart }) => [texte, personnes, depart]), [["Ancien", [], true], ["Ancien, un, deux", ["auteur"], undefined]]);
});

test("une modification faite dans un autre logiciel forme une version à part", (t) => {
  const { locales, fichier, lire, creer } = preparer(t);
  const id = creer("Balade", "Un");
  writeFileSync(fichier("Idées/Balade"), "Écrit ailleurs");
  locales.relever(id);
  locales.relever(id);
  assert.deepEqual(lire(id).map(({ texte }) => texte).slice(1), ["Écrit ailleurs"]);
});

test("une correction de liens n'a pas d'auteur, et une version rétablie a les noms actuels", (t) => {
  const { locales, lire, creer } = preparer(t);
  const id = creer("Renvoi", "Voir [Balade](Balade.md).");
  const cible = creer("Balade", "");
  locales.renommer(cible, "Promenade", (_, renommer) => renommer());
  const [premiere, corrigee] = lire(id);
  assert.deepEqual([premiere.personnes, corrigee.personnes], [["auteur"], []]);
  assert.match(premiere.texte, /Balade\.md/);
  assert.equal(locales.actualiserVersion(id, premiere), corrigee.texte);
});

test("la fusion conserve l'historique de la note choisie, et une note supprimée retrouve le sien", async (t) => {
  const { locales, lire, creer } = preparer(t);
  const [id, autre] = [creer("Une", "Un"), creer("Autre", "Deux")];
  await locales.fusionner(autre, id);
  assert.deepEqual([lire(id).length, lire(autre).length], [2, 0]);
  locales.supprimer(id);
  locales.restaurer(id);
  assert.equal(lire(id).length, 2);
});

test("une note partagée laisse sur l'appareil les versions antérieures, avec des liens corrigés pour sa nouvelle place", async (t) => {
  const { locales, lire, creer } = preparer(t);
  creer("Balade", "");
  const id = creer("Carte", "Voir [Balade](Balade.md).");
  await locales.partager(id, { projet: "abc", titre: "Carte", note: id });
  assert.equal(lire(id).length, 1);
  assert.match(locales.actualiserVersion(id, lire(id)[0], "abc/Idées/"), /Voir \[Balade\]\(.*Hors%20projets\/Id%C3%A9es\/Balade\.md\)/);
});

test("les commentaires suivent une note fusionnée ou supprimée, et disparaissent avec elle", async (t) => {
  const { locales, creer } = preparer(t);
  const [note, autre] = [creer("Une", "Un"), creer("Autre", "Deux")];
  const lire = (id) => locales.commentaires.montrer(id, "Alice").map(({ commentaires }) => commentaires[0].texte);
  assert.deepEqual(lire(note), []);
  locales.commentaires.commenter(note, { action: "ajouter", id: randomUUID(), texte: "Un" });
  locales.commentaires.commenter(autre, { action: "ajouter", id: randomUUID(), texte: "Deux" });
  assert.equal(locales.commentaires.commenter(note, { action: "ajouter", id: randomUUID(), texte: " " }).erreur, "Le commentaire est vide");
  await locales.fusionner(autre, note);
  assert.deepEqual([lire(note), lire(autre)], [["Un", "Deux"], []]);
  locales.supprimer(note);
  assert.deepEqual(lire(note), ["Un", "Deux"]);
  locales.effacer(note);
  assert.deepEqual(lire(note), []);
});
