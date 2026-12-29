// Vérifie la liste des contacts : nom affiché, projets qui les nomment, filtres et tri.
import { test } from "node:test";
import assert from "node:assert/strict";
import { adresserTeams, decrireContact, estTeams, listerJournal, listerPersonnes, nomme, proposerContact, retenirContacts, trierContacts, trouverProjets, verifierContact } from "../src/shared/contacts-liste.js";

const creerProjet = (nom, suivi, membres = []) => ({ id: nom, nom, suivi, membres: membres.map((membre) => ({ nom: membre })) });
const PROJETS = [
  creerProjet("Guide", { etat: "En cours", demandeurs: ["Jeanne Côté"], description: { client: ["Université du Fleuve"] } }),
  creerProjet("Balado", { participants: ["jeanne côté"] }, ["Louis Tremblay"]),
  creerProjet("Affiches", { etat: "Terminé", responsables: ["Jeanne Côté"] }),
  creerProjet("Cartes", { demandeurs: ["Jeanne Côté-Roy"] }),
];
const creer = (id, titre, contact, type = "contact") => decrireContact({ id, nom: `Contacts/${titre}`, type, motsCles: [], contact }, PROJETS);
const CONTACTS = [
  creer("1", "Jeanne Côté", { prenom: "Jeanne", nom: "Côté", poste: "Chercheuse", unite: "Mémoires orales", organisation: "Université du Fleuve" }),
  creer("2", "Sophie Bélanger", { prenom: "Sophie", nom: "Bélanger", organisation: "Musée des Rives" }),
  creer("3", "Université du Fleuve", {}, "organisation"),
  creer("4", "Louis Tremblay", { prenom: "Louis", nom: "Tremblay", organisation: "université du fleuve" }),
];
const lister = (filtre, passages) => retenirContacts(CONTACTS, { filtre, passages }).map(({ id }) => id);

test("un contact est nommé par le demandeur, le client, le responsable, un participant ou un membre, avec son nom entier", () => {
  const { actifs, termines } = trouverProjets("Jeanne Côté", PROJETS);
  assert.deepEqual([actifs, termines].map((projets) => projets.map(({ nom }) => nom)), [["Balado", "Guide"], ["Affiches"]]);
  assert.deepEqual(CONTACTS.map(({ actifs: nombre }) => nombre), [2, 0, 1, 1]);
  assert.ok(!nomme(PROJETS[3], "Jeanne Côté"));
});

test("une personne est affichée par son nom de famille, sauf si son titre n'est plus celui de ses propriétés", () => {
  assert.deepEqual(CONTACTS.map(({ affichage }) => affichage), ["Côté, Jeanne", "Bélanger, Sophie", "Université du Fleuve", "Tremblay, Louis"]);
  assert.equal(creer("5", "J. Côté", { prenom: "Jeanne", nom: "Côté" }).affichage, "J. Côté");
  assert.equal(creer("6", "Marc Nguyen", undefined).affichage, "Marc Nguyen");
});

test("les contacts se filtrent selon leur type, leur unité, leur organisation, leurs projets et leur texte", () => {
  assert.deepEqual(lister("type:Organisation"), ["3"]);
  assert.deepEqual(lister('organisation:"Université du Fleuve"'), ["1", "4"]);
  assert.deepEqual(lister("unité:orales"), ["1"]);
  assert.deepEqual(lister("projet:Guide"), ["1", "3"]);
  assert.deepEqual(lister("cote"), ["1"]);
  assert.deepEqual(lister("catalogue", { 2: "le catalogue" }), ["2"]);
});

test("une valeur absente est toujours à la fin du tri", () => {
  const trier = (colonne, croissant) => trierContacts(CONTACTS, { colonne, croissant }).map(({ id }) => id);
  assert.deepEqual(trier("nom", true), ["2", "1", "4", "3"]);
  assert.deepEqual(trier("organisation", true), ["2", "4", "1", "3"], "une minuscule précède la majuscule");
  assert.deepEqual(trier("organisation", false), ["1", "4", "2", "3"]);
  assert.deepEqual(trier("projets", false), ["1", "4", "3", "2"]);
});

test("les personnes d'une organisation sont trouvées sans égard aux majuscules", () => {
  assert.deepEqual(listerPersonnes(CONTACTS, "Université du Fleuve").map(({ id }) => id), ["1", "4"]);
});

test("un courriel donne l'adresse d'une discussion Teams", () => {
  assert.equal(verifierContact({ courriel: "jeanne.cote@exemple.org" }), undefined);
  assert.equal(verifierContact({ courriel: "" }), undefined);
  assert.match(verifierContact({ courriel: "jeanne" }), /nom@exemple.org/);
  const adresse = adresserTeams("jeanne.cote+a@exemple.org");
  assert.equal(adresse, "https://teams.microsoft.com/l/chat/0/0?users=jeanne.cote%2Ba@exemple.org");
  assert.ok(estTeams(adresse) && !estTeams("https://teams.microsoft.com/l/team/1"));
});

test("les rencontres et les évènements d'un contact sont du plus récent au plus ancien", () => {
  const notes = [
    { id: "a", nom: "Journal/Comité", type: "rencontre", date: "2026-11-06", participants: ["Louis Tremblay", "jeanne côté"] },
    { id: "b", nom: "Journal/Journée des archives", type: "évènement", date: "2026-12-04", organisateurs: ["Jeanne Côté"] },
    { id: "c", nom: "Journal/Appel", type: "rencontre", date: "2026-12-18", participants: ["Louis Tremblay"] },
    { id: "d", nom: "Journal/2026-12-20", type: "", date: "2026-12-20" },
  ];
  assert.deepEqual(listerJournal("Jeanne Côté", notes), [
    { id: "b", titre: "Journée des archives", precision: "Évènement, 2026-12-04" },
    { id: "a", titre: "Comité", precision: "Rencontre, 2026-11-06" },
  ]);
});

test("un nom sélectionné est partagé entre le prénom et le nom, et une organisation le conserve entier", () => {
  assert.deepEqual(proposerContact("Louis  Tremblay,", "Personne"), { prenom: "Louis", nom: "Tremblay" });
  assert.deepEqual(proposerContact("Marie de la Tour", "Personne"), { prenom: "Marie", nom: "de la Tour" });
  assert.deepEqual(proposerContact("Tremblay", "Personne"), { prenom: "Tremblay", nom: "" });
  assert.deepEqual(proposerContact("Musée des Rives", "Organisation"), { nom: "Musée des Rives" });
});

test("un contact archivé est seulement dans « Archivés »", () => {
  const contacts = [CONTACTS[0], { ...CONTACTS[1], archive: true }, { ...CONTACTS[3], niveau: "note" }];
  const retenir = (portee) => retenirContacts(contacts, { portee, filtre: "" }).map(({ id }) => id);
  assert.deepEqual([retenir("miens"), retenir("tous"), retenir("archives")], [["1"], ["1", "4"], ["2"]]);
});
