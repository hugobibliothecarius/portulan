// Vérifie l'avis de partage : les domaines qu'il nomme, les notes à confirmer, et ce que la personne a fermé.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decrirePartages, listerPartages, LOCALE, MANDAT_LOCAL, retenirOuverts, SUR_SERVEUR } from "../src/shared/partages.js";

const FERME = { journal: "invisible", projets: "titre", mandats: "titre", contacts: "invisible", idees: "invisible", ressources: "invisible" };
const creerListe = (visibilite, reste = {}) => ({ equipe: { visibilite: { ...FERME, ...visibilite } }, projets: [], mandats: [], notesPartagees: [], ...reste });
const LOCALES = [
  { id: "i1", nom: "Idées/Carte sonore" }, { id: "i2", nom: "Idées/Balade", visibilite: "Lecture" }, { id: "i3", nom: "Idées/Atelier" },
  { id: "c1", nom: "Contacts/Jeanne Côté" }, { id: "m1", nom: "Mandats/Archives" },
];
const resumer = (partages) => partages.map(({ type, notes }) => [type, ...notes.map(({ id }) => id)]);

test("chaque domaine activé donne les notes que leur auteur n'a pas confirmées", () => {
  assert.deepEqual(resumer(listerPartages(creerListe({ idees: "note" }), LOCALES)), [["mandats", "m1"], ["idees", "i3", "i1"]]);
  assert.deepEqual(listerPartages(creerListe({ idees: "note", mandats: "invisible" }), LOCALES)[0].notes[0], { id: "i3", titre: "Atelier", source: LOCALE });
});

test("projets, mandats et notes partagées viennent du serveur, qui dit lesquels confirmer", () => {
  const liste = creerListe({ projets: "note", idees: "note" }, {
    projets: [{ id: "guide", nom: "Guide", aConfirmer: "note" }, { id: "autre", nom: "Autre" }],
    mandats: [{ id: "veille", nom: "Veille", aConfirmer: "titre" }],
    notesPartagees: [{ id: "p1", nom: "p1", type: "idees", aConfirmer: "note", notes: [{ id: "n1", nom: "Idées/Musée" }] }, { id: "p2", nom: "p2", type: "idees", aConfirmer: "note", notes: [] }],
  });
  assert.deepEqual(listerPartages(liste, []).map(({ type, notes }) => [type, notes]), [
    ["projets", [{ id: "guide", titre: "Guide", source: SUR_SERVEUR }]],
    ["mandats", [{ id: "veille", titre: "Veille", source: SUR_SERVEUR }]],
    ["idees", [{ id: "p1", titre: "Musée", source: SUR_SERVEUR }]],
  ]);
});

test("un mandat de l'ordinateur est à partager seulement si le serveur conserve les mandats et si leur partage est activé", () => {
  assert.equal(listerPartages(creerListe({}), LOCALES)[0].notes[0].source, MANDAT_LOCAL);
  assert.deepEqual(listerPartages(creerListe({ mandats: "invisible" }), LOCALES), []);
  assert.deepEqual(listerPartages(creerListe({}, { mandats: undefined }), LOCALES), []);
});

test("sans groupe, ou avec un serveur plus ancien, il n'y a rien à confirmer", () => {
  assert.deepEqual(listerPartages({}, LOCALES), []);
  assert.deepEqual(listerPartages({ equipe: {} }, LOCALES), []);
});

test("un seul avis nomme tous les domaines", () => {
  const nommer = (...types) => decrirePartages(types.map((type) => ({ type }))).replaceAll("\u00a0", " ");
  assert.equal(nommer(), "");
  assert.equal(nommer("mandats"), "Le propriétaire du groupe a activé le partage des notes « Mandats ». Confirmer le partage de vos notes.");
  assert.equal(decrirePartages([{ type: "mandats" }], true).replaceAll("\u00a0", " "), "Vous avez activé le partage des notes « Mandats ». Confirmer le partage de vos notes.", "le propriétaire du groupe");
  assert.match(nommer("mandats", "contacts", "idees"), /des notes « Mandats », « Contacts » et « Idées »\./);
});

test("un domaine fermé revient seulement si le propriétaire change de nouveau son accès", () => {
  const partages = [{ type: "idees", niveau: "titre" }, { type: "mandats", niveau: "titre" }];
  assert.deepEqual(retenirOuverts(partages, { idees: "titre" }), [partages[1]]);
  assert.deepEqual(retenirOuverts(partages, { idees: "note" }), partages);
});
