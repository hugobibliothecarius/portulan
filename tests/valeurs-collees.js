import assert from "node:assert/strict";
import { test } from "node:test";
import { lireTexteTableur } from "../src/renderer/valeurs-collees.js";

test("lit les cellules copiées d'un tableur", () => {
  assert.deepEqual(lireTexteTableur("Nom\tÂge\r\nLi\t4\r\n"), [["Nom", "Âge"], ["Li", "4"]]);
  assert.deepEqual(lireTexteTableur("a\t\n\tb"), [["a", ""], ["", "b"]]);
});

test("lit une cellule entre guillemets, avec un retour à la ligne", () => {
  assert.deepEqual(lireTexteTableur("\"un\ndeux\"\t\"dit \"\"oui\"\"\"\n"), [["un\ndeux", "dit \"oui\""]]);
  assert.deepEqual(lireTexteTableur("\"non\" fermé\tb"), [["\"non\" fermé", "b"]]);
});

test("un texte ordinaire n'est pas un tableau", () => {
  assert.equal(lireTexteTableur("une phrase\nune autre"), null);
  assert.equal(lireTexteTableur("\tretrait\nsans retrait"), null);
});
