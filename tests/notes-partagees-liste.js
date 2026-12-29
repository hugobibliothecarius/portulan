// Vérifie la place d'une note personnelle partagée dans les listes : elle y apparaît comme une note de sa sorte, sans le nom de son espace.
import { test } from "node:test";
import assert from "node:assert/strict";
import { employerEquipe, nommerAcces } from "../src/renderer/acces-note.js";
import { NOM_PARTAGEE, offrePartage, offreVisibles, PARTAGEE, reunirAccessibles, reunirNotes } from "../src/shared/espace.js";
import { decrireNotifications } from "../src/shared/notifications-liste.js";
import { listerLiens, reunirRessources } from "../src/shared/ressources-liste.js";

const partagee = (id, nom, plus = {}) => ({
  id: `espace-${id}`, nom: NOM_PARTAGEE, sorte: PARTAGEE, type: "idees", visibilite: "invisible", droit: "modification", responsable: "Alice Martin",
  membres: [{ nom: "Alice Martin", droit: "modification" }, { nom: "Chloé Gagnon", droit: "modification" }], suivi: {}, notes: [{ id, nom, motsCles: [] }], ...plus,
});
const CARTE = partagee("carte", "Idées/Carte sonore");
const LISTE = { moi: "Chloé Gagnon", projets: [], notesPartagees: [CARTE, partagee("charte", "Ressources/Charte", { type: "ressources" })] };

test("une note partagée est parmi celles de sa sorte, avec son responsable et sans niveau", () => {
  const notes = reunirNotes("Idées", { notes: [] }, LISTE);
  assert.deepEqual(notes.map(({ id, projet, responsables, niveau }) => [id, projet, responsables, niveau]), [["carte", "espace-carte", ["Alice Martin"], undefined]]);
  assert.equal(reunirAccessibles(LISTE).length, 2);
});

test("un serveur plus ancien n'offre pas ce partage", () => {
  assert.deepEqual([offrePartage(LISTE), offrePartage({ projets: [] }), offrePartage(undefined)], [true, false, false]);
});

test("son accès vient de ses participants, puis de la politique de partage", () => {
  const membres = CARTE.membres;
  employerEquipe({ membres: [...membres, { nom: "Benoît Roy", droit: "modification" }] });
  assert.equal(nommerAcces(CARTE, "carte"), "Partagé");
  assert.equal(nommerAcces({ ...CARTE, membres: membres.slice(0, 1) }, "carte"), "", "tous les participants sont retirés");
  assert.equal(nommerAcces({ ...CARTE, membres: membres.slice(0, 1), visibilite: "titre" }, "carte"), "Partagé, métadonnées seulement");
  employerEquipe(undefined);
});

test("ses ressources ont le titre de la note, sans le nom de son espace", () => {
  const texte = "## Ressources\n\n- [Plan](https://exemple.org/plan.pdf)\n";
  const liens = listerLiens(LISTE.notesPartagees, [], (id) => (id === "carte" ? texte : ""), () => "");
  const ressources = reunirRessources(LISTE.notesPartagees, [], liens);
  assert.deepEqual(ressources.find(({ titre }) => titre === "Plan")?.associations.map(({ nom }) => nom), ["Carte sonore"]);
  assert.ok(ressources.some(({ titre }) => titre === "Charte"), "une ressource partagée est dans la liste");
  assert.ok(!JSON.stringify(ressources.map(({ titre, associations }) => [titre, associations])).includes(NOM_PARTAGEE));
});

test("une notification donne le titre de la note, et son domaine comme origine", () => {
  const [notification] = decrireNotifications({ ...LISTE, notifications: [{ id: "a", projet: "espace-carte", note: "carte", genre: "commentaire", date: "2026-12-24T15:00:00.000Z", lue: false, noms: ["Alice Martin"], texte: "Oui." }] });
  assert.deepEqual([notification.provenance, notification.origine], ["Carte sonore", "Idées"]);
});

test("« Toutes » est offerte seulement si le propriétaire a activé le partage des notes de ce type", () => {
  const liste = { espacesVisibles: [], equipe: { visibilite: { journal: "invisible", idees: "titre", ressources: "note" } } };
  assert.deepEqual(["journal", "contacts", "idees", "ressources"].map((type) => offreVisibles(liste, type)), [false, false, true, true]);
  assert.deepEqual([undefined, null, {}, { espacesVisibles: [] }].map((autre) => offreVisibles(autre, "idees")), [false, false, false, false], "hors ligne sans liste, ou serveur plus ancien");
});
