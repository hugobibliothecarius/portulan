// Vérifie les vues, le retard, le filtre et le tri du tableau des projets.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  aAutresParticipants, abregerGroupe, abregerNoms, decrireModification, ecrireDate, estMien, estPartage, evaluer, nommerDateEcrite, nommerMoment, nommerRole, preparerProjets, reglerFormatDate, resumerNotes, choisirPortee, reunirProjets, retenirProjets, reunirParticipants, trierPersonnes, trouverNotes,
} from "../src/shared/tableau.js";

const projets = [
  { nom: "Numérisation", droit: "modification", suivi: { etat: "En attente", echeance: "2027-01-15", priorite: 3, responsables: ["Benoît"] } },
  { nom: "Budget 10", droit: "lecture", suivi: { etat: "En cours", echeance: "2026-12-21", priorite: 1, responsables: ["Benoît", "Alice"] } },
  { nom: "Écriture", droit: "lecture", suivi: {} },
  { nom: "Budget 9", suivi: { etat: "En cours", echeance: "2026-12-22", priorite: 2, responsables: ["Alice"] } },
  { nom: "Site", suivi: { etat: "Terminé", echeance: "2026-11-27", priorite: 2, responsables: ["Alice"] } },
];
const aujourdhui = "2026-12-22";
const noms = (choix) => preparerProjets(projets, {
  portee: "tous", nom: "Alice", filtre: "", colonne: "nom", croissant: true, aujourdhui, ...choix,
}).map((p) => p.nom);

test("les projets sont triés par nom, selon l'ordre alphabétique français", () => {
  assert.deepEqual(noms(), ["Budget 9", "Budget 10", "Écriture", "Numérisation"]);
  assert.deepEqual(noms({ croissant: false }), ["Numérisation", "Écriture", "Budget 10", "Budget 9"]);
});

test("une valeur vide va à la fin, dans les deux ordres", () => {
  assert.deepEqual(noms({ colonne: "echeance" }), ["Budget 10", "Budget 9", "Numérisation", "Écriture"]);
  assert.deepEqual(noms({ colonne: "priorite", croissant: false }), ["Numérisation", "Budget 9", "Budget 10", "Écriture"]);
});

test("les projets terminés ou annulés sont dans « Archivés » seulement", () => {
  assert.deepEqual(noms({ portee: "archives" }), ["Site"]);
});

test("« Mes projets » retient ceux dont la personne est responsable, même en lecture, ou membre", () => {
  assert.deepEqual(noms({ portee: "miens" }), ["Budget 9", "Budget 10", "Numérisation"]);
});

test("un projet en lecture n'est pas dans « Mes projets », sauf pour son responsable", () => {
  const projet = (droit, responsable = "Alice") => ({ droit, responsable, suivi: {} });
  assert.equal(estMien(projet("modification"), "Alice"), true, "responsable");
  assert.equal(estMien(projet("modification"), "Benoît"), true, "écriture");
  assert.equal(estMien(projet("lecture"), "Benoît"), false, "lecture");
  assert.equal(estMien({ droit: "lecture", suivi: { responsables: ["Benoît"] } }, "Benoît"), true, "responsable inscrit en lecture");
  assert.equal(estMien({ droit: "lecture", responsable: "Alice", suivi: { responsables: ["Benoît"] } }, "Benoît"), false, "ancien responsable, encore écrit dans la note");
  assert.equal(estMien({ ...projet("modification"), participe: false }, "Benoît"), false, "propriétaire du groupe, qui n'y participe pas");
  assert.equal(estMien({ droit: null, suivi: { responsables: ["Benoît"] } }, "Benoît"), false, "projet sans accès");
});

test("une note qui correspond au filtre fait apparaître son projet", () => {
  const guide = {
    nom: "Guide", suivi: { motsCles: ["entrevues"], priorite: 2 },
    notes: [{ id: "g", nom: "Guide" }, { id: "p", nom: "Protocole", type: "consigne", motsCles: ["Transcription", "entrevues"] }, { id: "r", nom: "Rappel", motsCles: [] }],
  };
  const chercher = (filtre, options = {}) => preparerProjets([guide], { portee: "tous", nom: "Alice", filtre, colonne: "nom", croissant: true, aujourdhui, ...options })
    .map((projet) => trouverNotes(projet, filtre, options.passages).map(({ nom }) => nom));
  assert.deepEqual(chercher(""), [[]]);
  assert.deepEqual(chercher("#transcription"), [["Protocole"]]);
  assert.deepEqual(chercher("#transcription #ENTREVUES"), [["Protocole"]], "tous les mots-clés, sans égard aux majuscules");
  assert.deepEqual(chercher("#transcription #autre"), []);
  assert.deepEqual(chercher("type:consigne"), [["Protocole"]]);
  assert.deepEqual(chercher('projet:"Guide" rappel'), [["Rappel"]]);
  assert.deepEqual(chercher("projet:autre rappel"), []);
  assert.deepEqual(chercher("silence"), []);
  assert.deepEqual(chercher("silence", { passages: { r: null } }), [["Rappel"]], "trouvée dans le texte");
  assert.deepEqual(chercher("silence", { passages: { g: null } }), [[]], "texte de la note de projet");
  assert.deepEqual(chercher("#transcription silence", { passages: { r: null } }), [], "tous les filtres sont exigés");
  assert.deepEqual(chercher("priorité:1,3"), []);
  assert.deepEqual(chercher("priorité:2"), [[]], "une propriété du projet ne montre aucune note");
  assert.deepEqual(chercher("priorité:2 rappel"), [["Rappel"]]);
});

test("l'état, la priorité et le responsable filtrent les projets", () => {
  assert.deepEqual(noms({ filtre: 'état:"En cours","En attente"' }), ["Budget 9", "Numérisation"], "« Budget 10 » est affiché en retard");
  assert.deepEqual(noms({ filtre: 'état:"En retard" priorité:1' }), ["Budget 10"]);
  assert.deepEqual(noms({ filtre: "responsable:Alice budget" }), ["Budget 9", "Budget 10"]);
});

test("le retard dépend de la date, sauf pour un projet clos", () => {
  const evaluation = (nom) => evaluer(projets.find((p) => p.nom === nom), aujourdhui);
  assert.deepEqual(evaluation("Budget 10"), { etat: "En retard", delai: "retard" });
  assert.deepEqual(evaluation("Budget 9"), { etat: "En cours", delai: "jour" });
  assert.deepEqual(evaluation("Numérisation"), { etat: "En attente", delai: "" });
  const enAttente = { suivi: { etat: "En attente", echeance: "2026-12-21" } };
  assert.deepEqual(evaluer(enAttente, aujourdhui), { etat: "En attente", delai: "retard" });
  assert.deepEqual(evaluation("Site"), { etat: "Terminé", delai: "" });
  assert.deepEqual(evaluation("Écriture"), { etat: "", delai: "" });
});

test("le filtre ignore les accents, les majuscules et les espaces aux extrémités", () => {
  assert.deepEqual(noms({ filtre: "ecri" }), ["Écriture"]);
  assert.deepEqual(noms({ filtre: " NUMÉ " }), ["Numérisation"]);
  assert.deepEqual(noms({ filtre: "absent" }), []);
});

test("les initiales d'un groupe ignorent les mots outils", () => {
  assert.deepEqual(["Recherche et communication savante", "Archives orales", "Bibliothèque de l'Île-aux-Cerfs", "équipe", "À la une"].map(abregerGroupe), ["RCS", "AO", "BÎC", "É", "ÀLU"]);
});

test("les initiales distinguent les personnes", () => {
  const initiales = (...noms) => [...abregerNoms(noms).values()];
  assert.deepEqual(initiales("Hugo Bernier", "Jean Paul Roy", "Alice"), ["HB", "JR", "Al"]);
  assert.deepEqual(initiales("Hugo Bernier", "Hélène Boucher"), ["HBe", "HBo"]);
  assert.deepEqual(initiales("Hugo Bernier", "Hélène Bernier"), ["HuB", "HéB"]);
  assert.deepEqual(initiales("Alice", "Aline"), ["Ali", "Ali"], "mêmes trois lettres : le nom complet les distingue");
});

test("la dernière modification est décrite avec son auteur et son moment", () => {
  const maintenant = new Date(2027, 0, 1, 9, 0); // 1er janvier : hier est dans l'année précédente
  const decrire = (nom, ...date) => decrireModification({ nom, date: new Date(...date).toISOString() }, maintenant);
  assert.equal(decrire("Alice Martin", 2027, 0, 1, 8, 5), "Modifié par Alice Martin, aujourd'hui à 8 h 05");
  assert.equal(decrire("Alice Martin", 2026, 11, 31, 16, 0), "Modifié par Alice Martin, hier à 16 h");
  assert.equal(decrire("Alice Martin", 2026, 11, 30, 16, 0), "Modifié par Alice Martin, le 30 déc. 2026");
  assert.equal(decrire(null, 2026, 11, 30, 16, 0), "Modifié le 30 déc. 2026");
});

test("les responsables précèdent les rôles « Contributeur », puis « Lecteur »", () => {
  const personnes = [["Zoé", "lecture"], ["Élise", "modification"], ["Benoît", "lecture"], ["Alice", "modification"]]
    .map(([nom, droit]) => ({ nom, droit }));
  const roles = (...responsables) => trierPersonnes(personnes, responsables).map((p) => `${p.nom}, ${nommerRole(p, responsables)}`);
  assert.deepEqual(roles("Élise"), ["Élise, Responsable", "Alice, Contributeur", "Benoît, Lecteur", "Zoé, Lecteur"]);
  assert.deepEqual(roles("Zoé"), ["Zoé, Responsable, lecteur", "Alice, Contributeur", "Élise, Contributeur", "Benoît, Lecteur"]);
  assert.deepEqual(roles("Zoé", "Alice"), ["Alice, Responsable", "Zoé, Responsable, lecteur", "Élise, Contributeur", "Benoît, Lecteur"]);
});

test("un nom écrit dans une note suit les personnes qui y ont accès, sans rôle ni répétition", () => {
  const participants = reunirParticipants([{ nom: "Alice Martin", droit: "modification" }], ["Zoé", "alice martin", "Chloé"]);
  assert.deepEqual(trierPersonnes(participants, ["Alice Martin"]).map((p) => `${p.nom}, ${nommerRole(p, ["Alice Martin"])}`),
    ["Alice Martin, Responsable", "Chloé, Aucun accès", "Zoé, Aucun accès"]);
});

test("le résumé d'un projet vient de ses notes", () => {
  const ancienne = { nom: "Alice", date: "2026-12-21T10:00:00.000Z" };
  const recente = { nom: "Benoît", date: "2026-12-22T10:00:00.000Z" };
  const notes = [ancienne, recente, null].map((modification) => ({ modification, nouveau: modification === ancienne }));
  assert.deepEqual(resumerNotes(notes), { derniere: recente, nouveau: true });
  assert.deepEqual(resumerNotes([]), { derniere: null, nouveau: false });
  assert.equal(resumerNotes(notes, "2026-12-21T09:00:00.000Z").nouveau, true, "texte ajouté depuis la visite");
  assert.equal(resumerNotes(notes, "2026-12-21T11:00:00.000Z").nouveau, false, "projet ouvert depuis, note pas encore lue");
});

test("la date abrégée suit l'usage du français", () => {
  assert.equal(ecrireDate(new Date(2026, 11, 24)), "24 déc. 2026");
  assert.equal(ecrireDate(new Date(2027, 0, 1)), "1er janv. 2027");
  assert.equal(ecrireDate(new Date(2027, 4, 11)), "11 mai 2027");
});

test("toutes les dates suivent le format choisi, et le départ remplace une valeur inconnue", (t) => {
  t.after(() => reglerFormatDate());
  const maintenant = new Date(2026, 11, 30, 15);
  const lister = (cle) => {
    reglerFormatDate(cle);
    return [ecrireDate(new Date(2027, 0, 1)), nommerDateEcrite("2026-12-31"), nommerMoment(new Date(2026, 11, 18, 11, 2), maintenant), decrireModification({ nom: "Alice", date: new Date(2026, 11, 18) }, maintenant)];
  };
  assert.deepEqual(lister("long"), ["1er janvier 2027", "31 décembre 2026", "18 décembre 2026 à 11 h 02", "Modifié par Alice, le 18 décembre 2026"]);
  assert.deepEqual(lister("chiffres"), ["2027-01-01", "2026-12-31", "2026-12-18 à 11 h 02", "Modifié par Alice, le 2026-12-18"]);
  assert.equal(nommerMoment(new Date(2026, 11, 29, 9), maintenant), "Hier à 9 h");
  assert.equal(nommerDateEcrite("À venir"), "À venir");
  assert.deepEqual(lister("rouge").slice(0, 2), ["1er janv. 2027", "31 déc. 2026"]);
});

test("une note est partagée si plusieurs personnes y ont accès, lecteurs compris", () => {
  assert.equal(estPartage([{ nom: "Alice", droit: "modification" }]), false);
  assert.equal(estPartage([{ nom: "Alice", droit: "modification" }, { nom: "Benoît", droit: "lecture" }]), true);
  assert.equal(estPartage(undefined), false);
});

test("« Tous » contient les projets du groupe, et « Mes projets » seulement ceux de la personne", () => {
  const creer = (id, droit, suivi = {}) => ({ id, nom: id, droit, membres: [], suivi, responsable: "Alice" });
  const liste = { projets: [{ ...creer("guide", "modification"), notes: [] }], autres: [creer("balado", null, { motsCles: ["médiation"], etat: "En cours" }), creer("cartes", null, { etat: "Terminé" })] };
  const projets = reunirProjets(liste);
  const nommer = (portee, filtre = "") => retenirProjets(projets, { portee, nom: "Benoît", filtre, aujourdhui: "2026-12-25" }).map(({ id }) => id);
  assert.deepEqual([nommer("miens"), nommer("tous"), nommer("archives")], [["guide"], ["balado", "guide"], ["cartes"]]);
  assert.deepEqual([nommer("tous", "#médiation"), nommer("tous", 'état:"En cours"'), nommer("tous", "responsable:Alice")], [["balado"], ["balado"], ["balado", "guide"]]);
  assert.deepEqual(reunirProjets({ projets: liste.projets }), liste.projets, "serveur plus ancien");
});

test("sans choix de la personne, une liste sans projet à elle montre ceux du groupe", () => {
  const creer = (droit, etat = "") => ({ nom: "Guide", droit, membres: [], suivi: { etat }, responsable: "Alice" });
  const choisir = (...projets) => choisirPortee(projets, "Chloé");
  assert.equal(choisir(creer(null)), "tous", "aucun projet");
  assert.equal(choisir(creer("lecture"), creer(null)), "tous", "projet en lecture seulement");
  assert.equal(choisir(creer("modification"), creer(null)), "miens");
  assert.equal(choisir(creer("modification", "Terminé"), creer(null)), "tous", "son seul projet est archivé");
  assert.equal(choisir(), "miens", "aucun projet dans le groupe");
});

test("une version est nommée par sa date et son heure", () => {
  const maintenant = new Date(2027, 0, 1, 15, 0);
  const nommer = (...date) => nommerMoment(new Date(...date).toISOString(), maintenant);
  assert.deepEqual([nommer(2027, 0, 1, 14, 5), nommer(2026, 11, 31, 9, 0), nommer(2026, 11, 18, 11, 2)], ["Aujourd'hui à 14 h 05", "Hier à 9 h", "18 déc. 2026 à 11 h 02"]);
});

test("Une personne seule dans sa note n'a pas d'autre participant", () => {
  const moi = { id: "a1", nom: "Alice Martin" };
  assert.equal(aAutresParticipants([{ id: "a1", nom: "Alice Martin" }], moi), false);
  assert.equal(aAutresParticipants(reunirParticipants([{ id: "a1", nom: "Alice Martin" }], ["alice martin"]), moi), false);
  assert.equal(aAutresParticipants([], moi), false);
  assert.equal(aAutresParticipants([{ id: "a1", nom: "Alice Martin" }, { id: "b2", nom: "Benoît Roy" }], moi), true);
  assert.equal(aAutresParticipants([{ id: "b2", nom: "Benoît Roy" }], moi), true);
});
