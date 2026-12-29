// Vérifie la liste des mandats : projets actifs, portée, filtres et tri.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decrireEspace, reunirAccessibles } from "../src/shared/espace.js";
import { decrireMandat, decrireMandatEquipe, estMandatLocal, lireEtat, partagerProjets, PORTEES_MANDATS, retenirMandats, reunirMandats, trierMandats, trouverMandat } from "../src/shared/mandats-liste.js";
import { choisirPortee } from "../src/shared/tableau.js";

const PROJETS = [
  { id: "guide", nom: "Guide", suivi: { etat: "En cours" } },
  { id: "balado", nom: "Balado", suivi: {} },
  { id: "cartes", nom: "Cartes", suivi: { etat: "Terminé" } },
  { id: "affiches", nom: "Affiches", suivi: { etat: "Annulé" } },
];
const creer = (id, titre, proprietes = {}) => decrireMandat({ id, nom: `Mandats/${titre}`, etat: "", motsCles: [], projets: [], modification: { date: "2026-12-01" }, ...proprietes }, PROJETS, decrireEspace("Alice Martin", []));
const MANDATS = [
  creer("1", "Histoire orale", { projets: ["guide", "Balado", "Cartes"], motsCles: ["entrevues"], modification: { date: "2026-12-15" } }),
  creer("2", "Formation", { etat: "En attente", projets: ["Guide"] }),
  creer("3", "Expositions", { etat: "Inactif", motsCles: ["entrevues"] }),
];
const lister = (choix) => retenirMandats(MANDATS, { portee: "miens", filtre: "", ...choix }).map(({ id }) => id);

test("les projets d'un mandat sont partagés selon leur état, et un projet sans accès reste nommé", () => {
  const { actifs, termines, inconnus } = partagerProjets(["guide", "Cartes", "Affiches", "Retiré", "Balado"], PROJETS);
  assert.deepEqual([actifs, termines].map((projets) => projets.map(({ nom }) => nom)), [["Balado", "Guide"], ["Affiches", "Cartes"]]);
  assert.deepEqual(inconnus, ["Retiré"]);
  assert.deepEqual(MANDATS.map(({ titre, actifs: nombre }) => [titre, nombre]), [["Histoire orale", 2], ["Formation", 1], ["Expositions", 0]]);
});

test("un mandat en attente reste avec les mandats actifs, et seul un mandat inactif est archivé", () => {
  assert.deepEqual(lister(), ["1", "2"]);
  assert.deepEqual(lister({ portee: "archives" }), ["3"]);
  assert.deepEqual(["", "En attente", "Inactif", "Autre"].map((etat) => lireEtat({ etat })), ["Actif", "En attente", "Inactif", "Actif"]);
});

test("les anciens états « En cours » et « Terminé » sont lus comme « Actif » et « Inactif »", () => {
  assert.deepEqual(["En cours", "Terminé"].map((etat) => lireEtat({ etat })), ["Actif", "Inactif"]);
  const ancien = creer("4", "Réserve", { etat: "Terminé" });
  assert.deepEqual(["miens", "archives"].map((portee) => retenirMandats([ancien], { portee, filtre: "état:Inactif" }).length), [0, 1]);
});

test("les filtres portent sur le nom, les mots-clés, les projets et le texte", () => {
  assert.deepEqual(lister({ filtre: "#entrevues" }), ["1"]);
  assert.deepEqual(lister({ filtre: "formation" }), ["2"]);
  assert.deepEqual(lister({ filtre: 'état:"En attente"' }), ["2"]);
  assert.deepEqual(lister({ filtre: 'état:Actif,"En attente"' }), ["1", "2"]);
  assert.deepEqual(lister({ portee: "archives", filtre: "état:actif" }), [], "« Actif » ne trouve pas « Inactif »");
  assert.deepEqual(lister({ filtre: "projet:guide" }), ["1", "2"]);
  assert.deepEqual(lister({ filtre: "minutage", passages: { 2: null } }), ["2"]);
  assert.deepEqual(lister({ filtre: "type:rencontre" }), []);
});

test("le tri suit la colonne, puis le nom", () => {
  const trier = (colonne, croissant) => trierMandats(MANDATS, { colonne, croissant }).map(({ id }) => id);
  assert.deepEqual(trier("nom", true), ["3", "2", "1"]);
  assert.deepEqual(trier("etat", true), ["1", "2", "3"]);
  assert.deepEqual(trier("projets", false), ["1", "2", "3"]);
  assert.deepEqual(trier("modification", false), ["1", "3", "2"]);
});

// Mandats de l'équipe, comme le serveur les envoie. « Formation » est à Benoît, et Alice n'y a pas accès.
const ALICE = { id: "p1", nom: "Alice Martin", droit: "modification" };
const BENOIT = { id: "p2", nom: "Benoît Roy", droit: "modification" };
const EQUIPE = {
  nom: ALICE.nom,
  projets: PROJETS.map((projet) => ({ ...projet, droit: "modification", notes: [], membres: [ALICE] })), autres: [],
  mandats: [{ id: "histoire", nom: "Histoire orale", sorte: "mandat", droit: "modification", responsable: ALICE.nom, membres: [ALICE], suivi: { projets: ["Guide", "Cartes"] }, notes: [{ id: "n1", nom: "Histoire orale", modification: { date: "2026-12-15" } }] },
    { id: "accueil", nom: "Accueil", sorte: "mandat", droit: "lecture", responsable: BENOIT.nom, membres: [BENOIT, { ...ALICE, droit: "lecture" }], suivi: { etat: "Inactif" }, notes: [{ id: "n2", nom: "Accueil" }] }],
  autresMandats: [{ id: "formation", nom: "Formation", sorte: "mandat", droit: null, responsable: BENOIT.nom, membres: [BENOIT], suivi: { projets: ["Guide"] }, modification: { date: "2026-12-10" } }],
};

test("la liste réunit les mandats du groupe et ceux de l'ordinateur, et un mandat sans accès n'a pas d'adresse", () => {
  const espace = decrireEspace("alice", [{ id: "n9", nom: "Mandats/Réserve", etat: "", motsCles: [], projets: [], modification: { date: "2026-12-01" } }]);
  const reunis = reunirMandats(EQUIPE, espace);
  assert.deepEqual(reunis.map(({ titre, actifs, adresse }) => [titre, actifs, adresse]), [
    ["Histoire orale", 1, "projet.html?id=histoire"], ["Accueil", 0, "projet.html?id=accueil"], ["Formation", 1, undefined], ["Réserve", 0, "projet.html?id=Hors%20projets&note=n9"],
  ]);
  assert.deepEqual(reunis.filter(estMandatLocal).map(({ source }) => source.responsable), ["Alice Martin"], "le nom complet vient du serveur");
  const lire = (portee, filtre = "") => retenirMandats(reunis, { portee, nom: ALICE.nom, filtre }).map(({ titre }) => titre);
  assert.deepEqual(lire("miens"), ["Histoire orale", "Réserve"]);
  assert.deepEqual(lire("tous"), ["Histoire orale", "Formation", "Réserve"]);
  assert.deepEqual(lire("archives"), ["Accueil"]);
  assert.deepEqual(lire("tous", 'responsable:"Benoît Roy"'), ["Formation"]);
  assert.deepEqual(reunirMandats(null, espace).map(({ titre }) => titre), ["Réserve"], "sans liste conservée");
});

test("le responsable distingue deux mandats du même titre", () => {
  const equipe = { ...EQUIPE, autresMandats: [...EQUIPE.autresMandats, { ...EQUIPE.autresMandats[0], id: "histoire-2", nom: "histoire orale" }] };
  const reunis = reunirMandats(equipe, decrireEspace("alice", []));
  assert.deepEqual(reunis.map(({ precision }) => precision), ["Alice Martin", undefined, undefined, "Benoît Roy"]);
  assert.deepEqual(reunirAccessibles(equipe).filter(({ precision }) => precision).map(({ id, precision }) => [id, precision]), [["histoire", "Alice Martin"]], "le mandat sans accès n'est pas ajouté");
  const trouver = (personne) => trouverMandat(reunis.map(({ source }) => source), "Histoire orale", personne).id;
  assert.deepEqual([trouver("Alice Martin"), trouver("Benoît Roy"), trouver("Chloé Gagnon")], ["histoire", "histoire-2", "histoire"]);
});

test("la page s'ouvre sur « Tous » pour une personne qui n'a aucun mandat actif à elle", () => {
  const choisir = (nom, ...mandats) => choisirPortee(mandats.map((mandat) => decrireMandatEquipe(mandat, [])), nom, PORTEES_MANDATS);
  const [histoire] = EQUIPE.mandats;
  const [formation] = EQUIPE.autresMandats;
  assert.equal(choisir(ALICE.nom, histoire, formation), "miens");
  assert.equal(choisir("Chloé Gagnon", { ...histoire, droit: "lecture" }, formation), "tous", "mandat en lecture seulement");
  assert.equal(choisir(ALICE.nom, { ...histoire, suivi: { etat: "Inactif" } }, formation), "tous", "son seul mandat est archivé");
  assert.equal(choisir(ALICE.nom), "miens", "aucun mandat");
});

test("le tri accepte un mandat sans date", () => {
  const reunis = [...EQUIPE.mandats, ...EQUIPE.autresMandats].map((mandat) => decrireMandatEquipe(mandat, []));
  assert.deepEqual(trierMandats(reunis, { colonne: "modification", croissant: false }).map(({ titre }) => titre), ["Histoire orale", "Formation", "Accueil"]);
});
