// Vérifie la présence : seulement qui écrit, jamais qui lit.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as Y from "yjs";
import { decoderPosition, encoderPosition } from "../src/renderer/passages.js";
import { epurerPresence, listerAuteurs, nommerAuteurs } from "../src/shared/presence.js";

const BENOIT = { personne: "benoit", nom: "Benoît Roy", peutEcrire: true };

test("le serveur transmet seulement l'endroit où une personne écrit, avec son vrai nom", () => {
  assert.deepEqual(epurerPresence({ ecriture: "AQID", nom: "Alice Martin", personne: "alice", cursor: 3 }, BENOIT), { ecriture: "AQID", personne: "benoit", nom: "Benoît Roy" });
  assert.deepEqual(epurerPresence({}, BENOIT), {}, "une personne qui lit n'est pas nommée");
  assert.deepEqual(epurerPresence({ ecriture: null }, BENOIT), {});
  assert.deepEqual(epurerPresence(null, BENOIT), {});
  assert.deepEqual(epurerPresence({ ecriture: "AQID" }, { ...BENOIT, peutEcrire: false }), {}, "une personne en lecture seule n'écrit pas");
  assert.deepEqual(epurerPresence({ ecriture: "<b>" }, BENOIT), {});
  assert.deepEqual(epurerPresence({ ecriture: "A".repeat(500) }, BENOIT), {});
});

test("une personne est nommée une fois, et ne se voit pas elle-même", () => {
  const etats = [{}, { ecriture: "a", personne: "chloe", nom: "Chloé Gagnon" }, { ecriture: "b", personne: "benoit", nom: "Benoît Roy" }, { ecriture: "c", personne: "benoit", nom: "Benoît Roy" }, { ecriture: "d", personne: "alice", nom: "Alice Martin" }];
  assert.deepEqual(listerAuteurs(etats, "alice").map(({ nom }) => nom), ["Benoît Roy", "Chloé Gagnon"]);
  assert.equal(nommerAuteurs([]), "");
  assert.equal(nommerAuteurs(["Benoît Roy"]), "Benoît Roy écrit…");
  assert.equal(nommerAuteurs(["Benoît Roy", "Chloé Gagnon"]), "Benoît Roy et Chloé Gagnon écrivent…");
  assert.equal(nommerAuteurs(["a", "b", "c"]), "3 personnes écrivent…");
});

test("la position suit le texte", () => {
  const texte = new Y.Doc().getText("contenu");
  texte.insert(0, "Entrevues en français");
  const position = encoderPosition(texte, 9);
  texte.insert(0, "Les ");
  assert.equal(decoderPosition(texte, position), 13);
  assert.equal(decoderPosition(texte, "////"), undefined);
});
