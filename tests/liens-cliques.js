// Clic sur un lien dans le texte d'une note : il ouvre toujours le lien, et un glissement ne l'ouvre jamais.
import assert from "node:assert/strict";
import { test } from "node:test";
import { suivreLiens } from "../src/renderer/noeuds-visuels.js";

const LIEN = { closest: () => ({ dataset: { adresse: "Protocole.md" } }) };
const TEXTE = { closest: () => null };
const ACTIVE = { editable: true, hasFocus: () => true }; // le curseur est dans la note

// Presse le bouton de la souris sur un élément, puis le relâche plus loin. Retourne les liens ouverts.
function cliquer(cible, { deplacement = 0, button = 0, ...touches } = {}) {
  const ouverts = [];
  const { mousedown, click, auxclick } = suivreLiens((...lien) => ouverts.push(lien));
  const creerEvenement = (clientX) => ({ target: cible, button, clientX, clientY: 10, preventDefault() {}, ...touches });
  mousedown(ACTIVE, creerEvenement(100));
  (button === 0 ? click : auxclick)(ACTIVE, creerEvenement(100 + deplacement));
  return ouverts;
}

test("un clic ouvre le lien, même quand le curseur est dans la note", () => {
  assert.deepEqual(cliquer(LIEN), [["Protocole.md", undefined]]);
  assert.deepEqual(cliquer(LIEN, { deplacement: 2 }), [["Protocole.md", undefined]]);
  assert.deepEqual(cliquer(TEXTE), []);
});

test("Cmd, Ctrl et le bouton du milieu ouvrent un onglet, et Majuscule une fenêtre", () => {
  for (const touche of [{ metaKey: true }, { ctrlKey: true }, { button: 1 }]) assert.deepEqual(cliquer(LIEN, touche), [["Protocole.md", "onglet"]]);
  assert.deepEqual(cliquer(LIEN, { shiftKey: true }), [["Protocole.md", "fenetre"]]);
  assert.deepEqual(cliquer(LIEN, { button: 2 }), []);
});

test("un glissement sélectionne le texte et n'ouvre rien", () => {
  assert.deepEqual(cliquer(LIEN, { deplacement: 30 }), []);
});
