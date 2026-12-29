// Vérifie la création, la durée et l'effacement des versions d'une note, sans serveur. L'heure est simulée.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lireNoms, lireVersion, listerVersions, nettoyer, suivreSeances } from "../src/server/historique.js";

const MINUTE = 60_000;
const DEBUT = Date.parse("2027-01-08T14:00:00.000Z");

// avant : texte de la note avant la première version. avancer(minutes) : change l'heure.
function preparer(t, { avant = null, estChiffree } = {}) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  let maintenant = DEBUT;
  const lireAvant = () => (avant === null ? null : { texte: avant, date: "2027-01-01T08:00:00.000Z" });
  return {
    dossier,
    seances: suivreSeances(dossier, { estChiffree, lireAvant, horloge: () => new Date(maintenant) }),
    avancer: (minutes) => { maintenant += minutes * MINUTE; },
    lire: () => listerVersions(dossier, "note").map((version) => lireVersion(dossier, "note", version)),
    resumer: () => listerVersions(dossier, "note").map((version) => lireVersion(dossier, "note", version)).map(({ personnes, texte }) => [personnes.join(), texte]),
  };
}

test("une séance forme une seule version, avec toutes ses personnes", (t) => {
  const { seances, avancer, lire } = preparer(t);
  seances.noter("note", "alice");
  seances.enregistrer("note", "Un");
  avancer(9);
  seances.noter("note", "benoit");
  seances.noter("note", "alice");
  seances.enregistrer("note", "Un deux");
  assert.deepEqual(lire(), [{ debut: "2027-01-08T14:00:00.000Z", fin: "2027-01-08T14:09:00.000Z", personnes: ["alice", "benoit"], texte: "Un deux" }]);
});

test("après dix minutes sans modification, une autre version commence", (t) => {
  const { seances, avancer, resumer } = preparer(t);
  seances.noter("note", "alice");
  seances.enregistrer("note", "Un");
  avancer(11);
  seances.noter("note", "benoit");
  seances.enregistrer("note", "Un deux");
  assert.deepEqual(resumer(), [["alice", "Un"], ["benoit", "Un deux"]]);
});

test("une séance continue est coupée après une heure", (t) => {
  const { seances, avancer, resumer } = preparer(t);
  for (let minute = 0; minute <= 65; minute += 5) {
    seances.noter("note", minute <= 60 ? "alice" : "benoit");
    seances.enregistrer("note", `Minute ${minute}`);
    avancer(5);
  }
  assert.deepEqual(resumer(), [["alice,benoit", "Minute 65"]], "la coupure a lieu au premier enregistrement après une heure");
  seances.noter("note", "benoit");
  seances.enregistrer("note", "Suite");
  assert.deepEqual(resumer(), [["alice,benoit", "Minute 65"], ["benoit", "Suite"]]);
});

test("une note qui existait déjà conserve son texte de départ, sans auteur", (t) => {
  const { seances, lire } = preparer(t, { avant: "Ancien" });
  seances.noter("note", "alice");
  seances.enregistrer("note", "Nouveau");
  const [depart, version] = lire();
  assert.deepEqual([depart.depart, depart.personnes, depart.texte, depart.fin], [true, [], "Ancien", "2027-01-01T08:00:00.000Z"]);
  assert.deepEqual([version.depart, version.texte], [undefined, "Nouveau"]);
});

test("un texte revenu à son point de départ ne laisse aucune version", (t) => {
  const { seances, resumer } = preparer(t, { avant: "Ancien" });
  seances.noter("note", "alice");
  seances.enregistrer("note", "Ancien !");
  seances.enregistrer("note", "Ancien");
  assert.deepEqual(resumer(), [["", "Ancien"]]);
});

test("une modification du serveur est à part, et n'emporte pas le texte de la séance en cours", (t) => {
  const { seances, resumer } = preparer(t);
  seances.noter("note", "alice");
  seances.enregistrer("note", "[Plan](Plan.md)");
  seances.ajouter("note", [], "[Plan](Plan.md) et plus", "[Plan](Horaire.md) et plus"); // « et plus » n'était pas encore enregistré
  seances.noter("note", "benoit");
  seances.enregistrer("note", "[Plan](Horaire.md) et fin");
  assert.deepEqual(resumer(), [["alice", "[Plan](Plan.md) et plus"], ["", "[Plan](Horaire.md) et plus"], ["benoit", "[Plan](Horaire.md) et fin"]]);
  seances.ajouter("note", [], "Même texte", "Même texte");
  assert.equal(resumer().length, 3);
});

test("une version est effacée après douze mois, sauf la plus récente", (t) => {
  const { dossier, seances, avancer, resumer } = preparer(t);
  for (const texte of ["Un", "Deux", "Trois"]) {
    seances.noter("note", "alice");
    seances.enregistrer("note", texte);
    seances.noterNom("note", { projet: "atelier", ancien: texte, nouveau: `${texte} bis` });
    avancer(20);
  }
  nettoyer(dossier, undefined, new Date("2028-01-08T14:10:00.000Z"));
  assert.deepEqual(resumer().map(([, texte]) => texte), ["Deux", "Trois"]);
  assert.deepEqual(lireNoms(dossier).map(({ ancien }) => ancien), ["Deux", "Trois"]);
  nettoyer(dossier, undefined, new Date("2030-01-01T00:00:00.000Z"));
  assert.deepEqual(resumer().map(([, texte]) => texte), ["Trois"]);
});

test("une note chiffrée perd ses versions lisibles et n'en reçoit plus", (t) => {
  let chiffree = false;
  const { dossier, seances, avancer, resumer } = preparer(t, { avant: "Ancien", estChiffree: () => chiffree });
  const ecrire = (texte) => {
    seances.noter("note", "alice");
    seances.enregistrer("note", texte);
    seances.ajouter("note", [], texte, `${texte} corrigé`);
  };
  ecrire("Secret");
  assert.equal(resumer().length, 3);
  chiffree = true;
  ecrire("Encore");
  assert.equal(existsSync(join(dossier, "note")), false, "dès la première modification");
  chiffree = false;
  avancer(20);
  ecrire("Secret");
  chiffree = true;
  nettoyer(dossier, () => chiffree);
  assert.equal(existsSync(join(dossier, "note")), false, "au nettoyage, même sans modification");
});

test("une erreur de l'historique est signalée sans arrêter la note", (t) => {
  const { dossier, seances } = preparer(t);
  t.mock.method(console, "error", () => {});
  writeFileSync(join(dossier, "note"), "un fichier à la place du dossier");
  seances.noter("note", "alice");
  seances.enregistrer("note", "Texte");
  seances.ajouter("note", [], "Texte", "Autre");
  assert.ok(console.error.mock.callCount() > 0);
});
