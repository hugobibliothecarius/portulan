// Modifie et retire un lien dans Milkdown, par le Markdown écrit. « ¦ » est le curseur, et « ‹ » et « › » limitent la sélection. Aucune fenêtre n'est ouverte.
import { test } from "node:test";
import assert from "node:assert/strict";
import { defaultValueCtx, editorStateCtx, parserCtx, serializerCtx } from "@milkdown/kit/core";
import { TextSelection } from "@milkdown/kit/prose/state";
import { changerLien, ecrireCible, retirerLien, trouverLien } from "../src/renderer/lien-vise.js";
import { reglerMilkdown } from "../src/renderer/milkdown.js";

const ctx = (await reglerMilkdown().enableView(false).config((contexte) => contexte.set(defaultValueCtx, "")).create()).ctx;
const lire = (texte) => ctx.get(parserCtx)(texte);
const ecrire = (doc) => ctx.get(serializerCtx)(doc).trim();

// Les repères sont cherchés dans le document lu, puis retirés.
function ouvrir(ecrit) {
  const { schema } = ctx.get(editorStateCtx);
  const { tr } = ctx.get(editorStateCtx);
  tr.replaceWith(0, tr.doc.content.size, lire(ecrit).content);
  const reperes = [];
  tr.doc.descendants((noeud, position) => { if (noeud.isText) for (const { index } of noeud.text.matchAll(/[‹›¦]/g)) reperes.push(position + index); });
  for (const place of reperes.toReversed()) tr.delete(place, place + 1);
  tr.setSelection(TextSelection.create(tr.doc, reperes[0], reperes.length > 1 ? reperes[1] - 1 : reperes[0]));
  assert.ok(schema.marks.link);
  return { tr, lien: trouverLien(tr) };
}
const NOTE = { titre: "Budget", adresse: "../finances/Budget.md" };

const cas = [
  // [texte, champ, après « Modifier », après « Retirer »]
  ["Lire le [proto¦cole](Protocole.md) ici", "Protocole", "Lire le [protocole](../finances/Budget.md) ici", "Lire le protocole ici"],
  ["Lire le [Proto¦cole](a/Protocole.md)", "Protocole", "Lire le [Budget](../finances/Budget.md)", "Lire le Protocole"], // le texte est le titre de la note
  ["Lire [‹le guide›](https://exemple.org/a) ici", "https://exemple.org/a", "Lire [le guide](../finances/Budget.md) ici", "Lire le guide ici"],
  ["Lire [le **gui¦de** relu](Plan%20A.md)", "Plan A", "Lire [le **guide** relu](../finances/Budget.md)", "Lire le **guide** relu"],
  ["Lire ¦[[Protocole]] ici", "Protocole", "Lire [Budget](../finances/Budget.md) ici", "Lire Protocole ici"],
  ["Lire ¦[[a/Protocole|la règle]] ici", "Protocole", "Lire [la règle](../finances/Budget.md) ici", "Lire la règle ici"],
  ["Lire **¦[[Protocole]]** ici", "Protocole", "Lire **[Budget](../finances/Budget.md)** ici", "Lire **Protocole** ici"],
  ["[un](a.md)¦[deux](b.md)", "b", "[un](a.md)[deux](../finances/Budget.md)", "[un](a.md)deux"],
];
for (const [ecrit, cible, modifie, retire] of cas) test(`le lien de « ${ecrit} » est modifié, puis retiré`, () => {
  const { tr, lien } = ouvrir(ecrit);
  assert.equal(ecrireCible(lien), cible);
  assert.equal(ecrire(changerLien(tr, lien, NOTE).doc), modifie);
  const autre = ouvrir(ecrit);
  assert.equal(ecrire(retirerLien(autre.tr, autre.lien).doc), retire);
});

test("aucun lien hors du texte d'un lien, dans un passage plus large ou pour un fichier inséré", () => {
  for (const ecrit of ["Li¦re le [protocole](Protocole.md)", "‹Lire le [protocole](Protocole.md)›", "Voir ¦![[plan.png]]"]) assert.equal(ouvrir(ecrit).lien, undefined, ecrit);
});

test("un lien dont le texte est une adresse ne peut pas être retiré, car il serait lu de nouveau", () => {
  for (const ecrit of ["Voir ¦https://exemple.org/a ici", "Voir [www.exe¦mple.org](https://exemple.org)", "Écrire à ¦alice@exemple.org"]) assert.equal(ouvrir(ecrit).lien.estRetirable, false, ecrit);
  assert.equal(ouvrir("Voir [le gui¦de](https://exemple.org)").lien.estRetirable, true);
});
