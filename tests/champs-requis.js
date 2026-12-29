import assert from "node:assert/strict";
import { test } from "node:test";
globalThis.window = { addEventListener() {}, pont: {} };
const element = () => ({ append() {}, addEventListener() {}, hidePopover() {} });
globalThis.document = { createElement: element, addEventListener() {}, body: element(), documentElement: element() };
const { decrireVides, trouverVides } = await import("../src/renderer/champs-requis.js");

const creerSaisie = (value, { required = true, disabled = false, estMasquee = false } = {}) => ({ value, required, disabled, closest: () => (estMasquee ? {} : null) });

test("un champ obligatoire vide, ou fait seulement d'espaces, manque", () => {
  const [vide, espaces, rempli] = [creerSaisie(""), creerSaisie("  \n"), creerSaisie("Guide")];
  assert.deepEqual(trouverVides([vide, espaces, rempli]), [vide, espaces]);
});

test("un champ facultatif, désactivé ou masqué ne manque pas", () => {
  assert.deepEqual(trouverVides([creerSaisie("", { required: false }), creerSaisie("", { disabled: true }), creerSaisie("", { estMasquee: true })]), []);
});

test("le motif nomme chaque champ vide", () => {
  assert.equal(decrireVides([]), undefined);
  assert.equal(decrireVides(["Titre"]), "Champ à remplir : Titre");
  assert.equal(decrireVides(["Prénom", "Nom"]), "Champs à remplir : Prénom, Nom");
});
