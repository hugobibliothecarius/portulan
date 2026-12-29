// Vérifie les liens d'une note qui change de projet, et ceux qui mènent à elle.
import { test } from "node:test";
import assert from "node:assert/strict";
import { deplacerLiens } from "../src/shared/liens-deplaces.js";

const NOMS = ["Mandats/Formation", "Journal/2026-12-18", "Contacts/Léa Roy"];
const envoyer = (texte) => deplacerLiens(texte, { depart: "Hors projets/Mandats/", arrivee: "mandat/", noms: NOMS });

test("le texte d'un mandat envoyé conserve ses liens", () => {
  for (const [texte, attendu] of [
    ["[Guide](../../guide/Guide.md#But)", "[Guide](../guide/Guide.md#But)"],
    ["[Jour](../Journal/2026-12-18.md)", "[Jour](../Hors%20projets/Journal/2026-12-18.md)"],
    ["[Site](https://exemple.org/a.md)", "[Site](https://exemple.org/a.md)"],
    ["[[Inconnue]] et [[2026-12-18]]", "[[Inconnue]] et [2026-12-18](../Hors%20projets/Journal/2026-12-18.md)"],
    ["```\n[Guide](../../guide/Guide.md)\n```", "```\n[Guide](../../guide/Guide.md)\n```"],
    ['---\nprojet: "[[Guide]]"\n---\n', '---\nprojet: "[[Guide]]"\n---\n'],
  ]) assert.equal(envoyer(texte), attendu);
});

test("les autres notes suivent le mandat envoyé", () => {
  const suivre = (chemin) => (chemin === "Hors projets/Mandats/Formation" ? "formation/Formation continue" : chemin);
  const corriger = (texte) => deplacerLiens(texte, { depart: "Hors projets/Journal/", noms: NOMS, suivre });
  assert.equal(corriger("[F](../Mandats/Formation.md#But) et [Léa](<../Contacts/Léa Roy.md>)"), "[F](../../formation/Formation%20continue.md#But) et [Léa](<../Contacts/Léa Roy.md>)");
});
