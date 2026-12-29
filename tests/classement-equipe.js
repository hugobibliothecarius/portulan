// Vérifie le type d'une note de l'équipe entre sa modification sur l'ordinateur et la réponse du serveur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { suivreClassements } from "../src/main/classement-equipe.js";
import { listerNotesEquipe } from "../src/renderer/journal-liste.js";

const CHARTE = { id: "c", nom: "Charte", type: "", enregistrement: 10 };
const composer = (...notes) => ({ projets: [], espaceEquipe: { id: "equipe", nom: "Équipe", notes: [{ id: "e", nom: "Équipe" }, ...notes] } });
const lireTitres = (liste) => listerNotesEquipe(liste).map(({ titre }) => titre);

test("une note qui devient une ressource quitte la liste sans attendre le serveur, puis y retourne", () => {
  const classements = suivreClassements();
  assert.deepEqual(lireTitres(classements.completer(composer(CHARTE))), ["Charte"]);
  classements.noter(CHARTE, "ressource");
  assert.deepEqual(lireTitres(classements.completer(composer(CHARTE))), []);
  classements.noter(CHARTE, "");
  assert.deepEqual(lireTitres(classements.completer(composer(CHARTE))), ["Charte"]);
});

test("le type que donne le serveur l'emporte dès qu'il a enregistré la note", () => {
  const classements = suivreClassements();
  classements.noter(CHARTE, "ressource");
  const recue = { ...CHARTE, type: "rencontre", enregistrement: 11 };
  assert.deepEqual(classements.completer(composer(recue)), composer(recue));
  assert.deepEqual(lireTitres(classements.completer(composer(CHARTE))), ["Charte"], "l'ancien classement est oublié");
});

test("une liste sans espace de groupe ne change pas", () => {
  assert.deepEqual(suivreClassements().completer({ projets: [] }), { projets: [] });
});
