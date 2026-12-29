// Vérifie la fusion d'une modification externe avec la note partagée.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as Y from "yjs";
import { integrer } from "../src/shared/fusion.js";

// Simule une modification externe et une modification partagée faites en même temps,
// à partir du même texte. Retourne le texte fusionné.
function fusionner(depart, externe, modifierNote = () => {}) {
  const note = new Y.Doc();
  const texte = note.getText("contenu");
  texte.insert(0, depart);
  const base = Y.encodeStateAsUpdate(note);
  modifierNote(texte);
  Y.applyUpdate(note, integrer(base, externe));
  return texte.toString();
}

test("une modification externe seule est reprise telle quelle", () => {
  assert.equal(fusionner("Un deux trois", "Un 2 trois"), "Un 2 trois");
});

test("deux modifications à des endroits différents sont conservées", () => {
  const resultat = fusionner("Titre\nTexte", "Titre externe\nTexte", (t) => t.insert(t.length, " partagé"));
  assert.equal(resultat, "Titre externe\nTexte partagé");
});

test("deux ajouts au même endroit sont conservés, l'un après l'autre", () => {
  const resultat = fusionner("Note : ", "Note : externe", (t) => t.insert(t.length, "partagé"));
  assert.ok(["Note : externepartagé", "Note : partagéexterne"].includes(resultat), resultat);
});

test("un émoji remplacé par un émoji voisin reste entier", () => {
  assert.equal(fusionner("Été 😀!", "Été 😁!"), "Été 😁!");
});

test("les fins de ligne de Windows ne créent aucune modification", () => {
  assert.equal(fusionner("a\nb", "a\r\nb"), "a\nb");
});

test("un ajout partagé reste en place entre deux modifications externes", () => {
  const resultat = fusionner("début\nmilieu\nfin\n", "DÉBUT\nmilieu\nFIN\n", (t) => t.insert(12, " partagé"));
  assert.equal(resultat, "DÉBUT\nmilieu partagé\nFIN\n");
});

test("un retrait partagé reste appliqué entre deux modifications externes", () => {
  const resultat = fusionner("début\nmilieu\nfin\n", "DÉBUT\nmilieu\nFIN\n", (t) => t.delete(6, 7));
  assert.equal(resultat, "DÉBUT\nFIN\n");
});

test("un mot remplacé des deux côtés : les deux versions sont conservées", () => {
  const resultat = fusionner("le chat dort", "le chien dort", (t) => { t.delete(3, 4); t.insert(3, "loup"); });
  assert.ok(["le chienloup dort", "le loupchien dort"].includes(resultat), resultat);
});
