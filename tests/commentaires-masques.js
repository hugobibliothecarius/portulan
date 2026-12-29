// Vérifie le choix de masquer une conversation résolue dans le texte.
import { beforeEach, test } from "node:test";
import assert from "node:assert/strict";
import { estMasquee, reglerMasque } from "../src/renderer/commentaires-masques.js";

const resoudre = (id, date = "2026-12-26T12:00:00.000Z") => ({ id, resolution: { date } });

beforeEach(() => {
  const contenu = new Map();
  globalThis.localStorage = { getItem: (cle) => contenu.get(cle) ?? null, setItem: (cle, valeur) => contenu.set(cle, valeur) };
});

test("une conversation est masquée pour une seule personne, puis affichée de nouveau", () => {
  assert.equal(estMasquee("alice", resoudre("a")), false);
  reglerMasque("alice", resoudre("a"), true);
  assert.equal(estMasquee("alice", resoudre("a")), true);
  assert.equal(estMasquee("alice", resoudre("b")), false);
  assert.equal(estMasquee("benoit", resoudre("a")), false);
  reglerMasque("alice", resoudre("a"), false);
  assert.equal(estMasquee("alice", resoudre("a")), false);
});

test("une conversation rouverte, puis résolue de nouveau, n'est plus masquée", () => {
  reglerMasque("alice", resoudre("a"), true);
  assert.equal(estMasquee("alice", { id: "a", resolution: null }), false);
  assert.equal(estMasquee("alice", resoudre("a", "2026-12-27T12:00:00.000Z")), false);
});

test("les plus anciens choix sont oubliés", () => {
  for (let rang = 0; rang <= 1000; rang += 1) reglerMasque("alice", resoudre(`c${rang}`), true);
  assert.equal(estMasquee("alice", resoudre("c0")), false);
  assert.equal(estMasquee("alice", resoudre("c1000")), true);
});
