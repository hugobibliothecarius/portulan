// Vérifie la liste des projets conservée sur l'ordinateur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { remplacerFichier } from "../src/server/conservation.js";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { situerRegistre } from "../src/server/fichiers-internes.js";
import { lireListe, ouvrirListe } from "../src/main/liste.js";
import { resumerNotes } from "../src/shared/tableau.js";

const LISTE = { nom: "Alice", projets: [{ id: "atelier", nom: "Atelier", suivi: { etat: "En cours" }, notes: [] }] };
const COUPURE = { erreur: "Hors ligne" };

function preparer(t) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const [textes, bases] = ["alice", "bases"].map((nom) => join(dossier, nom));
  return { textes, bases, ouvrir: (serveur = "ws://a") => ouvrirListe(ouvrirDossiersDirects(textes), bases, serveur) };
}

test("la dernière liste reste disponible sans serveur, même après un redémarrage", (t) => {
  const { ouvrir } = preparer(t);
  assert.deepEqual(ouvrir().lire(), {}, "aucune liste reçue");
  assert.deepEqual(ouvrir().suivre(COUPURE), COUPURE);
  assert.deepEqual(ouvrir().suivre(LISTE), LISTE);
  assert.deepEqual(ouvrir().lire(), LISTE);
  assert.deepEqual(ouvrir().suivre(COUPURE), { ...LISTE, ...COUPURE });
});

test("un projet ouvert n'est plus signalé, sans attendre le serveur, jusqu'au prochain texte", (t) => {
  const { ouvrir } = preparer(t);
  const lister = (date, visite) => ({ nom: "Alice", projets: [{ id: "atelier", nom: "Atelier", suivi: {}, visite, notes: [{ id: "1", nom: "Plan", motsCles: [], nouveau: true, modification: { nom: "Benoît", date } }] }] });
  const [ancienne, recente] = ["2026-12-22T10:00:00.000Z", "2026-12-22T11:00:00.000Z"];
  const estSignale = ({ projets: [{ notes, visite }] }) => resumerNotes(notes, visite).nouveau;
  ouvrir().noterVisite("atelier"); // aucune liste reçue
  assert.equal(estSignale(ouvrir().suivre(lister(ancienne, ""))), true);
  ouvrir().noterVisite("atelier");
  assert.equal(estSignale(ouvrir().lire()), false, "dès le retour à la liste");
  assert.equal(estSignale(ouvrir().suivre(lister(ancienne, ""))), false, "le serveur n'a pas encore noté l'ouverture");
  assert.equal(estSignale(ouvrir().suivre(lister(ancienne))), false, "serveur plus ancien");
  assert.equal(estSignale(ouvrir().suivre(lister(recente, ""))), true, "texte ajouté depuis");
  assert.equal(estSignale(ouvrir().suivre(lister(recente, "2026-12-22T12:00:00.000Z"))), false, "projet ouvert sur un autre ordinateur");
});

test("la liste conservée se lit sans les fichiers des notes", (t) => {
  const { textes, bases } = preparer(t);
  const directs = ouvrirDossiersDirects(textes);
  let lectures = 0;
  const liste = ouvrirListe({ ...directs, lire: (chemin) => { lectures += 1; return directs.lire(chemin); } }, bases, "ws://a");
  assert.deepEqual(liste.lireConservee(), {});
  liste.suivre({ ...LISTE, equipe: { nom: "Archives" } });
  lectures = 0;
  assert.equal(liste.lireConservee().equipe.nom, "Archives");
  assert.equal(liste.lireConservee().recueLe, undefined);
  assert.equal(lectures, 0);
  liste.lire();
  assert.ok(lectures > 0);
});

test("un accès refusé efface la liste de ce serveur seulement", (t) => {
  const { ouvrir } = preparer(t);
  ouvrir().suivre(LISTE);
  ouvrir("ws://b").suivre(LISTE);
  const refus = { erreur: "Accès refusé", refus: true };
  assert.deepEqual(ouvrir().suivre(refus), { ...refus, projets: [] });
  assert.deepEqual(ouvrir().suivre(COUPURE), COUPURE, "la liste ne revient pas à la coupure suivante");
  assert.deepEqual(ouvrir("ws://b").lire(), LISTE);
});

test("le suivi vient du fichier .md de l'ordinateur", (t) => {
  const { textes, ouvrir } = preparer(t);
  ouvrir().suivre(LISTE);
  mkdirSync(join(textes, "atelier"), { recursive: true });
  writeFileSync(join(textes, "atelier", "Atelier.md"), "---\netat: Terminé\n---\n");
  assert.deepEqual(ouvrir().lire().projets[0].suivi, { etat: "Terminé" });
});

test("les mots-clés des notes viennent des copies sans serveur, ou avec un serveur plus ancien", (t) => {
  const { textes, ouvrir } = preparer(t);
  const lister = (...notes) => ({ nom: "Alice", projets: [{ id: "atelier", nom: "Atelier", suivi: {}, notes }] });
  mkdirSync(join(textes, "atelier"), { recursive: true });
  writeFileSync(join(textes, "atelier", "Plan.md"), "---\ntags: [copie]\n---\n");
  const lireMotsCles = ({ projets }) => projets[0].notes.map(({ motsCles }) => motsCles);
  const recente = lister({ id: "1", nom: "Plan", type: "", motsCles: ["serveur"] }, { id: "2", nom: "Jamais copiée", type: "", motsCles: ["connu"] });
  assert.deepEqual(lireMotsCles(ouvrir().suivre(recente)), [["serveur"], ["connu"]], "le serveur les donne");
  assert.deepEqual(lireMotsCles(ouvrir().suivre(COUPURE)), [["copie"], ["connu"]], "sans serveur");
  assert.deepEqual(lireMotsCles(ouvrir().suivre(lister({ id: "1", nom: "Plan" }))), [["copie"]], "serveur plus ancien");
});

test("une liste abîmée n'empêche pas l'ouverture de l'application", (t) => {
  const { bases, ouvrir } = preparer(t);
  for (const abime of ["", "{ abîmé", "null"]) {
    remplacerFichier(situerRegistre(bases, "liste"), abime);
    assert.deepEqual(ouvrir().lire(), {});
  }
  ouvrir().suivre(LISTE);
  assert.deepEqual(ouvrir().lire(), LISTE);
});

test("le dernier droit connu est conservé, et la lecture s'applique sans droit connu", (t) => {
  const { ouvrir } = preparer(t);
  assert.equal(ouvrir().trouverDroit("atelier"), "lecture");
  ouvrir().suivre({ ...LISTE, projets: [{ ...LISTE.projets[0], droit: "modification" }] });
  assert.equal(ouvrir().trouverDroit("atelier"), "modification");
  assert.equal(ouvrir().trouverDroit("budget"), "lecture");
  ouvrir().suivre({ erreur: "Accès refusé", refus: true });
  assert.equal(ouvrir().trouverDroit("atelier"), "lecture");
});

test("les notifications reçues entre deux listes restent disponibles sans serveur", (t) => {
  const { ouvrir } = preparer(t);
  const avis = [{ id: "c1", lue: false }];
  assert.equal(ouvrir().noterNotifications(avis), false, "aucune liste reçue");
  ouvrir().suivre({ ...LISTE, notifications: [] });
  assert.deepEqual([ouvrir().noterNotifications(avis), ouvrir().noterNotifications(avis)], [true, false], "inchangées");
  assert.deepEqual(ouvrir().lire(), { ...LISTE, notifications: avis });
});

test("après un refus, le nom du groupe et son propriétaire demeurent connus, même après un redémarrage", (t) => {
  const refus = { refus: true, retire: "groupe" };
  const { bases, ouvrir } = preparer(t);
  const suivre = (role) => {
    ouvrir().suivre({ ...LISTE, equipe: { nom: "Archives orales", role, membres: [] } });
    assert.equal(ouvrir().lireAncien(), undefined);
    const lus = [ouvrir().suivre(refus), ouvrir().suivre(refus)].map(({ etaitProprietaire }) => etaitProprietaire);
    assert.equal(ouvrir().lireAncien().nom, "Archives orales");
    assert.deepEqual([ouvrir().lire(), lireListe(bases, "ws://a"), ouvrir().noterNotifications([{}])], [{}, undefined, false], "la liste est effacée");
    return lus;
  };
  assert.deepEqual(suivre("proprietaire"), [true, true]);
  assert.deepEqual(suivre("membre"), [undefined, undefined]);
  ouvrir("ws://b").suivre(refus);
  assert.equal(ouvrir("ws://b").lireAncien(), undefined, "aucune liste reçue avant le refus");
});
