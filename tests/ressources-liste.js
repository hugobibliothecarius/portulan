// Vérifie la réunion, les filtres et le tri des ressources de toutes les notes.
import assert from "node:assert/strict";
import { test } from "node:test";
import { associerRessource, reporterRessource } from "../src/shared/modification.js";
import { NON_ASSOCIEES } from "../src/shared/espace.js";
import { ecrireAdresse } from "../src/shared/lien.js";
import { listerLiens, listerNotesReliables, listerAssociations, listerAssociationsNote, retenirRessources, retenirRessourcesEquipe, reunirRessources, trierRessources } from "../src/shared/ressources-liste.js";

const note = (id, nom, plus = {}) => ({ id, nom, motsCles: [], projets: [], etat: "", date: "2027-01-08", modification: { date: `2027-01-0${id.length}T10:00:00.000Z` }, ...plus });
const PROJETS = [
  { id: "balado", nom: "Balado", droit: "modification", suivi: {}, membres: [{}, {}], notes: [note("b", "Balado"), note("sc", "Scénario", { motsCles: ["voix"] })] },
  { id: "cartes", nom: "Cartes", droit: "modification", suivi: { etat: "Terminé", motsCles: ["plans"] }, membres: [{}], notes: [note("c", "Cartes")] },
  { id: "lecture", nom: "Lecture", droit: "lecture", suivi: {}, membres: [{}, {}], notes: [note("l", "Lecture")] },
];
const NOTES = [
  note("j1", "Journal/Rencontre"), note("j2", "Journal/Règles"), note("m1", "Mandats/Prêt", { etat: "Inactif" }), note("i1", "Idées/Atelier"), note("k1", "Contacts/Jeanne Côté"),
];
const TEXTES = {
  b: "Texte\n\n## Documents\n\n- [Scénario](Sc%C3%A9nario.md)\n- [Autorisation](https://exemple.org/a.docx) : signée\n- [Règles](../Hors%20projets/Journal/R%C3%A8gles.md)\n",
  c: "## Ressources\n\n- [Plan](https://exemple.org/plan.pdf)\n- [Formulaire](https://exemple.org/a.docx)\n",
  l: null,
  j1: "## Ressources\n\n- [Règles résumées](R%C3%A8gles.md)\n- [Budget](../../finances/Budget.md)\n- [Retirée](Retir%C3%A9e.md)\n- [Cartes](../../cartes/Cartes.md)\n",
  m1: "## Ressources\n\n- [Guide](https://exemple.org/guide)\n", i1: "", j2: "", k1: "## Ressources\n\n- [Fiche](https://exemple.org/fiche)\n",
};
const LIENS = listerLiens(PROJETS, NOTES, (id) => TEXTES[id], (id) => TEXTES[id]);
const ressources = reunirRessources(PROJETS, NOTES, LIENS);
const trouver = (titre) => ressources.find((ressource) => ressource.titre === titre);
const nommer = (liste) => liste.map(({ titre }) => titre);

test("les liens viennent des projets, du Journal, des mandats et des idées, et non des contacts", () => {
  assert.deepEqual(LIENS.map((source) => [source.note, source.liens.length]), [["b", 3], ["c", 2], ["j1", 4], ["m1", 1]]);
});

test("une même ressource a une seule ligne, qui nomme ses notes", () => {
  assert.deepEqual(trouver("Règles").associations.map(({ nom }) => nom), ["Balado", "Rencontre"]);
  assert.deepEqual(trouver("Autorisation").associations.map(({ nom }) => nom), ["Balado", "Cartes"]);
  assert.equal(trouver("Formulaire"), undefined);
  assert.equal(new Set(ressources.map(({ cle }) => cle)).size, ressources.length);
});

test("une note a son nom, ses mots-clés et sa date. Un fichier n'a que son format", () => {
  const { note: cible, motsCles, modification, format } = trouver("Scénario");
  assert.deepEqual([cible, motsCles, modification.slice(0, 10), format.nom], [{ projet: "balado", id: "sc", estProjet: false }, ["voix"], "2027-01-02", "Markdown"]);
  const autorisation = trouver("Autorisation");
  assert.deepEqual([autorisation.note, autorisation.modification, autorisation.format.nom, autorisation.adresse], [undefined, "", "Word", "https://exemple.org/a.docx"]);
  assert.deepEqual([trouver("Cartes").note.estProjet, trouver("Cartes").motsCles], [true, ["plans"]]);
});

test("une note retirée ou sans accès n'a ni lien ni adresse", () => {
  for (const titre of ["Budget", "Retirée"]) assert.deepEqual([trouver(titre).note, trouver(titre).adresse], [undefined, undefined], titre);
});

test("une ressource est archivée quand toutes ses notes le sont", () => {
  assert.deepEqual(ressources.filter(({ archivee }) => archivee).map(({ titre }) => titre).sort(), ["Guide", "Plan"]);
});

test("les filtres : type, association, projet, mot-clé et mots", () => {
  const retenir = (filtre, plus) => nommer(retenirRessources(ressources, { portee: "toutes", filtre, ...plus }));
  assert.deepEqual(retenir("type:Word"), ["Autorisation"]);
  assert.deepEqual(retenir('association:"Balado"').sort(), ["Autorisation", "Règles", "Scénario"]);
  assert.deepEqual(retenir("projet:rencontre"), []);
  assert.deepEqual(retenir("#voix"), ["Scénario"]);
  assert.deepEqual(retenir("signée"), ["Autorisation"]);
  assert.deepEqual(retenir("quartier"), []);
  assert.deepEqual(retenir("quartier", { passages: { sc: null } }), ["Scénario"]);
  assert.deepEqual(retenir("plan", { portee: "archives" }), ["Plan"]);
});

test("le tri place à la fin les ressources sans date", () => {
  const triees = trierRessources(ressources, { colonne: "modification", croissant: false });
  const premiere = triees.findIndex(({ modification }) => !modification);
  assert.ok(triees.slice(premiere).every(({ modification }) => !modification));
});

test("une ressource est associée à une note active que la personne peut modifier", () => {
  assert.deepEqual(listerAssociations(PROJETS, NOTES).map(({ nom, sorte }) => [nom, sorte]), [["Balado", "Projet"], ["Rencontre", "Journal"], ["Règles", "Journal"], ["Atelier", "Idées"]]);
});

test("une ressource déjà associée, ou illisible, est refusée", () => {
  const { texte } = associerRessource("Texte\n", { titre: "Plan", adresse: "https://exemple.org/plan.pdf" });
  assert.equal(texte, "Texte\n\n## Ressources\n\n- [Plan](https://exemple.org/plan.pdf)\n");
  assert.match(associerRessource(texte, { titre: "Autre", adresse: "https://exemple.org/plan.pdf" }).erreur, /déjà associée/);
});

test("une note existante se choisit par son nom, sans la note qui la reçoit ni les autres notes de son projet", () => {
  const espace = { id: "Hors projets", nom: "Hors projets", notes: NOTES };
  const lister = (depuis) => listerNotesReliables({ projets: [...PROJETS, espace], ...depuis }).map(({ titre, origine }) => `${titre}, ${origine}`);
  assert.deepEqual(lister({ projet: "balado", note: "Balado" }).slice(0, 3), ["Cartes, Projet", "Lecture, Projet", "Rencontre, Journal"]);
  const personnelles = lister({ projet: "Hors projets", note: "Journal/Règles" });
  assert.ok(personnelles.includes("Scénario, Balado") && personnelles.includes("Rencontre, Journal") && !personnelles.includes("Règles, Journal"));
  const { chemin } = listerNotesReliables({ projets: PROJETS }).find(({ titre }) => titre === "Scénario");
  assert.equal(ecrireAdresse("Hors projets/Journal/", chemin), "../../balado/Sc%C3%A9nario.md");
});

test("une ressource d'un projet sans accès nomme ce projet", () => {
  assert.equal(trouver("Budget").projetCible, "finances");
});

test("un mandat du groupe a ses ressources, et suit les règles d'un mandat", () => {
  const mandats = ["", "Inactif"].map((etat, rang) => ({ id: `mandat-${rang}`, nom: `Mandat ${rang}`, sorte: "mandat", droit: "modification", suivi: { etat }, membres: [{}, {}], notes: [note(`mandat${rang}`, `Mandat ${rang}`)] }));
  const lire = (id) => (id === NON_ASSOCIEES ? "" : `## Ressources\n\n- [Cadre ${id}](https://exemple.org/${id})\n`);
  const reunies = reunirRessources(mandats, [], listerLiens(mandats, [], lire, lire));
  assert.deepEqual(reunies.map(({ titre, archivee }) => [titre, archivee]), [["Cadre mandat0", false], ["Cadre mandat1", true]]);
  assert.deepEqual(nommer(retenirRessources(reunies, { portee: "toutes", filtre: 'association:"Mandat 0"' })), ["Cadre mandat0"]);
  assert.deepEqual(nommer(retenirRessources(reunies, { portee: "toutes", filtre: 'projet:"Mandat 0"' })), [], "un mandat n'est pas un projet");
  assert.deepEqual(listerAssociations(mandats, []).map(({ nom, sorte }) => [nom, sorte]), [["Mandat 0", "Mandats"]]);
  assert.deepEqual(listerNotesReliables({ projets: mandats }).map(({ origine }) => origine), ["Mandat", "Mandat"]);
  const [mandat] = mandats;
  const avecNote = { ...mandat, precision: "Alice Martin", notes: [...mandat.notes, { id: "n9", nom: "Compte rendu" }] };
  assert.deepEqual(listerNotesReliables({ projets: [avecNote] }).map(({ origine, precision }) => [origine, precision]), [["Mandat", "Alice Martin"], [`${mandat.nom}, Alice Martin`, undefined]]);
});

test("une ressource non associée est active, et se trouve par son total", () => {
  const textes = { ...TEXTES, [NON_ASSOCIEES]: "## Ressources\n\n- [Tutoriel](https://exemple.org/tutoriel) : en français\n- [Guide](https://exemple.org/guide)\n" };
  const lire = (id) => textes[id];
  const reunies = reunirRessources(PROJETS, NOTES, listerLiens(PROJETS, NOTES, lire, lire));
  const tutoriel = reunies.find(({ titre }) => titre === "Tutoriel");
  assert.deepEqual([tutoriel.associations, tutoriel.archivee, tutoriel.description], [[], false, "en français"]);
  assert.deepEqual(reunies.find(({ titre }) => titre === "Guide").associations.map(({ nom }) => nom), ["Prêt"], "écrite aussi dans une note : associée");
  const choix = { portee: "toutes", colonne: "titre", croissant: true, complete: false };
  assert.deepEqual(nommer(retenirRessources(reunies, { ...choix, filtre: "associée:non" })), ["Tutoriel"]);
  assert.ok(!nommer(retenirRessources(reunies, { ...choix, filtre: "associée:oui" })).includes("Tutoriel"));
});

test("une ressource modifiée se reporte dans chaque note", () => {
  const ancienne = { titre: "Tutoriel", adresse: "https://exemple.org/tutoriel" };
  const { texte } = associerRessource("Texte\n", { ...ancienne, titre: "Tutoriel du comité", description: "en français" });
  const reporter = (plus, depuis = texte) => reporterRessource(depuis, ancienne, plus && { ...ancienne, description: "en français", ...plus });
  assert.match(reporter({ adresse: "https://exemple.org/v2" }).texte, /- \[Tutoriel du comité\]\(https:\/\/exemple\.org\/v2\) : en français/, "le titre propre à la note reste");
  assert.match(reporter({ titre: "Guide" }).texte, /- \[Guide\]\(https:\/\/exemple\.org\/tutoriel\) : en français/);
  assert.equal(reporter({}).texte, texte, "rien ne change");
  assert.doesNotMatch(reporter(undefined).texte, /Ressources/, "retirée");
  assert.match(reporter({ titre: "Guide" }, "Autre note\n").texte, /- \[Guide\]\(https:\/\/exemple\.org\/tutoriel\)/, "ajoutée à une note qui ne l'avait pas");
  const deux = associerRessource(texte, { titre: "Autre", adresse: "https://exemple.org/autre" }).texte;
  assert.match(reporter({ adresse: "https://exemple.org/autre" }, deux).erreur, /déjà associée/);
});

test("seules les notes de la personne sont offertes : les siennes, et celles où elle participe et peut écrire", () => {
  const [balado] = PROJETS;
  const hors = { ...balado, id: "hors", nom: "Hors", participe: false, notes: [note("h", "Hors")] }; // propriétaire de l'équipe, qui n'y participe pas
  const projets = [...PROJETS, hors];
  const nommerOffertes = (actuels) => listerAssociations(projets, [], actuels).map(({ nom, fixe }) => [nom, fixe]);
  assert.deepEqual(nommerOffertes(), [["Balado", false]]);
  assert.deepEqual(nommerOffertes([{ projet: "lecture" }, { projet: "cartes" }]), [["Balado", false], ["Cartes", false], ["Lecture", true]], "une association actuelle demeure, même en lecture seule ou archivée");
});

test("une ressource archivée par une commande est archivée, même associée à une note active", () => {
  const notes = [...NOTES, note("r1", "Ressources/Aide-mémoire", { archive: true }), note("r2", "Ressources/Repères", { archive: true })];
  const textes = { ...TEXTES, i1: "## Ressources\n\n- [Repères](../Ressources/Rep%C3%A8res.md)\n" };
  const reunies = reunirRessources(PROJETS, notes, listerLiens(PROJETS, notes, (id) => textes[id], (id) => textes[id]));
  const lire = (titre) => reunies.find((ressource) => ressource.titre === titre);
  assert.deepEqual([lire("Aide-mémoire").archivee, lire("Repères").archivee, lire("Repères").associations.length], [true, true, 1]);
  assert.ok(!("estRangee" in lire("Repères")));
});

test("une ressource écrite comme une note est dans la liste, avec ou sans association", () => {
  const notes = [...NOTES, note("r1", "Ressources/Aide-mémoire", { motsCles: ["voix"] }), note("r2", "Ressources/Repères")];
  const textes = { ...TEXTES, i1: "## Ressources\n\n- [Repères](../Ressources/Rep%C3%A8res.md)\n" };
  const reunies = reunirRessources(PROJETS, notes, listerLiens(PROJETS, notes, (id) => textes[id], (id) => textes[id]));
  const [aide, reperes] = ["Aide-mémoire", "Repères"].map((titre) => reunies.filter((ressource) => ressource.titre === titre));
  assert.deepEqual([aide.length, reperes.length], [1, 1]);
  assert.deepEqual([aide[0].note, aide[0].associations, aide[0].motsCles, aide[0].archivee], [{ projet: "Hors projets", id: "r1", estProjet: false }, [], ["voix"], false]);
  assert.deepEqual(reperes[0].associations.map(({ nom }) => nom), ["Atelier"]);
});

test("une note est associée à un projet ou à une note personnelle, ou à un mandat du groupe, et non à une autre ressource", () => {
  const mandat = { id: "pret", nom: "Prêt", sorte: "mandat", droit: "modification", suivi: {}, membres: [{}], notes: [note("p", "Prêt")] };
  const offertes = listerAssociationsNote([...PROJETS, mandat], [...NOTES, note("r1", "Ressources/Aide-mémoire")]).map(({ nom }) => nom);
  assert.deepEqual(offertes.sort(), ["Atelier", "Balado", "Prêt", "Rencontre", "Règles"]);
});

test("le groupe a comme ressources ses liens et ses notes de ce type, et non ses rencontres", () => {
  const equipe = { id: "equipe", nom: "Équipe", sorte: "equipe", droit: "modification", suivi: {}, membres: [{}, {}],
    notes: [note("e", "Équipe"), note("e1", "Rencontre de groupe", { type: "rencontre" }), note("e2", "Guide d'accueil", { type: "ressource" })] };
  const textes = { ...TEXTES, e: "## Ressources\n\n- [Calendrier](https://exemple.org/calendrier)\n", e1: "## Ressources\n\n- [Guide](https://exemple.org/guide)\n" };
  const projets = [...PROJETS, equipe];
  const toutes = reunirRessources(projets, NOTES, listerLiens(projets, NOTES, (id) => textes[id], (id) => textes[id]));
  assert.deepEqual(nommer(retenirRessourcesEquipe(toutes)).sort(), ["Calendrier", "Guide d'accueil"]);
  assert.deepEqual(toutes.find(({ titre }) => titre === "Guide").associations.map(({ nom }) => nom).sort(), ["Prêt", "Rencontre de groupe"], "les liens d'une rencontre sont les siens");
  assert.ok(!nommer(toutes).includes("Équipe"));

  const offerts = listerAssociations(projets, NOTES).filter(({ projet }) => projet === "equipe").map(({ nom, sorte, estProjet }) => [nom, sorte, estProjet]);
  assert.deepEqual(offerts, [["Groupe", "Groupe", true], ["Rencontre de groupe", "Groupe", false]]);
  assert.deepEqual(listerAssociationsNote(projets, NOTES).filter(({ projet }) => projet === "equipe").map(({ nom }) => nom), ["Groupe"], "une note va dans le groupe, et non dans une de ses notes");
  assert.ok(!listerNotesReliables({ projets, projet: "balado", note: "Balado" }).some(({ nom }) => nom === "Équipe"), "la note principale n'est jamais affichée");
});

test("les ressources des notes visibles d'un autre membre sont dans « Toutes », avec leur responsable, et un titre seul n'en montre aucune", () => {
  const visibles = { id: "v1", nom: "Notes visibles", sorte: "visibles", droit: "lecture", participe: false, responsable: "Benoît Roy", membres: [], suivi: {}, notes: [
    { id: "i1", nom: "Idées/Balade", niveau: "note" }, { id: "i2", nom: "Idées/Lexique", niveau: "titre" },
    { id: "r1", nom: "Ressources/Guide", niveau: "titre", motsCles: [] }, { id: "r2", nom: "Ressources/Modèle", niveau: "note", motsCles: [] },
  ] };
  const textes = { i1: "## Ressources\n\n- [Carte](https://exemple.org/carte)\n- [Modèle](../Ressources/Modèle.md)\n", i2: "## Ressources\n\n- [Secret](https://exemple.org/secret)\n" };
  const liens = listerLiens([visibles], [], (id) => textes[id] ?? "", () => "");
  const reunies = reunirRessources([visibles], [], liens, "Alice Martin");
  const decrire = ({ titre, note, responsables, estMienne }) => [titre, note?.estFermee === true, responsables.join(", "), estMienne];
  assert.deepEqual(reunies.map(decrire).sort(), [["Carte", false, "Benoît Roy", false], ["Guide", true, "Benoît Roy", false], ["Modèle", false, "Benoît Roy", false]]);
  assert.deepEqual(reunies.find(({ titre }) => titre === "Modèle").associations.map(({ nom, projet, note }) => [nom, projet, note]), [["Balade", "v1", "i1"]]);
  assert.equal(retenirRessources(reunies, { portee: "miennes", filtre: "" }).length, 0);
  assert.equal(retenirRessources(reunies, { portee: "toutes", filtre: "responsable:benoît" }).length, 3);
});
