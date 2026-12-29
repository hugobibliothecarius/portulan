// Vérifie les règles des notifications.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aviser, aviserAcces, aviserProjet, deplacerNotifications, listerAvisees, nettoyerNotifications, presenterNotifications, reglerNotifications } from "../src/server/notifications.js";

const commentaire = (personne, heure, suite) => ({ id: `${personne}-${heure}`, personne, date: `2026-12-22T${heure}:00:00.000Z`, texte: `Texte de ${personne}`, ...suite });
const conversation = (...commentaires) => ({ id: "c1", personne: commentaires[0].personne, resolution: null, commentaires });
const nommer = (personne) => ({ alice: "Alice", benoit: "Benoît", chloe: "Chloé" })[personne] ?? null;
const tous = ["alice", "benoit", "chloe"];

// Avise les participants de chaque commentaire, l'un après l'autre.
function suivre(...commentaires) {
  const notifications = {};
  commentaires.forEach(({ personne }, rang) => {
    const actuelle = conversation(...commentaires.slice(0, rang + 1));
    aviser(notifications, listerAvisees(actuelle, tous, personne), "n1", actuelle);
  });
  return notifications;
}
const lireGenre = (notifications, personne) => notifications[personne]?.c1?.genre;

test("tous les participants sont avisés, sauf l'auteur", () => {
  const notifications = suivre(commentaire("alice", 10));
  assert.deepEqual(tous.map((personne) => lireGenre(notifications, personne)), [undefined, "commentaire", "commentaire"]);
  assert.deepEqual(listerAvisees(conversation(commentaire("dominique", 9), { id: "x", supprime: true }), ["alice"], "alice"), ["dominique"], "sans être participante, elle a écrit dans la conversation");
});

test("une conversation donne une seule notification, avec le dernier commentaire", () => {
  const notifications = suivre(commentaire("alice", 10), commentaire("benoit", 11));
  assert.deepEqual(notifications.chloe, { c1: { note: "n1", date: "2026-12-22T11:00:00.000Z", genre: "reponse", lue: false } });
});

test("un commentaire adressé à la personne le reste jusqu'à sa lecture", () => {
  const debut = [commentaire("alice", 10, { destinataires: ["benoit"] }), commentaire("chloe", 11)];
  const notifications = suivre(...debut);
  assert.deepEqual(tous.map((personne) => lireGenre(notifications, personne)), ["reponse", "adresse", "commentaire"]);
  reglerNotifications(notifications, "benoit", { action: "lire", note: "n1", date: debut[1].date });
  const suite = conversation(...debut, commentaire("alice", 12));
  aviser(notifications, ["benoit"], "n1", suite);
  assert.deepEqual([notifications.benoit.c1.genre, notifications.benoit.c1.lue], ["reponse", false]);
});

test("une notification est lue, puis non lue", () => {
  const notifications = suivre(commentaire("alice", 10));
  const { date } = notifications.benoit.c1;
  const regler = (action, vue = date) => reglerNotifications(notifications, "benoit", { action, conversations: [{ id: "c1", date: vue }, { id: "inconnue", date }] });
  assert.deepEqual([regler("lire"), notifications.benoit.c1.lue], [true, true]);
  assert.equal(regler("lire"), false, "rien ne change");
  assert.equal(notifications.chloe.c1.lue, false, "celles des autres ne changent pas");
  assert.deepEqual([regler("non-lue"), notifications.benoit.c1.lue], [true, false]);
  assert.equal(regler("lire", "2026-12-22T09:00:00.000Z"), false, "le nouveau commentaire n'est pas encore affiché");
  for (const demande of [{}, { action: "lire" }, { action: "constructor", note: "n1", date }, { action: "lire", conversations: ["c1"] }, { action: "lire", conversations: [null] }, { action: "lire", note: "n1" }]) {
    assert.equal(reglerNotifications(notifications, "benoit", demande), undefined);
  }
});

test("un nouveau commentaire rend non lue une notification lue", () => {
  const premier = commentaire("alice", 10);
  const notifications = suivre(premier);
  reglerNotifications(notifications, "benoit", { action: "lire", note: "n1", date: premier.date });
  aviser(notifications, ["benoit"], "n1", conversation(premier, commentaire("chloe", 11)));
  assert.equal(notifications.benoit.c1.lue, false);
});

test("la liste montre des noms et le dernier commentaire des autres, seulement dans les notes accessibles", () => {
  const commentaires = [commentaire("alice", 10, { texte: "a".repeat(400) }), commentaire("benoit", 11), commentaire("chloe", 12)];
  const notifications = suivre(...commentaires);
  const presenter = (personne, liste, suite) => presenterNotifications(notifications, personne, () => liste && { projet: "atelier", conversations: [{ ...conversation(...liste), ...suite }] }, nommer);
  const [vue] = presenter("alice", commentaires, { passage: { debut: "a", fin: "b", citation: "extrait" } });
  assert.deepEqual([vue.noms, vue.texte, vue.projet, vue.note, vue.citation, vue.resolue], [["Chloé", "Benoît"], "Texte de chloe", "atelier", "n1", "extrait", false]);
  assert.doesNotMatch(JSON.stringify(vue.noms), /chloe/);
  const restant = [commentaires[0], commentaires[1], { id: "x", supprime: true }];
  assert.equal(presenter("benoit", restant)[0].texte.length, 300, "le dernier commentaire d'une autre personne");
  assert.deepEqual(presenter("alice", restant.with(1, { id: "y", supprime: true })), [], "il ne reste que les siens");
  assert.deepEqual([presenter("alice", null), presenter("dominique", commentaires)], [[], []]);
});

test("les notifications suivent une fusion, puis sont effacées à la fin de leur délai", () => {
  const premier = commentaire("alice", 10);
  const creer = () => suivre(premier);
  const notifications = creer();
  deplacerNotifications(notifications, "n1", "n2");
  assert.equal(notifications.benoit.c1.note, "n2");
  const nettoyer = (cible, { membres = tous, notes = ["n1", "n2"], jour = "2027-04-01" } = {}) =>
    nettoyerNotifications(cible, { estMembre: (id) => membres.includes(id), estConnue: (note) => notes.includes(note) }, new Date(jour));
  assert.equal(nettoyer(notifications), false, "sans être lue, elle demeure");
  reglerNotifications(notifications, "benoit", { action: "lire", note: "n2", date: premier.date });
  assert.equal(nettoyer(notifications, { jour: "2027-03-01" }), false);
  assert.equal(nettoyer(notifications), true);
  assert.deepEqual([Object.keys(notifications.benoit), Object.keys(notifications.chloe)], [[], ["c1"]]);
  assert.equal(nettoyer(notifications, { membres: ["alice", "benoit"] }), true);
  assert.equal(notifications.chloe, undefined, "membre retiré");
  const autres = creer();
  nettoyer(autres, { notes: [] });
  assert.deepEqual(autres, { benoit: {}, chloe: {} }, "note effacée du serveur");
});

test("un responsable remplacé, puis retiré, est avisé sans avoir accès au projet", () => {
  const notifications = {};
  const projet = { projet: "budget", nom: "Budget", sorte: "projet", par: "alice" };
  const presenter = (personne, acces) => presenterNotifications(notifications, personne, () => null, nommer, () => acces);
  assert.equal(aviserAcces(notifications, { ...projet, date: "2026-12-22T10:00:00.000Z", retires: ["benoit"] }), false, "un participant jamais remplacé n'est pas avisé");
  assert.equal(aviserAcces(notifications, { ...projet, date: "2026-12-22T10:00:00.000Z", ancien: "alice", responsable: "benoit" }), false, "la personne a choisi elle-même son successeur");
  assert.equal(aviserAcces(notifications, { ...projet, date: "2026-12-22T11:00:00.000Z", ancien: "benoit", responsable: "alice" }), true);
  assert.deepEqual(presenter("benoit", true), [{ id: "acces:budget", projet: "budget", genre: "responsable", date: "2026-12-22T11:00:00.000Z", lue: false, noms: ["Alice"], nom: "Budget", sorte: "projet", responsable: "Alice" }]);
  reglerNotifications(notifications, "benoit", { action: "lire", conversations: [{ id: "acces:budget", date: "2026-12-22T11:00:00.000Z" }] });
  assert.equal(notifications.benoit["acces:budget"].lue, true);
  aviserAcces(notifications, { ...projet, date: "2026-12-22T12:00:00.000Z", retires: ["benoit", "chloe"] });
  const [retrait] = presenter("benoit", false);
  assert.deepEqual([retrait.genre, retrait.projet, retrait.nom, retrait.lue], ["retrait", null, "Budget", false]);
  assert.equal(notifications.chloe, undefined);
  aviserAcces(notifications, { ...projet, date: "2026-12-22T13:00:00.000Z", ajoutes: ["benoit"] });
  assert.deepEqual(presenter("benoit", true), [], "elle a de nouveau accès");
});

test("la notification d'un changement d'accès suit son projet", () => {
  const notifications = {};
  aviserAcces(notifications, { projet: "budget", nom: "Budget", sorte: "projet", date: "2026-12-22T10:00:00.000Z", par: "alice", ancien: "benoit", responsable: "alice" });
  const nettoyer = (estProjet) => nettoyerNotifications(notifications, { estMembre: () => true, estConnue: () => false, estProjet }, new Date("2026-12-23"));
  assert.equal(nettoyer(() => true), false);
  assert.equal(nettoyer(() => false), true);
  assert.deepEqual(notifications, { benoit: {} });
});

test("les participants d'un projet supprimé, puis restauré, sont avisés, sauf la personne qui l'a fait", () => {
  const notifications = {};
  const projet = { projet: "budget", nom: "Budget", sorte: "projet", par: "alice" };
  const lireGenres = () => Object.fromEntries(Object.entries(notifications).map(([personne, siennes]) => [personne, siennes["acces:budget"]?.genre]));
  aviserProjet(notifications, "suppression", ["alice", "benoit", "chloe"], { ...projet, date: "2026-12-22T10:00:00.000Z" });
  assert.deepEqual(lireGenres(), { benoit: "suppression", chloe: "suppression" });
  aviserProjet(notifications, "restauration", ["alice"], { ...projet, projet: "autre", date: "2026-12-22T11:00:00.000Z" });
  assert.deepEqual(lireGenres(), { benoit: "suppression", chloe: "suppression" }, "un autre projet n'y change rien");
  aviserProjet(notifications, "restauration", ["alice", "benoit"], { ...projet, date: "2026-12-22T12:00:00.000Z" });
  assert.deepEqual(lireGenres(), { benoit: "restauration", chloe: undefined }, "l'avis de suppression n'est plus vrai");
  assert.equal(notifications.benoit["acces:budget"].lue, false);
});
