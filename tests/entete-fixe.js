import assert from "node:assert/strict";
import { test } from "node:test";
import { laissePlace } from "../src/renderer/entete-fixe.js";

test("l'entête reste en place si le texte conserve au moins 120 pixels", () => {
  assert.equal(laissePlace(760, [97, 113, 44]), true);
  assert.equal(laissePlace(374, [97, 113, 44]), true);
  assert.equal(laissePlace(373, [97, 113, 44]), false);
});
