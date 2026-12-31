// Vérifie la lecture du suivi dans l'entête YAML d'une note.
import { test } from "node:test";
import assert from "node:assert/strict";
import { modifierListe, modifierPropriete } from "../src/shared/modification.js";
import { lireSuivi } from "../src/shared/suivi.js";

const complet = { etat: "En cours", echeance: "2027-01-29", priorite: 1, responsables: ["Alice Martin"] };
const entete = (...lignes) => ["---", ...lignes, "---", "# Titre", "Texte"].join("\n");

const cas = [
  ["entête complète", entete("etat: En cours", "echeance: 2027-01-29", "priorite: 1", "responsable: Alice Martin"), complet],
  ["fins de ligne de Windows", entete("etat: En cours", "priorite: 1").replaceAll("\n", "\r\n"), { etat: "En cours", priorite: 1 }],
  ["propriété inconnue ignorée", entete("maj: 2026-01-01", "etat: En cours # rappel"), { etat: "En cours" }],
  ["description d'un projet", entete("role: Conseil", "client:", '  - "[[Équipe A]]"', "volet: Recherche", "stats_rcs: true", "maj: hier"),
    { description: { role: ["Conseil"], client: ["Équipe A"], volet: ["Recherche"] }, statistiques: true }],
  ["mots-clés, sans ceux de Portulan ni les doublons", entete("tags:", "  - projet-suivi", '  - "#Entrevues"', "  - entrevues", "  - 2027"), { motsCles: ["Entrevues", "2027"] }],
  ["un seul mot-clé, en texte", entete("tags: reprise"), { motsCles: ["reprise"] }],
  ["rencontre et ses participants", entete("type: rencontre", "date: 2027-01-08", "participants: Alice"), { type: "rencontre", date: "2027-01-08", participants: ["Alice"] }],
  ["valeurs d'une autre forme ignorées, sans erreur", entete("volet:", "  a: 1", "tags:", "  a: 1", "date: demain", "stats_rcs: peut-être"), {}],
  ["propriétés vides", entete("etat:", "echeance:"), {}],
  ["entête vide", entete(), {}],
  ["note sans entête", "# Titre\n---\netat: En cours\n---", {}],
  ["note vide", "", {}],
  ["responsable relié à une fiche", entete('responsable: "[[Alice Martin]]"'), { responsables: ["Alice Martin"] }],
  ["deux-points oublié", entete("etat: En cours", "echeance 2027-01-29", "priorite: 1"), { erreur: "Métadonnées illisibles, ligne 3" }],
  ["fin de l'entête oubliée", "---\netat: En cours\n# Titre", { erreur: "Métadonnées illisibles, ligne 1" }],
  ["date impossible, telle quelle", entete("etat: En cours", "echeance: 2027-02-30"), { etat: "En cours", echeance: "2027-02-30" }],
  ["échéance qui n'est pas une date, telle quelle", entete("echeance: 15 février"), { echeance: "15 février" }],
  ["priorité inconnue, telle quelle, sans perdre le reste", entete("priorite: 7", "etat: En cours", "responsable: Alice"), { etat: "En cours", priorite: "7", responsables: ["Alice"] }],
  ["priorité en texte", entete("priorite: Haute"), { priorite: "Haute" }],
  ["priorité écrite entre guillemets", entete('priorite: "2"'), { priorite: 2 }],
  ["priorité zéro", entete("priorite: 0"), { priorite: "0" }],
  ["état écrit comme un nombre, tel quel", entete("etat: 012"), { etat: "012" }],
  ["des participants", entete("participants:", '  - "[[Chloé Gagnon]]"', "  - Louis Tremblay", "  - Louis Tremblay"), { participants: ["Chloé Gagnon", "Louis Tremblay"] }],
  ["un demandeur", entete("demandeur: Chloé Gagnon"), { demandeurs: ["Chloé Gagnon"], description: { demandeur: ["Chloé Gagnon"] } }],
  ["deux demandeurs", entete("demandeur:", "  - Chloé Gagnon", '  - "[[Fiche|Louis Tremblay]]"'), { demandeurs: ["Chloé Gagnon", "Louis Tremblay"], description: { demandeur: ["Chloé Gagnon", "Louis Tremblay"] } }],
  ["une attente", entete("attentes: Réponse du service", "attentes_recues: Budget"), { attentes: ["Réponse du service"] }],
  ["attentes avec un lien", entete("attentes:", '  - "Avis de [[Fiche|Louis]]"', '  - "[Plan](https://exemple.org) de la salle"'), { attentes: ["Avis de [[Fiche|Louis]]", "[Plan](https://exemple.org) de la salle"] }],
  ["demandeur qui n'est pas un nom, tel quel", entete("demandeur:", "  - Chloé Gagnon", "  - 12"), { demandeurs: ["Chloé Gagnon", "12"], description: { demandeur: ["Chloé Gagnon", "12"] } }],
  ["adresses en texte ou en liste", entete("taches: things:///show?id=1", "dossiers_en_ligne:", "  - https://exemple.org/a", "  - https://exemple.org/b"),
    { liens: [{ titre: "Infonuagique", adresses: ["https://exemple.org/a", "https://exemple.org/b"] }, { titre: "Things", adresses: ["things:///show?id=1"] }] }],
  ["adresse qui n'est pas un texte", entete("code:", "  adresse: https://exemple.org"), { erreur: "Métadonnées illisibles, ligne 3" }],
  ["valeurs vides de Portulan", entete('priorite: ""', 'echeance: ""', "demandeur: []", 'dossiers_en_ligne: [""]'), {}],
  ["texte sans propriété", entete("etat En cours"), { erreur: "Métadonnées illisibles, ligne 2" }],
  ["deux responsables", entete("responsable:", "  - Alice", '  - "[[Louis Tremblay]]"'), { responsables: ["Alice", "Louis Tremblay"] }],
  ["liste au lieu d'un état", entete("etat:", "  - En cours"), { erreur: "Métadonnées illisibles, ligne 3" }],
];
for (const [nom, texte, attendu] of cas) test(nom, () => assert.deepEqual(lireSuivi(texte), attendu));

test("un contact a ses renseignements, et une autre note n'en a pas", () => {
  assert.deepEqual(lireSuivi('---\ntype: contact\nprenom: Jeanne\nnom: Côté\norganisation: "[[Université du Fleuve]]"\ntelephone: 5145550142\ncourriel:\n---\n').contact,
    { prenom: "Jeanne", nom: "Côté", organisation: "Université du Fleuve" }); // un numéro de téléphone reste dans le fichier, sans être affiché
  assert.deepEqual(lireSuivi("---\ntype: organisation\n---\n").contact, {});
  assert.equal(lireSuivi("---\ntype: projet\nnom: Côté\n---\n").contact, undefined);
});

test("une valeur inconnue du suivi reste dans la note quand une autre propriété change", () => {
  const note = "---\netat: Suspendu\npriorite: Haute # à revoir\necheance: 15 février\ndemandeur:\n  - 012\n---\n";
  const suite = modifierListe(modifierPropriete(note, "etat", "En cours"), "demandeur", ["012", "Jeanne Côté"]);
  assert.equal(suite, note.replace("Suspendu", "En cours").replace("  - 012\n", '  - "012"\n  - Jeanne Côté\n'));
  assert.equal(modifierPropriete(note, "priorite", 2), note.replace("Haute", "2"), "la personne choisit une priorité");
});

test("la propriété « archive » compte seulement si elle est vraie ou fausse", () => {
  for (const valeur of [true, false]) assert.equal(lireSuivi(`---\narchive: ${valeur}\n---\n`).archive, valeur);
  for (const valeur of ["", "oui"]) assert.equal(lireSuivi(`---\narchive: ${valeur}\n---\n`).archive, undefined);
});
