// Vérifie le contenu de la page « Notifications ».
import { test } from "node:test";
import assert from "node:assert/strict";
import { compterNonLues, decrireNotifications, nommerDate, retenirNotifications } from "../src/shared/notifications-liste.js";

const creerNotification = (id, suite = {}) => ({ id, projet: "guide", note: "p1", genre: "commentaire", date: "2026-12-24T15:00:00.000Z", lue: false, noms: ["Benoît Roy"], texte: "Faut-il\nles exclure?", resolue: false, ...suite });
const LISTE = {
  projets: [{ id: "guide", nom: "Guide de transcription", notes: [{ id: "p1", nom: "Guide de transcription" }, { id: "p2", nom: "rencontres/Protocole" }] }],
  mandats: [{ id: "m1", nom: "Histoire orale", notes: [{ id: "m1n", nom: "Histoire orale" }] }],
  espaceEquipe: { id: "equipe", sorte: "equipe", nom: "Équipe", notes: [{ id: "e1", nom: "Équipe" }, { id: "e2", nom: "Rencontre de groupe" }] },
  notifications: [
    creerNotification("a", { citation: "## Portée\n**de 30** à [90](x.md) minutes" }),
    creerNotification("b", { note: "p2", genre: "reponse", noms: ["Chloé Gagnon", "Benoît Roy"], texte: "Oui.", lue: true }),
    creerNotification("c", { projet: "m1", note: "m1n", genre: "adresse", lue: true }),
    creerNotification("d", { note: "supprimée" }),
  ],
};

test("chaque notification a sa provenance, son extrait et l'adresse de sa conversation", () => {
  const [a, b, c, ...reste] = decrireNotifications(LISTE);
  assert.equal(reste.length, 0, "une note absente de la liste n'est pas affichée");
  assert.deepEqual([a.provenance, b.provenance, c.provenance], ["Guide de transcription", "Guide de transcription / Protocole", "Histoire orale"]);
  assert.equal(a.extrait, "«\u00a0Portée de 30 à 90 minutes\u00a0»\u00a0: Faut-il les exclure?");
  assert.deepEqual([a.adresse, b.adresse], ["projet.html?id=guide&commentaire=a", "projet.html?id=guide&note=p2&commentaire=b"]);
  assert.deepEqual([a.type, b.type, c.type], ["Commentaire", "Réponse", "Pour vous"]);
  assert.deepEqual(decrireNotifications(undefined), []);
});

test("une note du groupe est nommée sans son espace", () => {
  const [seule] = decrireNotifications({ ...LISTE, notifications: [creerNotification("e", { projet: "equipe", note: "e2" })] });
  assert.equal(seule.provenance, "Rencontre de groupe");
});

test("une note qu'un membre lit seulement, ou celle de l'appareil de son auteur, est nommée par son titre", () => {
  const espacesVisibles = [{ id: "v1", sorte: "visibles", nom: "Notes visibles", notes: [{ id: "copie", nom: "Idées/Carte sonore", niveau: "note" }] }];
  const [copie, originale] = decrireNotifications({ ...LISTE, espacesVisibles, notifications: [creerNotification("f", { projet: "v1", note: "copie" }), creerNotification("g", { projet: "Hors projets", note: "source", nomNote: "Idées/Carte sonore" })] });
  for (const { provenance, origine } of [copie, originale]) assert.deepEqual([provenance, origine], ["Carte sonore", "Idées"]);
  assert.deepEqual([copie.adresse, originale.adresse], ["projet.html?id=v1&note=copie&commentaire=f", "projet.html?id=Hors%20projets&note=source&commentaire=g"]);
});

test("les portées et les filtres réduisent la liste", () => {
  const notifications = decrireNotifications(LISTE);
  const retenir = (portee, filtre = "") => retenirNotifications(notifications, { portee, filtre }).map(({ id }) => id).join("");
  assert.deepEqual([retenir("toutes"), retenir("non-lues"), retenir("lues")], ["abc", "a", "bc"]);
  assert.equal(retenir("toutes", "personne:chloé"), "b");
  assert.equal(retenir("toutes", "type:Réponse"), "b");
  assert.equal(retenir("toutes", 'projet:"Guide de transcription" exclure'), "a");
  assert.equal(retenir("toutes", "protocole"), "b");
  assert.equal(compterNonLues(LISTE.notifications), 2);
  assert.equal(compterNonLues(undefined), 0);
});

test("la date d'aujourd'hui est une heure", () => {
  const maintenant = new Date(2026, 11, 25, 15);
  assert.equal(nommerDate(new Date(2026, 11, 25, 11, 2), maintenant), "11 h 02");
  assert.equal(nommerDate(new Date(2026, 11, 24, 11, 2), maintenant), "hier");
  assert.equal(nommerDate(new Date(2026, 11, 18, 11, 2), maintenant), "18 déc. 2026");
});

test("un changement de responsable ouvre les accès du projet, et un accès retiré n'a pas de lien", () => {
  const acces = { note: undefined, texte: undefined, noms: ["Alice Martin"], nom: "Ancien titre", sorte: "projet", responsable: "Alice Martin" };
  const [change, retrait] = decrireNotifications({ ...LISTE, notifications: [creerNotification("a", { ...acces, genre: "responsable" }), creerNotification("b", { ...acces, genre: "retrait", projet: null })] });
  assert.deepEqual([change.provenance, change.type, change.adresse], ["Guide de transcription", "Changement de responsable", "projet.html?id=guide&reglages=oui"]);
  assert.equal(change.extrait, "Alice Martin est maintenant responsable du projet.");
  assert.deepEqual([retrait.provenance, retrait.type, retrait.adresse, retrait.espace], ["Ancien titre", "Accès retiré", undefined, undefined]);
  assert.equal(retrait.extrait, "L'accès au projet a été retiré par Alice Martin.");
});

test("un projet ou un mandat supprimé est annoncé sans lien", () => {
  const [projet, mandat] = decrireNotifications({ notifications: ["projet", "mandat"].map((sorte) => creerNotification(sorte, { projet: null, note: undefined, texte: undefined, genre: "suppression", nom: "Atlas", sorte, noms: [sorte === "projet" ? "Alice Martin" : null] })) });
  assert.deepEqual([projet.provenance, projet.type, projet.extrait, projet.adresse], ["Atlas", "Suppression", "Le projet a été supprimé par Alice Martin.", undefined]);
  assert.equal(mandat.extrait, "Le mandat a été supprimé par un ancien membre.");
});

test("un projet restauré est annoncé avec un lien vers le projet", () => {
  const [restaure] = decrireNotifications({ ...LISTE, notifications: [creerNotification("a", { note: undefined, texte: undefined, genre: "restauration", nom: "Guide", sorte: "projet", noms: ["Alice Martin"] })] });
  assert.deepEqual([restaure.type, restaure.extrait, restaure.adresse], ["Accès rétabli", "Le projet a été restauré par Alice Martin.", "projet.html?id=guide"]);
});
