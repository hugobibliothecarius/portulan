// Vérifie ce que la confirmation annonce avant la suppression d'une note.
import { test } from "node:test";
import assert from "node:assert/strict";
import { annoncerEffacement, avertirEffacement, expliquerCoupure, expliquerRefus, nommerEffacement } from "../src/renderer/effacement.js";
import { annoncerSuppression, compterMentions, decrireUsage, decrireZone, listerNotesProjet, proposerRetrait } from "../src/renderer/suppression.js";
import { calculerFin, contientTitre, estDansDelai, estPerimee, listerContenues, nommerContenu, offreRestauration, offreSuppressionProjet, retenirSupprimees, reunirSupprimees, trierSupprimees } from "../src/shared/suppressions-liste.js";

const ESPACE = { id: "Hors projets", notes: [
  { id: "contact", nom: "Contacts/Jeanne Côté", type: "contact" },
  { id: "musee", nom: "Contacts/Musée", type: "organisation" },
  { id: "employe", nom: "Contacts/Marc Nguyen", type: "contact", contact: { organisation: "Musée" } },
  { id: "rencontre", nom: "Journal/Comité", participants: ["Jeanne Côté"] },
  { id: "mandat", nom: "Mandats/Formation", projets: ["Guide", "Atlas"] },
  { id: "idee", nom: "Idées/Carte", projets: ["Guide"], mandats: ["formation"] },
] };
const PROJETS = [{ id: "guide", nom: "Guide", suivi: { demandeurs: ["Jeanne Côté"] }, membres: [], notes: [{ id: "note-guide", nom: "Guide" }, { id: "plan", nom: "Plan" }] }];
const decrire = (note, projet = ESPACE) => {
  const { nom } = projet.notes.find(({ id }) => id === note);
  return { projet, note, nom, titre: nom.split("/").at(-1), estProjet: nom === projet.nom };
};

const lire = (effets) => effets.map(({ texte }) => texte.map((partie) => partie.fort ?? partie).join(""));
const compter = (note, mentions, projet) => compterMentions(decrire(note, projet), mentions, PROJETS);

test("la section « Supprimer » nomme ce qui est supprimé : une note, un projet ou un mandat avec ses notes", () => {
  const delai = "pendant 90 jours.";
  for (const note of ["contact", "rencontre", "mandat", "idee"]) assert.deepEqual(decrireZone(decrire(note)), { action: "Supprimer la note", description: `La note peut être restaurée ${delai}` });
  assert.equal(decrireZone(decrire("plan", PROJETS[0])).action, "Supprimer la note");
  assert.deepEqual(decrireZone(decrire("note-guide", PROJETS[0])), { action: "Supprimer le projet", description: `Le projet peut être restauré ${delai} Ses notes peuvent être conservées.` });
  assert.equal(decrireZone(decrire("note-guide", { ...PROJETS[0], sorte: "mandat" })).action, "Supprimer le mandat");
});

test("les mentions réunissent les liens et les propriétés, sans compter une note deux fois", () => {
  assert.equal(compter("contact", [{ id: "note-guide" }, { id: "autre" }]).nombre, 3); // projet, autre note et rencontre
  assert.equal(compter("musee", []).nombre, 1);
  assert.equal(compter("mandat", []).nombre, 1);
  assert.equal(compter("idee", []).nombre, 0);
  assert.equal(compter("note-guide", [{ id: "autre" }], PROJETS[0]).nombre, 1);
});

test("le retrait des liens est offert seulement si une note que la personne peut modifier en contient", () => {
  const projets = [{ ...PROJETS[0], droit: "modification" }, { id: "atlas", nom: "Atlas", droit: "lecture", notes: [] }];
  const mentions = [{ id: "a", projet: { id: "guide" } }, { id: "b", projet: { id: "atlas" } }];
  const [compte, protege] = [mentions, mentions.slice(1)].map((liste) => compterMentions(decrire("plan", PROJETS[0]), liste, projets));
  assert.deepEqual([compte, protege], [{ nombre: 2, protegees: 1, retirables: 1 }, { nombre: 1, protegees: 1, retirables: 0 }]);
  assert.deepEqual([proposerRetrait(compte).length, proposerRetrait(protege).length], [1, 0]);
  assert.deepEqual([1, 2].map((retirables) => proposerRetrait({ retirables })[0].aide), ["Dans 1 note. Le texte des liens demeurera.", "Dans 2 notes. Le texte des liens demeurera."]);
  // Un projet nomme un contact sans lien : il n'y a rien à retirer.
  const seul = { ...ESPACE, notes: ESPACE.notes.filter(({ id }) => id === "contact") };
  assert.deepEqual(compterMentions(decrire("contact", seul), [], PROJETS), { nombre: 1, protegees: 0, retirables: 0 });
});

test("la confirmation dit pour qui la note est supprimée, son délai de restauration et les projets conservés", () => {
  const annoncer = (note, projet, choix) => lire(annoncerSuppression(decrire(note, projet), choix));
  const partage = { ...PROJETS[0], membres: [{ id: "alice" }, { id: "benoit" }] };
  assert.deepEqual(annoncer("rencontre"), ["La note pourra être restaurée pendant 90 jours."]);
  assert.equal(annoncer("mandat")[1], "Ses 2 projets seront conservés.");
  assert.equal(annoncer("idee")[1], "Son projet sera conservé.");
  assert.deepEqual(annoncer("plan", PROJETS[0]), ["La note pourra être restaurée pendant 90 jours."], "la personne est seule dans le projet");
  assert.deepEqual(annoncer("plan", partage), ["La note sera supprimée pour tous les participants.", "Elle pourra être restaurée pendant 90 jours."]);
  assert.equal(annoncer("plan", partage, { estRestaurable: false })[1], "La note ne pourra pas être restaurée.", "serveur plus ancien");
});

test("la page réunit les notes restaurables des projets et de l'ordinateur, avec leur origine", () => {
  const date = new Date().toISOString();
  const liste = { nom: "Alice Martin", restauration: 90, projets: [{ id: "guide", nom: "Guide", suppressions: [
    { id: "a", empreinte: "x" }, // sans droit de la restaurer, ou supprimée par un serveur plus ancien
    { id: "b", empreinte: "x", nom: "rencontres/Comité", type: "rencontre", motsCles: ["suivi"], date, personne: null },
    { id: "c", empreinte: "x", nom: "Ancienne", type: "", motsCles: [], date: "2020-01-01T00:00:00.000Z", personne: "Benoît Roy" },
  ] }] };
  const notes = reunirSupprimees(liste, [{ id: "d", nom: "Idées/Carte", type: "idée", date: "2026-12-01T00:00:00.000Z" }]);
  assert.deepEqual(notes.map(({ id, titre, type, origine, personne }) => [id, titre, type, origine, personne]), [["b", "Comité", "Rencontre", "Guide", ""], ["d", "Carte", "Idée", "Idées", "Alice Martin"]]);
  const chercher = (filtre) => retenirSupprimees(notes, filtre).map(({ id }) => id);
  assert.deepEqual([chercher("comite"), chercher('origine:"Idées"'), chercher("type:rencontre #suivi"), chercher("absent")], [["b"], ["d"], ["b"], []]);
  assert.deepEqual(trierSupprimees(notes, { colonne: "titre", croissant: true }).map(({ id }) => id), ["d", "b"]);
  assert.deepEqual([offreRestauration(liste), offreRestauration({ projets: [] }), offreRestauration(undefined)], [true, false, false]);
});

test("le délai est de 90 jours, et une note sans date n'est ni restaurable ni effacée", () => {
  const note = { date: "2026-12-25T15:00:00.000Z" };
  assert.equal(calculerFin(note.date).toISOString().slice(0, 10), "2027-03-25");
  const [avant, apres] = ["2027-03-24T15:00:00.000Z", "2027-03-26T15:00:00.000Z"].map((date) => new Date(date));
  assert.deepEqual([estDansDelai(note, avant), estPerimee(note, avant), estDansDelai(note, apres), estPerimee(note, apres)], [true, false, false, true]);
  assert.deepEqual([estDansDelai({}, apres), estPerimee({}, apres)], [false, false]);
});

const enLigne = () => false;
const horsLigne = (projet) => projet !== "Hors projets";
const NON_PARTAGEE = { id: "p", titre: "Balade", projet: "Hors projets", origine: "Idées", portee: "ordinateur", effacable: true, synchronisee: false };
const DE_PROJET = { id: "g", titre: "Compte rendu", projet: "guide", origine: "Guide", portee: "projet", effacable: true, responsable: "Alice Martin" };

test("la confirmation d'une suppression définitive dit d'où les notes sont effacées", () => {
  const annoncer = (...notes) => lire(annoncerEffacement(notes, [], enLigne));
  assert.deepEqual([nommerEffacement([DE_PROJET]), avertirEffacement([DE_PROJET])], ["Supprimer définitivement la note «\u00a0Compte rendu\u00a0»", "La note ne pourra plus être restaurée."]);
  assert.deepEqual([nommerEffacement([DE_PROJET, NON_PARTAGEE]), avertirEffacement([DE_PROJET, NON_PARTAGEE])], ["Supprimer définitivement les 2 notes", "Les notes ne pourront plus être restaurées."]);
  assert.deepEqual(annoncer(DE_PROJET), ["La note sera effacée pour tous les participants du projet.", "L'historique et les commentaires seront aussi effacés."]);
  assert.deepEqual(annoncer({ ...DE_PROJET, portee: "partagee" }), ["La note sera effacée pour tous les participants.", "L'historique et les commentaires seront aussi effacés."]);
  assert.deepEqual(annoncer(NON_PARTAGEE), ["La note sera effacée de cet appareil."]);
  assert.deepEqual(annoncer(NON_PARTAGEE, { ...NON_PARTAGEE, synchronisee: true }), ["Les notes seront effacées de tous vos appareils."]);
  assert.deepEqual(annoncer(NON_PARTAGEE, DE_PROJET, { ...DE_PROJET, projet: "atlas" }, { ...DE_PROJET, projet: "equipe", portee: "equipe" }), [
    "La note non partagée sera effacée de cet appareil.", "Les notes de projet seront effacées pour tous les participants.",
    "La note du groupe sera effacée pour tous les membres du groupe.", "L'historique et les commentaires seront aussi effacés.",
  ]);
});

test("une note que la personne ne peut pas effacer demeure dans la liste, avec la raison", () => {
  const refusee = { ...DE_PROJET, effacable: false };
  const annoncer = (autres, coupure = enLigne) => lire(annoncerEffacement([NON_PARTAGEE], autres, coupure)).slice(1);
  assert.deepEqual(annoncer([refusee]), ["La note «\u00a0Compte rendu\u00a0» demeurera dans la liste. Seul le responsable du projet, Alice Martin, peut la supprimer définitivement."]);
  assert.deepEqual(annoncer([refusee, refusee]), ["Les 2 notes de « Guide » demeureront dans la liste. Seul le responsable du projet, Alice Martin, peut les supprimer définitivement."]);
  assert.deepEqual(annoncer([{ ...refusee, portee: "equipe", responsable: undefined }]), ["La note «\u00a0Compte rendu\u00a0» demeurera dans la liste. Seul le propriétaire du groupe peut la supprimer définitivement."]);
  const equipe = { ...refusee, portee: "equipe", responsable: "Benoît Roy" };
  assert.deepEqual(annoncer([equipe]), ["La note «\u00a0Compte rendu\u00a0» demeurera dans la liste. Seuls le responsable de la note, Benoît Roy, et le propriétaire du groupe peuvent la supprimer définitivement."]);
  assert.deepEqual(annoncer([equipe, equipe]), ["Les 2 notes du groupe demeureront dans la liste. Seuls le responsable de chaque note et le propriétaire du groupe peuvent les supprimer définitivement."]);
  assert.equal(expliquerRefus([equipe], enLigne), "Seuls le responsable de la note et le propriétaire du groupe peuvent supprimer définitivement cette note");
  assert.deepEqual(annoncer([DE_PROJET], horsLigne), ["La note «\u00a0Compte rendu\u00a0» demeurera dans la liste. Le serveur est nécessaire pour la supprimer définitivement."]);
  assert.deepEqual([
    expliquerRefus([], enLigne), expliquerRefus([refusee, NON_PARTAGEE], enLigne), expliquerRefus([refusee], enLigne), expliquerRefus([DE_PROJET], horsLigne), expliquerRefus([{ ...DE_PROJET, effacable: undefined }], enLigne),
  ], ["", "", "Seul le responsable du projet peut supprimer définitivement cette note", "Une note partagée n'est pas supprimée définitivement hors ligne", "Le serveur doit être mis à jour"]);
});

test("la page sait qui peut effacer une note, et si une note non partagée est synchronisée", () => {
  const date = new Date().toISOString();
  const note = { empreinte: "x", type: "", motsCles: [], date, personne: "Benoît Roy" };
  const liste = {
    nom: "Alice Martin", synchronisation: { choix: { idees: ["d"] }, revision: 1 },
    projets: [{ id: "guide", nom: "Guide", responsable: "Benoît Roy", suppressions: [{ ...note, id: "a", nom: "A", effacable: false }, { ...note, id: "b", nom: "B" }] }],
    notesPartagees: [{ id: "espace", nom: "f", sorte: "partagee", responsable: "Alice Martin", suppressions: [{ ...note, id: "f", nom: "Idées/F", effacable: true }] }],
    mandats: [{ id: "oral", nom: "Oral", sorte: "mandat", responsable: "Alice Martin", suppressions: [{ ...note, id: "c", nom: "C", effacable: true }] }],
  };
  liste.espaceEquipe = { id: "equipe", nom: "Équipe", sorte: "equipe", suppressions: [{ ...note, id: "g", nom: "G", effacable: false, responsable: "Chloé Lavoie" }] };
  const locales = ["d", "e"].map((id) => ({ id, nom: `Idées/${id}`, type: "idée", date }));
  assert.deepEqual(reunirSupprimees(liste, locales).map(({ id, portee, effacable, responsable, synchronisee }) => [id, portee, effacable, responsable, synchronisee]), [
    ["a", "projet", false, "Benoît Roy", undefined], ["b", "projet", undefined, "Benoît Roy", undefined], ["c", "mandat", true, "Alice Martin", undefined], ["g", "equipe", false, "Chloé Lavoie", undefined], ["f", "partagee", true, "Alice Martin", undefined],
    ["d", "ordinateur", true, undefined, true], ["e", "ordinateur", true, undefined, false],
  ]);
});

const annoncerProjet = (projet, choix) => lire(annoncerSuppression({ projet: { id: "p", nom: "P", membres: [{ id: "alice" }], notes: [{ id: "n", nom: "P" }], ...projet }, note: "n", nom: "P", titre: "P", estProjet: true }, choix));

test("la confirmation nomme ce qui est supprimé avec un projet ou un mandat, et ce qui est conservé", () => {
  const deux = [{ id: "alice" }, { id: "benoit" }];
  const trois = [{ id: "n", nom: "P" }, { id: "a", nom: "A" }, { id: "b", nom: "B" }];
  assert.deepEqual(annoncerProjet({}), ["Le projet pourra être restauré pendant 90 jours."]);
  assert.deepEqual(annoncerProjet({ membres: deux, notes: trois }), ["Le projet et 2 notes seront supprimés pour tous les participants.", "Ils pourront être restaurés pendant 90 jours."]);
  assert.deepEqual(annoncerProjet({ notes: trois.slice(0, 2) }), ["Le projet et 1 note pourront être restaurés pendant 90 jours."]);
  assert.equal(annoncerProjet({ participe: false })[0], "Le projet sera supprimé pour tous les participants.", "le propriétaire du groupe n'y participe pas");
  assert.deepEqual(annoncerProjet({ sorte: "mandat", membres: deux, suivi: { projets: ["A", "B", "C"] } }), ["Le mandat sera supprimé pour tous les participants.", "Il pourra être restauré pendant 90 jours.", "Ses 3 projets seront conservés."]);
  assert.equal(compter("note-guide", [{ id: "plan", projet: { id: "guide" } }, { id: "autre", projet: { id: "atlas" } }], PROJETS[0]).nombre, 1, "ses propres notes ne comptent pas");
});

test("la confirmation suit le choix des notes supprimées avec un projet", () => {
  const notes = [{ id: "n", nom: "P" }, { id: "b", nom: "Note 10" }, { id: "a", nom: "Note 2" }];
  assert.deepEqual(listerNotesProjet({ nom: "P", notes }), [{ id: "a", titre: "Note 2" }, { id: "b", titre: "Note 10" }]);
  const annoncer = (supprimees) => annoncerProjet({ notes }, { supprimees });
  assert.deepEqual([0, 1, 2].map(annoncer), [["Le projet pourra être restauré pendant 90 jours."], ["Le projet et 1 note pourront être restaurés pendant 90 jours."], ["Le projet et 2 notes pourront être restaurés pendant 90 jours."]]);
  // Une note conservée mentionne encore le projet.
  const mentions = [{ id: "plan", projet: { id: "guide" } }, { id: "autre", projet: { id: "atlas" } }];
  assert.equal(compterMentions(decrire("note-guide", PROJETS[0]), mentions, PROJETS, ["plan"]).nombre, 2);
});

test("une note mentionnée ailleurs le dit dans la liste à cocher", () => {
  const mentionner = (...noms) => noms.map((nom) => ({ projet: { id: nom, nom } }));
  assert.equal(decrireUsage(mentionner("guide", "Journal"), "guide"), undefined, "ni son projet ni Journal");
  assert.equal(decrireUsage(mentionner("Atlas", "Atlas"), "guide"), "Mentionnée dans «\u00a0Atlas\u00a0»");
  assert.deepEqual([decrireUsage(mentionner("Atlas", "Oral"), "guide"), decrireUsage(mentionner("Atlas", "Oral", "Idées"), "guide")], ["Mentionnée dans «\u00a0Atlas\u00a0» et 1 autre", "Mentionnée dans «\u00a0Atlas\u00a0» et 2 autres"]);
});

test("un projet supprimé forme une seule ligne de la corbeille", () => {
  const date = new Date().toISOString();
  const liste = { nom: "Alice Martin", projetsSupprimes: [
    { id: "p", nom: "Guide", notes: 5, date, personne: "Alice Martin", responsable: "Alice Martin", motsCles: ["carte"] }, { id: "m", nom: "Formation", sorte: "mandat", notes: 0, date, personne: null, responsable: null },
    { id: "vieux", nom: "Vieux", notes: 0, date: "2020-01-01T00:00:00.000Z" },
  ] };
  const [projet, mandat, ...reste] = reunirSupprimees(liste, []);
  assert.equal(reste.length, 0);
  assert.deepEqual([projet, mandat].map((element) => [element.titre, element.type, element.origine, element.personne, nommerContenu(element)]), [["Guide", "Projet", "Projets", "Alice Martin", "Projet et 5 notes"], ["Formation", "Mandat", "Mandats", "", "Mandat"]]);
  assert.deepEqual([nommerContenu({ ...projet, nombre: 1 }), nommerContenu(DE_PROJET)], ["Projet et 1 note", ""]);
  assert.deepEqual(retenirSupprimees([projet, mandat], "type:Projet").length, 1);
  const [avecTitres] = reunirSupprimees({ projetsSupprimes: [{ ...liste.projetsSupprimes[0], titres: [{ id: "n1", titre: "Compte rendu" }, { id: "n2", titre: "Élagage" }] }] }, []);
  assert.deepEqual([retenirSupprimees([avecTitres, mandat], "elagage").length, contientTitre(avecTitres, "elagage"), contientTitre(avecTitres, "guide"), contientTitre(avecTitres, "")], [1, true, false, false], "la recherche trouve une note supprimée avec le projet");
  const contenues = listerContenues(avecTitres);
  assert.deepEqual(contenues.map(({ id, projet: place, titre }) => [id, place, titre]), [["n1", "p", "Compte rendu"], ["n2", "p", "Élagage"]]);
  assert.equal(expliquerRefus(contenues, enLigne), "Seul le projet ou le mandat entier peut être supprimé définitivement");
  assert.deepEqual([contenues, [contenues[0]]].map((autres) => lire(annoncerEffacement([mandat], autres, enLigne)).at(-1)), ["2 notes demeureront dans la liste, avec leur projet ou leur mandat.", "La note «\u00a0Compte rendu\u00a0» demeurera dans la liste, avec son projet."]);
  assert.equal(contientTitre(projet, "elagage"), false, "un serveur plus ancien n'envoie pas de titres");
  assert.deepEqual([offreSuppressionProjet(liste), offreSuppressionProjet({ restauration: 90 }), offreSuppressionProjet(undefined)], [true, false, false]);

  const annoncer = (...elements) => [nommerEffacement(elements), avertirEffacement(elements), ...lire(annoncerEffacement(elements, [], enLigne))];
  const HISTORIQUE = "L'historique et les commentaires seront aussi effacés.";
  assert.deepEqual(annoncer(projet), ["Supprimer définitivement le projet «\u00a0Guide\u00a0»", "Le projet ne pourra plus être restauré.", "Le projet et ses 5 notes seront effacés pour tous les participants.", HISTORIQUE]);
  assert.deepEqual(annoncer(mandat).slice(1), ["Le mandat ne pourra plus être restauré.", "Le mandat sera effacé pour tous les participants.", HISTORIQUE]);
  assert.deepEqual(annoncer(projet, { ...projet, projet: "q", nombre: 0 }), ["Supprimer définitivement les 2 projets", "Les projets ne pourront plus être restaurés.", "Les projets et leurs 5 notes seront effacés pour tous les participants.", HISTORIQUE]);
  assert.deepEqual(annoncer(projet, DE_PROJET), ["Supprimer définitivement les 2 éléments", "Les éléments ne pourront plus être restaurés.", "Le projet et ses 5 notes seront effacés pour tous les participants.", "La note de projet sera effacée pour tous les participants du projet.", HISTORIQUE]);
  assert.equal(expliquerRefus([projet], horsLigne), "Un projet n'est pas supprimé définitivement hors ligne");
  assert.equal(expliquerCoupure([DE_PROJET], "restauré"), "Une note partagée n'est pas restaurée hors ligne");
  assert.equal(lire(annoncerEffacement([NON_PARTAGEE], [projet], horsLigne)).at(-1), "Le projet «\u00a0Guide\u00a0» demeurera dans la liste. Le serveur est nécessaire pour le supprimer définitivement.");
});
