// Vérifie les filtres, le tri et le partage en mois de la page « Journal ».
import { test } from "node:test";
import assert from "node:assert/strict";
import { choisirAnnee, decrire, listerAnnees, listerMois, partagerMois, retenirNotes, listerNotesEquipe, listerRencontresEquipe } from "../src/renderer/journal-liste.js";

const AUJOURDHUI = "2026-12-24";
const creer = (nom, date, reste = {}) => decrire({ id: nom, nom: `Journal/${nom}`, type: "", motsCles: [], projets: [], date, ...reste });
const NOTES = [
  creer("2026-12-24", "2026-12-24"),
  creer("Comité", "2026-12-18", { type: "rencontre", projets: ["Balado"], motsCles: ["entrevues"] }),
  creer("Journée des archives", "2026-11-03", { type: "Evenement" }),
  creer("Pistes", "2025-06-01", { projets: ["balado"] }),
];
const JOUR = "Carnet de bord — 24 déc.";
const CHOIX = { annee: "2026", filtre: "" };
const DEPART = { colonne: "date", croissant: false, filtre: "", ouverts: {} };
const lister = (choix) => retenirNotes(NOTES, { ...CHOIX, ...choix }).map(({ titre }) => titre);

test("le type affiché vient de la propriété, ou du nom pour une note du jour", () => {
  assert.deepEqual(NOTES.map(({ type }) => type), ["Carnet de bord", "Rencontre", "Évènement", "Note"]);
  assert.equal(creer("Idée", "2026-12-18", { type: "note" }).type, "Note");
  assert.equal(creer("Idée", "2026-12-18", { type: "note simple" }).type, "Note", "ancien nom affiché");
});

test("la liste suit l'année et le mois", () => {
  assert.deepEqual(listerAnnees(NOTES, "2027-01-01"), ["2027", "2026", "2025"]);
  assert.deepEqual(lister({ annee: "2025" }), ["Pistes"]);
  assert.deepEqual(lister({ mois: "2026-11" }), ["Journée des archives"]);
  assert.deepEqual(listerMois(NOTES).map(({ mois, nom, annee }) => [mois, nom, annee]),
    [["2026-12", "Décembre", "2026"], ["2026-11", "Novembre", "2026"], ["2025-06", "Juin", "2025"]]);
});

test("toutes les années peuvent être affichées, et la plus récente est choisie au départ", () => {
  assert.equal(lister({ annee: "" }).length, 4);
  assert.deepEqual(partagerMois(NOTES, { ...DEPART, annee: "" }, AUJOURDHUI).map(({ titre }) => titre), ["Décembre 2026", "Novembre 2026", "Juin 2025"]);
  assert.deepEqual([choisirAnnee(NOTES, AUJOURDHUI), choisirAnnee(NOTES, "2028-01-01"), choisirAnnee([], AUJOURDHUI)], ["2026", "2026", "2026"]);
});

test("un filtre s'applique au nom, au texte, au type, aux projets et aux mots-clés, dans la période choisie", () => {
  const partout = (filtre, passages) => lister({ annee: "", filtre, passages });
  assert.deepEqual(lister({ filtre: "pist" }), [], "note d'une autre année");
  assert.deepEqual(partout("pist"), ["Pistes"]);
  assert.deepEqual(partout("salle"), []);
  assert.deepEqual(partout("salle", { Pistes: null }), ["Pistes"]);
  assert.deepEqual(partout("#entrevues salle", { Pistes: null }), [], "tous les filtres sont exigés");
  assert.deepEqual(partout("projet:balado"), ["Comité", "Pistes"]);
  assert.deepEqual(partout("type:rencontre"), ["Comité"]);
  assert.deepEqual(partout('type:"Note"'), ["Pistes"], "« Carnet de bord » est un autre type");
  assert.deepEqual(partout('type:rencontre,"Carnet de bord"'), [JOUR, "Comité"]);
  for (const filtre of ["2026-12-24", "24 déc.", "carnet de bord"]) assert.deepEqual(partout(filtre), [JOUR], filtre);
  assert.deepEqual(partout("état:Terminé"), [], "une note n'a pas d'état");
  assert.deepEqual(partout("journal"), [], "ni le nom du sous-dossier, ni le type, ne sont cherchés");
});

test("seul le mois en cours est ouvert, ou le plus récent qui a des notes", () => {
  const notes = retenirNotes(NOTES, CHOIX);
  assert.deepEqual(partagerMois(notes, DEPART, AUJOURDHUI).map(({ titre, ouverte }) => [titre, ouverte]), [["Décembre", true], ["Novembre", false]]);
  assert.deepEqual(partagerMois(notes, { ...DEPART, ouverts: { "2026-12": false, "2026-11": true } }, AUJOURDHUI).map(({ ouverte }) => ouverte), [false, true]);
  assert.deepEqual(partagerMois(notes.slice(2), DEPART, AUJOURDHUI).map(({ ouverte }) => ouverte), [true]);
});

test("un mois ouvert montre toutes ses notes", () => {
  const notes = Array.from({ length: 14 }, (_, i) => creer(`Note ${i}`, `2026-12-${String(i + 1).padStart(2, "0")}`));
  const [mois] = partagerMois(notes, DEPART, AUJOURDHUI);
  assert.deepEqual([mois.notes.length, mois.nombre, mois.notes[0].date], [14, 14, "2026-12-14"]);
  const [trouve] = partagerMois(notes, { ...DEPART, filtre: "note" }, AUJOURDHUI);
  assert.deepEqual([trouve.titre, trouve.notes.length], ["Décembre", 14]);
});

test("un mois choisi montre toutes ses notes, sans rangée de mois", () => {
  const notes = Array.from({ length: 14 }, (_, i) => creer(`Note ${i}`, `2026-12-${String(i + 1).padStart(2, "0")}`));
  const sections = partagerMois(notes, { ...DEPART, mois: "2026-12" }, AUJOURDHUI);
  assert.deepEqual(sections.map(({ mois, notes: contenu, ouverte }) => [mois, contenu.length, ouverte]), [[undefined, 14, true]]);
});

test("un tri par nom ou par type retire les mois", () => {
  const [seule, ...reste] = partagerMois(NOTES, { ...DEPART, colonne: "nom", croissant: true }, AUJOURDHUI);
  assert.equal(reste.length, 0);
  assert.deepEqual([seule.mois, seule.notes.map(({ titre }) => titre)], [undefined, [JOUR, "Comité", "Journée des archives", "Pistes"]]);
});

test("les notes du groupe ont une date et un responsable, sans la note principale ni les ressources", () => {
  const liste = { espaceEquipe: { id: "equipe", nom: "Équipe", notes: [
    { id: "0", nom: "Équipe" },
    { id: "1", nom: "Rencontre", type: "rencontre", date: "2026-12-03", responsables: ["Alice Martin"] },
    { id: "2", nom: "2026-11-02 Bilan" },
    { id: "3", nom: "Règles", modification: { date: "2026-10-05T15:00:00.000Z" } },
    { id: "4", nom: "Guide", type: "ressource" },
  ] } };
  assert.deepEqual(listerNotesEquipe(liste).map(({ titre, type, date, responsables, projet }) => [titre, type, date, responsables.join(", "), projet]), [
    ["Rencontre", "Rencontre", "2026-12-03", "Alice Martin", "equipe"],
    ["2026-11-02 Bilan", "Note", "2026-11-02", "", "equipe"],
    ["Règles", "Note", "2026-10-05", "", "equipe"],
  ]);
  assert.deepEqual(listerRencontresEquipe(liste).map(({ id }) => id), ["1"]);
  assert.deepEqual(listerNotesEquipe({ projets: [] }), [], "serveur plus ancien");
  assert.deepEqual(retenirNotes(listerNotesEquipe(liste), { annee: "", filtre: 'responsable:"Alice Martin"' }).map(({ id }) => id), ["1"]);
});
