// Vérifie l'accès nommé à côté du titre d'une note : il suit ses participants et la politique de partage de l'équipe.
import { test } from "node:test";
import assert from "node:assert/strict";
import { employerEquipe, nommerAcces } from "../src/renderer/acces-note.js";
import { decrireEspace } from "../src/shared/espace.js";

const membres = (...noms) => noms.map((nom) => ({ nom, droit: "modification" }));
const EQUIPE = { membres: membres("Alice Martin", "Benoît Roy"), visibilite: { journal: "invisible", projets: "titre", mandats: "titre", contacts: "titre", idees: "note", ressources: "note" } };
const espace = decrireEspace("Alice Martin", [
  { id: "lue", nom: "Idées/Balade", visibilite: "Lecture" }, { id: "attente", nom: "Idées/Lexique" }, { id: "titre", nom: "Idées/Carte", visibilite: "Métadonnées seulement" },
  { id: "contact", nom: "Contacts/Jeanne Côté", visibilite: "Métadonnées seulement" }, { id: "journal", nom: "Journal/2026-12-25", visibilite: "Lecture" }, { id: "mandat", nom: "Mandats/Archives" },
]);

test("une note personnelle est partagée selon l'accès que le groupe donne et que son auteur a accepté", () => {
  employerEquipe(EQUIPE);
  assert.deepEqual(espace.notes.map(({ id }) => nommerAcces(espace, id)), ["Partagé", "", "Partagé, métadonnées seulement", "Partagé, métadonnées seulement", "", ""]);
  employerEquipe({ ...EQUIPE, membres: membres("Alice Martin") });
  assert.equal(nommerAcces(espace, "lue"), "", "seule dans le groupe");
  employerEquipe(undefined);
  assert.equal(nommerAcces(espace, "lue"), "", "sans groupe");
});

test("un projet est partagé par ses participants, puis par le groupe, et ses autres notes par ses participants seulement", () => {
  employerEquipe(EQUIPE);
  const projet = { id: "guide", nom: "Guide", visibilite: "titre", membres: membres("Alice Martin"), notes: [{ id: "a", nom: "Guide" }, { id: "b", nom: "Plan" }] };
  const nommer = (change) => [undefined, "a", "b"].map((id) => nommerAcces({ ...projet, ...change }, id));
  assert.deepEqual(nommer({}), ["Partagé, métadonnées seulement", "Partagé, métadonnées seulement", ""]);
  assert.deepEqual(nommer({ visibilite: "note" }), ["Partagé", "Partagé", ""]);
  assert.deepEqual(nommer({ visibilite: "invisible" }), ["", "", ""]);
  assert.deepEqual(nommer({ visibilite: "invisible", membres: membres("Alice Martin", "Benoît Roy") }), ["Partagé", "Partagé", "Partagé"]);
  assert.deepEqual([nommerAcces({ ...projet, visibilite: undefined }), nommerAcces(undefined)], ["", ""], "un serveur plus ancien, ou une adresse URL");
});

test("la note d'un autre membre dit ce que le groupe en voit", () => {
  const visibles = { id: "v", sorte: "visibles", membres: membres("Benoît Roy"), notes: [{ id: "a", nom: "Idées/Son", niveau: "note" }, { id: "b", nom: "Contacts/Marc", niveau: "titre" }] };
  assert.deepEqual(["a", "b"].map((id) => nommerAcces(visibles, id)), ["Partagé", "Partagé, métadonnées seulement"]);
});
