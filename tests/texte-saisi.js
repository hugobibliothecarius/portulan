import assert from "node:assert/strict";
import { test } from "node:test";
import { corrigerSaisie } from "../src/renderer/texte-saisi.js";

test("Un retour de ligne collé devient une espace", () => {
  assert.equal(corrigerSaisie("  Diffuser six épisodes\n  de 15 minutes \n"), "Diffuser six épisodes de 15 minutes");
});

test("Un champ de plusieurs textes conserve un texte par ligne", () => {
  assert.equal(corrigerSaisie(" Avis de Louis \n\n  Accord écrit\n", true), "Avis de Louis\nAccord écrit");
});

test("Un champ vide demeure vide", () => {
  assert.equal(corrigerSaisie(" \n "), "");
  assert.equal(corrigerSaisie(" \n ", true), "");
});
