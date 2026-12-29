// Vérifie la liste des idées : états, portées, filtres, tri et longue liste.
import { test } from "node:test";
import assert from "node:assert/strict";
import { estFermee, reunirNotes } from "../src/shared/espace.js";
import { decrireIdee, estIdeeClose, lireEtatIdee, listerTypes, proposerIdee, retenirIdees, trierIdees } from "../src/shared/idees-liste.js";

const creer = (id, titre, etat, categorie, projets = [], jour = "01") => decrireIdee({ id, nom: `Idées/${titre}`, etat, categorie, projets, motsCles: id === "1" ? ["entrevues"] : [], modification: { date: `2026-12-${jour}T12:00:00.000Z` } });
const IDEES = [
  creer("1", "Carte sonore", "En réflexion", "Exposition", [], "23"),
  creer("2", "Index des affiches", "", "Outil", ["Numérisation des affiches"], "15"),
  creer("3", "Balado", "Retenue", "Exposition", ["Balado des archives"], "20"),
  creer("4", "Bornes", "Abandonnée", undefined, [], "02"),
  creer("5", "Prêt", "À explorer", undefined, [], "05"),
];
const lister = (filtre, portee = "toutes", passages) => retenirIdees(IDEES, { portee, filtre, passages }).map(({ id }) => id);

test("une idée sans état est à explorer, et une idée retenue ou abandonnée est archivée", () => {
  assert.deepEqual(IDEES.map(lireEtatIdee), ["En réflexion", "À explorer", "Retenue", "Abandonnée", "À explorer"]);
  assert.deepEqual(IDEES.filter(estIdeeClose).map(({ id }) => id), ["3", "4"]);
  assert.deepEqual([lister(""), lister("", "archives")], [["1", "2", "5"], ["3", "4"]]);
});

test("les filtres portent sur le type, l'état, le projet, les mots-clés et le texte", () => {
  assert.deepEqual(lister("type:exposition"), ["1"]);
  assert.deepEqual(lister('état:"À explorer"'), ["2", "5"]);
  assert.deepEqual(lister("projet:affiches"), ["2"]);
  assert.deepEqual(lister("#entrevues"), ["1"]);
  assert.deepEqual(lister("quartier"), []);
  assert.deepEqual(lister("quartier", "toutes", { 1: "les sons du quartier" }), ["1"]);
});

test("une valeur absente est à la fin, dans les deux sens", () => {
  const trier = (colonne, croissant) => trierIdees(IDEES, { colonne, croissant }).map(({ id }) => id);
  assert.deepEqual(trier("modification", false), ["1", "3", "2", "5", "4"]);
  assert.deepEqual(trier("type", true), ["3", "1", "2", "4", "5"]);
  assert.deepEqual(trier("type", false), ["2", "3", "1", "4", "5"]);
  assert.deepEqual(trier("projet", true).slice(0, 2), ["3", "2"]);
});

test("les types offerts viennent des idées, sans doublon", () => {
  assert.deepEqual(listerTypes([{ categorie: "Outil" }, { categorie: "Évènement" }, { categorie: "outil" }, {}]), ["Évènement", "outil"]);
});

test("un texte sélectionné donne le titre d'une idée, et un long texte sa description", () => {
  assert.deepEqual(proposerIdee(" liste des doublons. "), { titre: "Liste des doublons", description: "" });
  assert.deepEqual(proposerIdee("Prévoir : un index\nPar couleur"), { titre: "Prévoir un index", description: "Prévoir : un index\nPar couleur" });
  const long = "mot ".repeat(60).trim();
  const { titre, description } = proposerIdee(long);
  assert.ok(titre.length <= 100 && titre.endsWith("mot"), titre);
  assert.equal(description, long);
});

test("« Mes idées » ne contient pas celles des autres membres, et « Toutes » et « Archivées » les contiennent", () => {
  const liste = { nom: "Alice Martin", espacesVisibles: [{ id: "v1", responsable: "Benoît Roy", notes: [
    { id: "6", nom: "Idées/Lexique", niveau: "titre" }, { id: "7", nom: "Idées/Vieux projet", niveau: "note", etat: "Abandonnée" }, { id: "8", nom: "Contacts/Jeanne Côté", niveau: "titre" },
  ] }] };
  const idees = reunirNotes("Idées", { responsable: "alice", notes: [{ id: "1", nom: "Idées/Carte sonore", projets: [], motsCles: [] }, { id: "9", nom: "Journal/2026-12-25" }] }, liste).map(decrireIdee);
  const nommer = (portee, filtre = "") => retenirIdees(idees, { portee, filtre }).map(({ titre, responsables }) => [titre, ...responsables].join(" / "));
  assert.deepEqual(nommer("miennes"), ["Carte sonore / Alice Martin"]);
  assert.deepEqual(nommer("toutes"), ["Carte sonore / Alice Martin", "Lexique / Benoît Roy"]);
  assert.deepEqual(nommer("archives"), ["Vieux projet / Benoît Roy"]);
  assert.deepEqual(nommer("toutes", 'responsable:"Benoît Roy"'), ["Lexique / Benoît Roy"]);
  assert.deepEqual([...idees, { nom: "Contacts/Jeanne Côté", niveau: "titre" }].map(estFermee), [false, true, false, false], "les coordonnées d'un contact s'ouvrent");
});
