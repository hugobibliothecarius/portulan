// Vérifie les propriétés reprises de Portulan : catégorie et formateur d'un évènement, origine d'une ressource, personnes d'une organisation.
import { test } from "node:test";
import assert from "node:assert/strict";
import { estPresent, separerNom, separerNoms } from "../src/shared/contacts-liste.js";
import { employerListes, listerChampsCreation } from "../src/shared/listes-equipe.js";
import { composerNote, composerRessource } from "../src/shared/modification.js";
import { estTypeRessource, lireOrigine, nommerEvaluation } from "../src/renderer/origine-ressource.js";
import { listerProprietes } from "../src/renderer/proprietes-exportees.js";
import { JOURNAL, RESSOURCES } from "../src/shared/espace.js";
import { lireSuivi, lireTextesProprietes } from "../src/shared/suivi.js";

const EVENEMENT = "---\ntype: évènement\ncategorie: Atelier\nformateur:\n  - \"[[Jeanne Côté]]\"\norganisateur: Centre des mémoires\n---\n";

test("un évènement a une catégorie et des formateurs", () => {
  const suivi = lireSuivi(EVENEMENT);
  assert.deepEqual([suivi.categorie, suivi.formateurs, suivi.organisateurs], ["Atelier", ["Jeanne Côté"], ["Centre des mémoires"]]);
  assert.ok(estPresent(suivi, "jeanne côté"));
  assert.deepEqual(lireTextesProprietes(suivi).map(({ libelle }) => libelle), ["Formateur", "Organisateur"]);
  assert.deepEqual(listerProprietes({ titre: "Atelier", suivi, sorte: JOURNAL }).map(({ libelle, texte }) => `${libelle} : ${texte}`),
    ["Type : Évènement", "Catégorie : Atelier", "Formateur : Jeanne Côté", "Organisateur : Centre des mémoires"]);
});

test("les propriétés du formulaire suivent celles de la nouvelle note", () => {
  assert.equal(composerNote({ type: "rencontre", date: "2026-12-27", entete: "---\nprojet:\n  - \"[[Guide]]\"\n---\n" }), "---\ntype: rencontre\ndate: 2026-12-27\nprojet:\n  - \"[[Guide]]\"\n---\n");
  assert.equal(composerNote({ type: null, date: "2026-12-27", entete: "" }), "---\ndate: 2026-12-27\n---\n");
  assert.equal(composerRessource("2026-12-27", "Alice Martin", "---\norigine: Autre source\n---\n"), "---\ntype: ressource\ncreation: 2026-12-27\nresponsable: Alice Martin\norigine: Autre source\n---\n");
});

test("l'origine d'une ressource de Portulan vient de son type", () => {
  assert.deepEqual(["référence", "ressource de travail", "ressource", "rencontre", undefined].map(estTypeRessource), [true, true, true, false, false]);
  assert.deepEqual([{ type: "référence" }, { type: "ressource de travail" }, { type: "ressource" }, { description: { provenance: ["Musée"] } }, { type: "référence", description: { origine: ["Autre source"] } }].map(lireOrigine),
    ["Production personnelle", "Autre source", undefined, "Autre source", "Autre source"]);
  assert.deepEqual([nommerEvaluation("Écarté"), nommerEvaluation("Vérifié"), nommerEvaluation(undefined)], ["Non retenu", "Vérifié", undefined]);
  const suivi = lireSuivi("---\ntype: ressource de travail\nprovenance: \"[[Musée]]\"\nevaluation: Écarté\n---\n");
  assert.deepEqual(listerProprietes({ titre: "Guide", suivi, sorte: RESSOURCES }).map(({ libelle, texte }) => `${libelle} : ${texte}`), ["Origine : Autre source", "Provenance : Musée", "Évaluation : Non retenu"]);
});

test("un nouveau projet demande les champs de Portulan et ceux que l'équipe a créés", () => {
  employerListes();
  assert.deepEqual(listerChampsCreation().map(({ nom }) => nom), ["Demandeur", "Secteur", "Statistiques"]);
  employerListes({ projets: { champs: [{ cle: "demandeur", nom: "Demandeur", type: "Personne" }, { cle: "client", nom: "Client", type: "Personne" }, { cle: "fonds", nom: "Fonds", type: "Texte" }] } });
  assert.deepEqual(listerChampsCreation().map(({ nom }) => nom), ["Demandeur", "Fonds"]);
  employerListes();
});

test("un nom d'un seul mot est un nom de famille", () => {
  assert.deepEqual([separerNom("Jeanne Côté"), separerNom("Côté")], [{ prenom: "Jeanne", nom: "Côté" }, { prenom: "", nom: "Côté" }]);
  assert.deepEqual([separerNoms("Jeanne Côté, Louis Roy"), separerNoms(undefined)], [["Jeanne Côté", "Louis Roy"], []]);
});
