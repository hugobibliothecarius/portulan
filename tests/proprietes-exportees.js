// Vérifie les propriétés d'une note écrites dans son PDF : celles de sa sorte, dans l'ordre de sa page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CONTACTS, IDEES, JOURNAL, MANDATS } from "../src/shared/espace.js";
import { employerListes, listerCles } from "../src/shared/listes-equipe.js";
import { listerProprietes } from "../src/renderer/proprietes-exportees.js";
import { PROJET } from "../src/shared/sections.js";
import { lireSuivi } from "../src/shared/suivi.js";

const lister = (entete, options) => listerProprietes({ titre: "Note", suivi: lireSuivi(`---\n${entete}\n---\n`, listerCles()), aujourdhui: "2026-12-27", ...options }).map(({ libelle, texte }) => `${libelle} : ${texte}`);

test("un projet a son état, ses champs et les participants du serveur", () => {
  assert.deepEqual(lister("etat: En cours\necheance: 2027-01-15\npriorite: 2\ndemandeur: \"[[Jeanne Côté]]\"\ntags: [entrevues]\nobjectif: Publier\nparticipants: [Ancien nom]", { sorte: PROJET, responsable: "Alice Martin", participants: ["Alice Martin", "Benoît Roy"] }),
    ["État : En cours", "Échéance : 15 janv. 2027", "Priorité : 2 Interne", "Demandeur : Jeanne Côté", "Mots-clés : #entrevues", "Responsable : Alice Martin", "Participants : Alice Martin, Benoît Roy"]);
});

test("une échéance passée donne l'état affiché dans la page", () => assert.deepEqual(lister("etat: En cours\necheance: 2026-12-01", { sorte: PROJET })[0], "État : En retard"));

test("une rencontre a son projet et les participants que la note nomme", () => {
  assert.deepEqual(lister("type: rencontre\ndate: 2026-12-15\nprojet: [\"[[Guide]]\", \"[[Balado]]\"]\nparticipants: [Jeanne Côté]", { sorte: JOURNAL }),
    ["Date : 15 déc. 2026", "Type : Rencontre", "Projets : Guide, Balado", "Participants : Jeanne Côté"]);
});

test("un mandat, une idée et un contact ont leurs propres propriétés", () => {
  assert.deepEqual(lister("projet: [\"[[Guide]]\"]", { sorte: MANDATS }), ["État : Actif", "Projet : Guide"]);
  assert.deepEqual(lister("categorie: Exposition\nmandat: [\"[[Formation]]\"]", { sorte: IDEES }), ["État : À explorer", "Type : Exposition", "Mandat : Formation"]);
  assert.deepEqual(lister("type: contact\nprenom: Jeanne\nnom: Côté\nposte: Archiviste\ncourriel: jeanne@exemple.org", { sorte: CONTACTS }), ["Fonction : Archiviste", "Courriel : jeanne@exemple.org"]);
});

test("une note sans propriété n'en a aucune", () => assert.deepEqual(listerProprietes({ titre: "Note", suivi: {} }), []));

test("un champ de type Date et une consultation sont écrits comme les autres dates", (t) => {
  t.after(() => employerListes());
  employerListes({ projets: { champs: [{ cle: "date_de_revision", nom: "Date de révision", type: "Date" }] } });
  assert.deepEqual(lister("etat: En cours\ndate_de_revision: 2026-12-31", { sorte: PROJET }), ["État : En cours", "Date de révision : 31 déc. 2026"]);
  assert.deepEqual(lister("type: rencontre\nconsulte: 2026-12-30", { sorte: JOURNAL }), ["Type : Rencontre", "Consultation : 30 déc. 2026"]);
});
