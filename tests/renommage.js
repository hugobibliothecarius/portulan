// Vérifie la correction des liens vers une note renommée.
import { test } from "node:test";
import assert from "node:assert/strict";
import { lireNomNote } from "../src/shared/note.js";
import { corrigerLiens, retirerLiens } from "../src/shared/renommage.js";
import { lireSuivi } from "../src/shared/suivi.js";

const corriger = (texte, options = {}) =>
  corrigerLiens(texte, { source: "Atelier", ancien: "plan", nouveau: "Plan d'été (2027)", autres: [], ...options });

test("les liens vers la note renommée suivent son nom", () => {
  for (const [avant, apres] of [
    ["[plan](plan.md)", "[Plan d'été (2027)](Plan%20d'%C3%A9t%C3%A9%20%282027%29.md)"],
    ["[Notre plan](./Plan.md#jalons)", "[Notre plan](./Plan%20d'%C3%A9t%C3%A9%20%282027%29.md#jalons)"],
    ["[Notre plan](<plan.md>) : suite", "[Notre plan](<Plan d'été (2027).md>) : suite"],
    ["[[plan]], [[Plan|le plan]], ![[plan#But]]", "[[Plan d'été (2027)]], [[Plan d'été (2027)|le plan]], ![[Plan d'été (2027)#But]]"],
    ["```portulan\ndocuments\n[A](plan.md)\n```", "```portulan\ndocuments\n[A](Plan%20d'%C3%A9t%C3%A9%20%282027%29.md)\n```"],
  ]) assert.equal(corriger(avant), apres);
});

test("les autres liens et les blocs de code ne changent pas", () => {
  for (const texte of [
    "[plan](https://exemple.org/plan.md)", "[plan](plan.pdf)", "[a](plan2.md) [[plan2]] plan", "[a](sous-dossier/plan.md)",
    "```\n[plan](plan.md)\n```", "~~~md\n[[plan]]\n~~~",
  ]) assert.equal(corriger(texte), texte);
  assert.equal(corriger("```\n[[plan]]\n```\n[[plan]]", { nouveau: "b" }), "```\n[[plan]]\n```\n[[b]]");
});

test("un lien est lu à partir du dossier de la note", () => {
  const options = { ancien: "rencontres/lundi", nouveau: "rencontres/mardi", source: "rencontres/bilan" };
  assert.equal(corriger("[a](lundi.md) [[lundi]]", options), "[a](mardi.md) [[mardi]]");
  const racine = { ...options, source: "Atelier" };
  assert.equal(corriger("[a](rencontres/lundi.md) [b](lundi.md)", racine), "[a](rencontres/mardi.md) [b](lundi.md)");
  assert.equal(corriger("[[rencontres/lundi]] [[lundi]]", racine), "[[rencontres/mardi]] [[mardi]]");
  assert.equal(corriger("[[lundi]]", { ...racine, autres: ["lundi"] }), "[[lundi]]", "une autre note a ce nom");
});

test("l'entête reste lisible, et l'adresse corrigée désigne la note", () => {
  const texte = "---\nattentes:\n  - 'Relire [[plan]]'\n  - 'Lire [plan](plan.md)'\n---\n";
  assert.deepEqual(lireSuivi(corriger(texte)).attentes, ["Relire [[Plan d'été (2027)]]", "Lire [Plan d'été (2027)](Plan%20d'%C3%A9t%C3%A9%20%282027%29.md)"]);
  for (const nouveau of ["100 %", "a#b", "É (1)", "[x]"]) {
    for (const lien of ["[a](plan.md)", "[a](<plan.md>)"]) {
      const adresse = corriger(lien, { nouveau }).match(/\]\(<?(.*?)>?\)$/)[1];
      assert.equal(lireNomNote(adresse), nouveau, lien);
    }
  }
});

test("un lien d'un autre projet suit la note renommée", () => {
  const options = { projetSource: "atelier", projetCible: "budget", nouveau: "bilan" };
  assert.equal(corriger("[plan](../budget/plan.md) [a](plan.md) [[plan]]", options), "[bilan](../budget/bilan.md) [a](plan.md) [[plan]]");
  assert.equal(corriger("[a](../../budget/plan.md)", { ...options, source: "rencontres/lundi" }), "[a](../../budget/bilan.md)");
  assert.equal(corriger("[a](../budget/plan.md)", { ...options, projetCible: "carte" }), "[a](../budget/plan.md)");
});

test("les liens vers une note supprimée sont retirés, et leur texte reste écrit", () => {
  const retirer = (texte, options = {}) => retirerLiens(texte, { source: "Atelier", cible: "Plan", autres: [], ...options });
  for (const [avant, apres] of [
    ["Voir [le \\[plan\\]](./plan.md#jalons), puis [B](B.md).", "Voir le \\[plan\\], puis [B](B.md)."],
    ["[Plan](<Plan.md>) (suite) et [Plan](Plan.md \"Infobulle\")", "Plan (suite) et Plan"],
    ["[[Plan]], [[plan|le plan]], [[Plan#But]], [[Plan#But|but]], [[Plan.md]], [[Autre]]", "Plan, le plan, Plan, but, Plan, [[Autre]]"],
    ["---\nparticipants:\n  - \"[[Plan]]\"\n---\n", "---\nparticipants:\n  - \"Plan\"\n---\n"],
    ["```md\n[[Plan]]\n```\n[[Plan]]", "```md\n[[Plan]]\n```\nPlan"],
    ["[Plan](../autre/Plan.md) et [Plan](Plan.md", "[Plan](../autre/Plan.md) et [Plan](Plan.md"],
  ]) assert.equal(retirer(avant), apres);
  assert.equal(retirer("[Plan](../guide/Plan.md) [[Plan]]", { projetSource: "atlas", projetCible: "guide" }), "Plan [[Plan]]");
});
