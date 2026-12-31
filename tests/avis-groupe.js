// Vérifie ce que l'application annonce à un membre retiré, et à tous quand le serveur du groupe est inaccessible.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decrireEtat, trouverEtat } from "../src/main/avis-groupe.js";

const ALICE = { nom: "Alice Martin", role: "proprietaire" };
const BENOIT = { nom: "Benoît Roy", role: "membre" };
const maintenant = new Date("2026-12-28T12:00:00");
const situer = (role, etat = {}) => trouverEtat({ equipe: { role, adresse: "", membres: [ALICE, BENOIT] }, joignable: true, maintenant, ...etat });
const decrire = (...etat) => decrireEtat(situer(...etat), "Archives orales");

test("un membre retiré l'apprend, même sans liste", () => {
  assert.equal(decrire("membre", { refus: true, equipe: undefined }), "Vous n'êtes plus membre du groupe «\u00a0Archives orales\u00a0».");
  assert.match(decrire("membre", { refus: "appareil" }), /^Cet appareil n'est plus lié/);
  assert.match(decrire("membre", { refus: "expire" }), /^L'accès de cet appareil au groupe .* a expiré\.$/);
  assert.match(decrire("membre", { refus: "groupe" }), /a été supprimé\.$/);
  assert.equal(situer("membre", { equipe: undefined }), undefined);
});

test("le propriétaire apprend que les membres n'ont plus accès", () => {
  assert.deepEqual(situer("proprietaire", { estHote: true }), { etat: "sansAdresse" });
  assert.equal(situer("proprietaire", { estHote: false }), undefined, "un serveur dédié");
  assert.equal(situer("proprietaire", { estHote: true, equipe: { role: "proprietaire", adresse: "wss://groupe.exemple.org", membres: [ALICE, BENOIT] } }), undefined);
  assert.equal(situer("proprietaire", { estHote: true, equipe: { role: "proprietaire", adresse: "", membres: [ALICE] } }), undefined, "seul dans le groupe");
});

test("un membre apprend que le serveur est déplacé, ou inaccessible depuis plus de sept jours", () => {
  assert.equal(situer("membre", { estDeplace: true }), undefined, "le serveur répond");
  assert.equal(decrire("membre", { joignable: false, estDeplace: true }), "Le serveur du groupe a été déplacé. Le propriétaire, Alice Martin, doit ajouter une adresse publique.");
  assert.equal(situer("membre", { joignable: false, reception: "2026-12-22T12:00:00" }), undefined, "une coupure passagère");
  assert.equal(situer("membre", { joignable: false }), undefined, "aucune date connue");
  assert.equal(decrire("membre", { joignable: false, reception: "2026-12-14T12:00:00" }), "Le serveur du groupe est inaccessible depuis le 14 déc. 2026. Vos modifications sont enregistrées sur cet appareil. Communiquez avec le propriétaire, Alice Martin.");
  assert.match(decrire("membre", { joignable: false, reception: "2026-12-01T12:00:00" }), /depuis le 1er déc. 2026\./);
});
