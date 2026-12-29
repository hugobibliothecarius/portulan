// Vérifie la règle commune des listes : contenu des menus et résultats hors de la portée.
import { test } from "node:test";
import assert from "node:assert/strict";
import { correspond, lireRecherche, retenirProprietes } from "../src/shared/chercher.js";
import { choisirSeule, compterAilleurs, compterTypes, listerValeurs } from "../src/renderer/filtres.js";

const PROJETS = [
  { etat: "En cours", priorite: 1, motsCles: ["a", "b", "A"] },
  { etat: "En cours", priorite: 2, motsCles: ["a"] },
  { etat: "Terminé", priorite: 1, motsCles: [] },
  { etat: "", priorite: undefined, motsCles: ["c"] },
];
const retenir = (filtre) => {
  const recherche = lireRecherche(filtre);
  return PROJETS.filter(({ etat, priorite, motsCles }) => retenirProprietes({ etats: [etat], priorites: [priorite ?? ""] }, recherche) && correspond({ nom: "", motsCles }, recherche));
};
const ETAT = { cle: "etats", lire: ({ etat }) => [etat], ordre: ["Terminé"] };
const MOTS_CLES = { cle: "motsCles", lire: ({ motsCles }) => motsCles };
const lister = (propriete, filtre) => listerValeurs(propriete, filtre, retenir).map(({ valeur, nombre, actif }) => [valeur, nombre, actif]);

test("un menu contient les valeurs de la liste, dans leur ordre, avec leur nombre", () => {
  assert.deepEqual(lister(ETAT, ""), [["Terminé", 1, false], ["En cours", 2, false]]);
  assert.deepEqual(lister(MOTS_CLES, ""), [["a", 2, false], ["b", 1, false], ["c", 1, false]], "un projet compte une fois par mot-clé");
});

test("le nombre tient compte des autres propriétés, mais non des autres valeurs de la même", () => {
  assert.deepEqual(lister(ETAT, 'état:"En cours" priorité:1'), [["Terminé", 1, false], ["En cours", 1, true]]);
  assert.deepEqual(lister(MOTS_CLES, "#b"), [["a", 2, false], ["b", 1, true], ["c", 1, false]], "les autres mots-clés restent offerts");
  assert.deepEqual(lister(MOTS_CLES, "#b #a"), [["a", 1, true], ["b", 1, true]], "un mot-clé exigé réduit la liste");
});

test("si tous les mots-clés sont requis, le nombre dit combien d'éléments resteraient", () => {
  const listerTous = (filtre) => listerValeurs(MOTS_CLES, filtre, retenir, true).map(({ valeur, nombre, actif }) => [valeur, nombre, actif]);
  assert.deepEqual(listerTous("#a"), [["a", 2, true], ["b", 1, false], ["c", 0, false]], "aucun mot-clé ne quitte la liste");
  assert.deepEqual(listerTous("#a #b priorité:1"), [["a", 1, true], ["b", 1, true]]);
});

test("une valeur cochée reste dans le menu sans résultat", () => {
  assert.deepEqual(lister(ETAT, "état:Annulé priorité:2"), [["Annulé", 0, true], ["En cours", 1, false]]);
  assert.deepEqual(lister(MOTS_CLES, "#absent #a"), [["a", 0, true], ["absent", 0, true]]);
  assert.deepEqual(lister(MOTS_CLES, "#absent")[1], ["absent", 0, true], "les autres mots-clés restent offerts");
});

test("les résultats hors de la portée sont comptés une seule fois", () => {
  const [a, b, c, d] = PROJETS;
  assert.deepEqual(compterAilleurs([a], [{ elements: [a], texte: "x" }, { elements: [a, b, c], texte: "y" }, { elements: [c, d], texte: "z" }]),
    [{ texte: "y", nombre: 2 }, { texte: "z", nombre: 1 }]);
});

test("les totaux d'une liste comptent chaque type, avec ou sans filtre", () => {
  const contacts = [{ nom: "Sophie", genre: "Personne" }, { nom: "Louis", genre: "Personne" }, { nom: "Musée", genre: "Organisation" }];
  const type = { cle: "types", lire: ({ genre }) => [genre], ordre: ["Personne", "Organisation"] };
  const retenir = (filtre) => contacts.filter(({ nom, genre }) => retenirProprietes({ types: [genre] }, lireRecherche(filtre)) && lireRecherche(filtre).mots.every((mot) => nom.toLowerCase().includes(mot)));
  assert.deepEqual(compterTypes(type, "", retenir), { total: 3, estEntier: true, types: [{ valeur: "Personne", nombre: 2, actif: false }, { valeur: "Organisation", nombre: 1, actif: false }] });
  const choisi = choisirSeule("", "types", "Personne");
  assert.equal(choisi, "type:Personne");
  assert.deepEqual(compterTypes(type, choisi, retenir), { total: 3, estEntier: false, types: [{ valeur: "Personne", nombre: 2, actif: true }, { valeur: "Organisation", nombre: 1, actif: false }] }, "les autres types restent comptés");
  assert.equal(choisirSeule("type:Personne sophie", "types", "Organisation"), "type:Organisation sophie", "un total remplace l'autre, et le texte cherché reste");
  assert.equal(choisirSeule("type:Personne sophie", "types"), "sophie");
  assert.deepEqual(compterTypes(type, "sophie", retenir).types.map(({ nombre }) => nombre), [1, 0], "un type sans résultat reste affiché");
  assert.deepEqual(compterTypes(type, "", () => contacts.slice(0, 2)).types, [], "un seul type : le total suffit");
  assert.deepEqual(compterTypes({ ...type, valeurs: ["Personne", "Organisation"] }, "", () => contacts.slice(0, 2)).types.map(({ nombre }) => nombre), [2, 0], "valeurs annoncées : toujours comptées");
  assert.deepEqual(compterTypes(undefined, "", retenir), { total: 3, estEntier: true, types: [] });
});
