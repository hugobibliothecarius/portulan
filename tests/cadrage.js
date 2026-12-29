// Vérifie le cadre d'une photo : il se déplace et change de taille sans sortir de l'image.
import { test } from "node:test";
import assert from "node:assert/strict";
import { centrer, deplacer, etirer, suivreTouche } from "../src/renderer/cadrage.js";

const IMAGE = { width: 1000, height: 800 };
const CADRE = { x: 300, y: 200, cote: 400 };

test("le premier cadre est le plus grand possible, au centre", () => {
  assert.deepEqual(centrer(IMAGE), { x: 100, y: 0, cote: 800 });
  assert.deepEqual(centrer({ width: 300, height: 900 }), { x: 0, y: 300, cote: 300 });
});

test("un cadre déplacé reste dans l'image", () => {
  assert.deepEqual(deplacer(CADRE, 50, -20, IMAGE), { x: 350, y: 180, cote: 400 });
  assert.deepEqual(deplacer(CADRE, 5000, 5000, IMAGE), { x: 600, y: 400, cote: 400 });
  assert.deepEqual(deplacer(CADRE, -5000, -5000, IMAGE), { x: 0, y: 0, cote: 400 });
});

test("un coin étiré laisse le coin opposé à sa place", () => {
  assert.deepEqual(etirer(CADRE, { droite: true, bas: true }, { x: 800, y: 600 }, IMAGE), { x: 300, y: 200, cote: 500 });
  assert.deepEqual(etirer(CADRE, { droite: false, bas: false }, { x: 400, y: 350 }, IMAGE), { x: 400, y: 300, cote: 300 });
  assert.deepEqual(etirer(CADRE, { droite: true, bas: false }, { x: 5000, y: 0 }, IMAGE), { x: 300, y: 0, cote: 600 }, "le bord du haut arrête le cadre");
  assert.deepEqual(etirer(CADRE, { droite: true, bas: true }, { x: 0, y: 0 }, IMAGE), { x: 300, y: 200, cote: 100 }, "la taille a un minimum");
});

test("les touches déplacent le cadre et changent sa taille autour de son centre", () => {
  assert.deepEqual(suivreTouche(CADRE, "ArrowRight", IMAGE), { x: 316, y: 200, cote: 400 });
  assert.deepEqual(suivreTouche(CADRE, "-", IMAGE), { x: 316, y: 216, cote: 368 });
  assert.deepEqual(suivreTouche(CADRE, "+", IMAGE), suivreTouche(CADRE, "=", IMAGE));
  assert.deepEqual(suivreTouche(centrer(IMAGE), "+", IMAGE), centrer(IMAGE), "le cadre est déjà le plus grand possible");
  assert.equal(suivreTouche(CADRE, "Enter", IMAGE), undefined);
});
