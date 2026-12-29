// Vérifie que l'annulation retire seulement le texte de la personne.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as Y from "yjs";
import { annulerDernier, creerAnnulation, suivreAnnulation } from "../src/renderer/annulation.js";

test("l'annulation conserve le texte des autres et du fichier .md", () => {
  const document = new Y.Doc();
  const texte = document.getText("contenu");
  const annulation = creerAnnulation(texte);
  annulation.addTrackedOrigin("éditeur"); // ajout fait par yCollab dans l'application

  const ajouter = (contenu, origine) => document.transact(() => texte.insert(texte.length, contenu), origine);
  ajouter("moi ", "éditeur");
  ajouter("autre ", "serveur");
  ajouter("fichier ", null);

  annulation.undo();
  assert.equal(texte.toString(), "autre fichier ");
  annulation.undo();
  assert.equal(texte.toString(), "autre fichier ", "rien d'autre à annuler");
  annulation.redo();
  assert.equal(texte.toString(), "moi autre fichier ");
});

test("l'annulation suit l'ordre des modifications dans deux notes", () => {
  const [note, projet] = ["note", "projet"].map(() => {
    const texte = new Y.Doc().getText("contenu");
    const annulation = creerAnnulation(texte);
    annulation.addTrackedOrigin("éditeur");
    const editeur = { state: { readOnly: false } };
    suivreAnnulation(editeur, annulation);
    const ecrire = (contenu) => {
      annulation.stopCapturing();
      texte.doc.transact(() => texte.insert(texte.length, contenu), "éditeur");
    };
    return { texte, editeur, ecrire };
  });
  const lire = () => [note, projet].map(({ texte }) => texte.toString());
  note.ecrire("a");
  projet.ecrire("jalon");
  note.ecrire("b");

  annulerDernier("undo");
  assert.deepEqual(lire(), ["a", "jalon"]);
  annulerDernier("undo");
  assert.deepEqual(lire(), ["a", ""]);
  annulerDernier("redo");
  assert.deepEqual(lire(), ["a", "jalon"]);
  annulerDernier("redo");
  assert.deepEqual(lire(), ["ab", "jalon"]);
  projet.editeur.state.readOnly = true;
  note.editeur.state.readOnly = true;
  annulerDernier("undo");
  assert.deepEqual(lire(), ["ab", "jalon"], "rien ne change en lecture seule");
});
