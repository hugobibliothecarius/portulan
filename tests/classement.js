// Vérifie les mentions d'une note de projet par les notes hors projet.
import { test } from "node:test";
import assert from "node:assert/strict";
import { listerMentionsEspace } from "../src/main/classement.js";
import { decrireEspace, estPageLocale } from "../src/shared/espace.js";

const TEXTES = {
  1: "Voir le [balado](../../balado/Balado.md).",
  2: "Sans lien.",
  4: "Sans lien.",
  5: "Atelier sur le [plan](../../balado/Plan.md).",
  3: "Suite du [scénario](../../balado/Sc%C3%A9nario.md).",
};
const ESPACE = decrireEspace("Alice Martin", [
  { id: "1", nom: "Journal/Comité", type: "rencontre", date: "2026-12-18", projets: ["balado"] },
  { id: "2", nom: "Journal/2026-12-20", type: "", date: "2026-12-20", projets: ["Balado", "Guide"] },
  { id: "3", nom: "Journal/Pistes", type: "", date: "2026-12-21", projets: [] },
  { id: "4", nom: "Mandats/Archives sonores", type: "mandat", date: "2026-01-10", projets: ["Balado"] },
  { id: "5", nom: "Mandats/Formation", type: "mandat", date: "2026-01-12", projets: ["Balado"] },
]);
const lister = (cible, nomProjet) => listerMentionsEspace(ESPACE, cible, nomProjet, (id) => TEXTES[id]);

test("une note de projet est mentionnée par un lien ou par la propriété « projet », une seule fois par note", () => {
  const mentions = lister({ projet: "balado", id: "p", nom: "Balado" }, "Balado");
  assert.deepEqual(mentions.map(({ id, date }) => [id, date]), [["1", "2026-12-18"], ["2", "2026-12-20"]]);
  assert.deepEqual(mentions[0].passages.map(({ titre }) => titre), ["balado"]);
  assert.deepEqual(mentions[1].passages, []);
});

test("une mention de Journal donne le type et la date de la note, et celle d'une autre sorte n'en a pas", () => {
  assert.deepEqual(lister({ projet: "balado", id: "p", nom: "Balado" }, "Balado").map(({ nature }) => nature), ["Rencontre, 18 déc. 2026", "Journal, 20 déc. 2026"]);
  assert.deepEqual(lister({ projet: "balado", id: "s", nom: "Scénario" }).map(({ nature }) => nature), ["Note simple, 21 déc. 2026"]);
  assert.deepEqual(lister({ projet: "balado", id: "l", nom: "Plan" }).map(({ nature }) => nature), [undefined]);
});

test("une autre note du projet est mentionnée par un lien seulement", () => {
  assert.deepEqual(lister({ projet: "balado", id: "s", nom: "Scénario" }).map(({ id }) => id), ["3"]);
});

test("un mandat est mentionné par un lien de son texte, et non par les projets qu'il classe", () => {
  assert.deepEqual(lister({ projet: "balado", id: "l", nom: "Plan" }).map(({ id, projet }) => [id, projet.nom]), [["5", "Mandats"]]);
});

test("les pages « Journal », « Mandats » et « Contacts » et leurs notes n'emploient pas le serveur", () => {
  const lire = (adresse) => estPageLocale(new URL(`file:///application/${adresse}`));
  assert.deepEqual(["journal.html", "mandats.html", "contacts.html", "projet.html?id=Hors%20projets&note=1", "projet.html?id=balado", "accueil.html"].map(lire), [true, true, true, true, false, false]);
});

test("une rencontre qui nomme un contact est dans la section « Journal » de sa fiche, et non dans ses mentions", () => {
  const espace = decrireEspace("Alice Martin", [
    { id: "1", nom: "Journal/Comité", type: "rencontre", date: "2026-12-18", projets: [], participants: ["Jeanne Côté"] },
    { id: "2", nom: "Journal/Pistes", type: "", date: "2026-12-21", projets: [] },
    { id: "3", nom: "Contacts/Jeanne Côté", type: "contact", date: "2026-12-01", projets: [] },
  ]);
  const mentions = listerMentionsEspace(espace, { projet: espace.id, id: "3", nom: "Contacts/Jeanne Côté" }, undefined, () => "Appeler [[Jeanne Côté]].");
  assert.deepEqual(mentions.map(({ id }) => id), ["2"]);
});
