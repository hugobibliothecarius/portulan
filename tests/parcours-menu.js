import assert from "node:assert/strict";
import { test } from "node:test";
import { situerSousMenu, trouverLigne } from "../src/renderer/parcours-menu.js";

const LIGNES = ["Page", "Réglages", "Archives orales", "Patrimoine bâti", "Rejoindre un groupe", "État"];
const presser = (key, rang, autres = {}) => trouverLigne({ key, ...autres }, rang, LIGNES);

test("les flèches parcourent le menu et en font le tour", () => {
  assert.equal(presser("ArrowDown", 0), 1);
  assert.equal(presser("ArrowDown", 5), 0);
  assert.equal(presser("ArrowUp", 0), 5);
  assert.equal(presser("ArrowDown", -1), 0);
  assert.equal(presser("ArrowUp", -1), 5);
});

test("Début et Fin mènent aux extrémités", () => {
  assert.equal(presser("Home", 3), 0);
  assert.equal(presser("End", 3), 5);
});

test("une lettre mène à la prochaine ligne qui commence par elle, sans égard aux accents ni aux majuscules", () => {
  assert.equal(presser("p", 0), 3);
  assert.equal(presser("p", 3), 0);
  assert.equal(presser("P", 1), 3);
  assert.equal(presser("e", 0), 5);
  assert.equal(presser("z", 0), undefined);
});

test("les autres touches et les raccourcis ne changent pas la ligne", () => {
  for (const touche of [" ", "Enter", "Escape", "Tab"]) assert.equal(presser(touche, 0), undefined);
  assert.equal(presser("p", 0, { metaKey: true }), undefined);
  assert.equal(trouverLigne({ key: "Home" }, -1, []), undefined);
});

test("un sous-menu s'ouvre à droite, à gauche si la place manque, et reste dans la fenêtre", () => {
  const situer = (left, right, largeurPage) => situerSousMenu({ left, right }, 144, { ecart: 4, marge: 8, largeurPage });
  assert.equal(situer(100, 308, 1200), 312);
  assert.equal(situer(500, 708, 800), 352);
  assert.equal(situer(60, 268, 400), 248);
});
