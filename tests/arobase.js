import assert from "node:assert/strict";
import { test } from "node:test";
import { couperNommes, lireSaisieNom, listerNommes, renommerNommes } from "../src/shared/arobase.js";

const NOMS = ["Benoît Roy", "Anne Roy", "Anne Roy-Côté", null];

test("« @ » nomme une personne par son nom complet", () => {
  assert.deepEqual(listerNommes("Bonjour @Benoît Roy, et (@Anne Roy-Côté)! @Benoît Roy", NOMS), ["Benoît Roy", "Anne Roy-Côté"]);
  assert.deepEqual(["@Anne Royer", "@Anne Roy-Lee", "courriel@Anne Roy", "https://exemple.org/@Anne Roy", "@Inconnue", "@"].flatMap((texte) => listerNommes(texte, NOMS)), []);
  assert.deepEqual([listerNommes("@Anne Roy", []), listerNommes("@null", [null])], [[], []]);
  assert.deepEqual(couperNommes("Oui @Anne Roy.", NOMS), [{ texte: "Oui ", estNomme: false }, { texte: "@Anne Roy", estNomme: true }, { texte: ".", estNomme: false }]);
  assert.equal(renommerNommes("@Anne Roy et @Anne Roy-Côté", new Map([["Anne Roy", "Anne Lee"]])), "@Anne Lee et @Anne Roy-Côté");
});

test("un nom en cours d'écriture commence par « @ »", () => {
  assert.deepEqual(lireSaisieNom("Oui @Ben", 8), { debut: 4, cherche: "Ben" });
  assert.deepEqual(lireSaisieNom("@Benoît R et suite", 9), { debut: 0, cherche: "Benoît R" });
  assert.deepEqual([["a@b", 3], ["@ b", 3], ["@Ben\nsuite", 10], ["texte", 5]].map(([texte, curseur]) => lireSaisieNom(texte, curseur)), Array(4).fill(undefined));
});
