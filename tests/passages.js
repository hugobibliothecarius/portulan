// Vérifie la place d'un passage commenté dans un texte qui change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { Text } from "@codemirror/state";
import * as Y from "yjs";
import { choisirPassage, decrireBulle, decrirePassage, nommerBulle, nommerClasse, situerPassage } from "../src/renderer/passages.js";

const PASSAGE = "de 30 à 90 minutes";
function preparer(contenu = `Entrevues, ${PASSAGE}, en français.`) {
  const texte = new Y.Doc().getText("contenu");
  texte.insert(0, contenu);
  const from = contenu.indexOf(PASSAGE);
  return { texte, passage: decrirePassage(texte, { from, to: from + PASSAGE.length }) };
}
const lire = (texte, passage) => {
  const place = situerPassage(texte, passage);
  return place && texte.toString().slice(place.from, place.to);
};

test("un passage suit le texte écrit avant lui, à ses bords et à l'intérieur", () => {
  const { texte, passage } = preparer();
  assert.equal(passage.citation, PASSAGE);
  assert.match(passage.debut, /^[\w+/]+=*$/);
  texte.insert(0, "Protocole. ");
  assert.equal(lire(texte, passage), PASSAGE);
  const debut = texte.toString().indexOf(PASSAGE);
  texte.insert(debut + PASSAGE.length, " environ");
  texte.insert(debut, "durée ");
  assert.equal(lire(texte, passage), PASSAGE, "le texte ajouté à ses bords n'en fait pas partie");
  texte.insert(texte.toString().indexOf("90"), "ou ");
  assert.equal(lire(texte, passage), "de 30 à ou 90 minutes");
});

test("un passage est le même pour une autre personne", () => {
  const { texte, passage } = preparer();
  const autre = new Y.Doc();
  Y.applyUpdate(autre, Y.encodeStateAsUpdate(texte.doc));
  autre.getText("contenu").insert(0, "Avant. ");
  assert.equal(lire(autre.getText("contenu"), passage), PASSAGE);
});

test("un passage effacé n'a plus de place, et la citation retrouve un passage déplacé", () => {
  const { texte, passage } = preparer();
  const debut = texte.toString().indexOf(PASSAGE);
  texte.delete(debut, PASSAGE.length);
  assert.equal(situerPassage(texte, passage), null);
  texte.insert(0, `${PASSAGE}. `);
  assert.deepEqual(situerPassage(texte, passage), { from: 0, to: PASSAGE.length });
  texte.insert(0, `${PASSAGE}. `);
  assert.equal(situerPassage(texte, passage), null, "deux passages pareils : aucun n'est choisi");
});

test("une position illisible ou d'une autre note est ignorée", () => {
  const { texte } = preparer();
  const autre = preparer(`${"a".repeat(50)}${PASSAGE}`);
  assert.equal(lire(texte, { ...autre.passage, citation: "absent" }), null);
  assert.equal(lire(texte, { debut: "////", fin: "a", citation: "français" }), "français");
});

test("une longue sélection a une citation abrégée", () => {
  const texte = new Y.Doc().getText("contenu");
  texte.insert(0, "a".repeat(400));
  const passage = decrirePassage(texte, { from: 0, to: 400 });
  assert.equal(passage.citation.length, 300);
  assert.deepEqual(situerPassage(texte, passage), { from: 0, to: 400 });
});

test("sans sélection, le passage est la ligne, sans ses signes de mise en forme", () => {
  const lignes = ["## Portée", "- [ ] À faire", "> 1. Citation  ", "", "Texte simple"];
  const doc = Text.of(lignes);
  const choisir = (rang) => {
    const passage = choisirPassage(doc, { from: 0, to: 0 }, doc.line(rang).to);
    return passage && doc.sliceString(passage.from, passage.to);
  };
  assert.deepEqual([1, 2, 3, 4, 5].map(choisir), ["Portée", "À faire", "Citation", undefined, "Texte simple"]);
  assert.deepEqual(choisirPassage(doc, { from: 2, to: 9 }), { from: 3, to: 9 }, "les espaces de ses bords n'en font pas partie");
});

test("une bulle compte les conversations non résolues, et montre une coche si elles le sont toutes", () => {
  const [resolue, active] = [{ id: "a", nombre: 3, estResolue: true }, { id: "b", nombre: 2, estResolue: false }];
  assert.deepEqual(decrireBulle([resolue, active]), { ids: ["b", "a"], nombre: 2, estResolue: false, estNonLue: false });
  assert.deepEqual(decrireBulle([resolue]), { ids: ["a"], nombre: 0, estResolue: true, estNonLue: false });
});

test("une bulle est non lue si une seule de ses conversations l'est, et son infobulle le dit", () => {
  const lue = { id: "a", nombre: 1, estResolue: false, estNonLue: false };
  assert.equal(decrireBulle([lue, { ...lue, id: "b", estNonLue: true }]).estNonLue, true);
  assert.equal(decrireBulle([lue]).estNonLue, false);
  assert.equal(nommerBulle({ nombre: 1, estNonLue: true }), "1 commentaire non lu");
  assert.equal(nommerBulle({ nombre: 1, estNonLue: false }), "1 commentaire");
  assert.equal(nommerBulle({ nombre: 3, estNonLue: true }), "3 commentaires, dont au moins un non lu");
  assert.equal(nommerBulle({ nombre: 3, estNonLue: false }), "3 commentaires");
  assert.equal(nommerBulle({ nombre: 0, estResolue: true, estNonLue: true }), "Conversation résolue, non lue");
});

test("un passage résolu est souligné, et surligné quand sa fenêtre est ouverte", () => {
  assert.equal(nommerClasse({ id: "a", estResolue: false }, []), "passage-commente");
  assert.equal(nommerClasse({ id: "a", estResolue: true }, []), "passage-resolu");
  assert.equal(nommerClasse({ id: "a", estResolue: true }, ["a"]), "passage-commente choisi");
  assert.equal(nommerClasse({ from: 0, to: 4 }, []), "passage-commente choisi");
});
