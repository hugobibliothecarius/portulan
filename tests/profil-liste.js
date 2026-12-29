// Vérifie les projets et les mandats affichés dans le profil d'un membre.
import { test } from "node:test";
import assert from "node:assert/strict";
import { listerParticipations } from "../src/renderer/profil-liste.js";

const membres = (...ids) => ids.map((id) => ({ id, nom: id, droit: "modification" }));
const projet = (nom, responsable, participants, suivi = {}, droit = "modification") => ({ id: nom, nom, responsable, membres: membres(...participants), suivi, droit });

test("le profil montre les projets et les mandats actifs du membre, avec son rôle, même ceux que la personne ne peut pas ouvrir", () => {
  const liste = {
    projets: [projet("Guide", "alice", ["alice", "benoit"], { etat: "En cours" }), projet("Budget", "alice", ["alice"]), projet("Cartes", "benoit", ["benoit"], { etat: "Terminé" })],
    autres: [projet("Balado", "benoit", ["benoit"], { etat: "En cours", echeance: "2026-01-01" }, null)],
    mandats: [projet("Prêt", "benoit", ["benoit"], { etat: "Inactif" })],
    autresMandats: [projet("Formation", "benoit", ["benoit"], {}, null)],
  };
  const { projets, mandats } = listerParticipations(liste, { id: "benoit", nom: "benoit" }, "2026-12-25");
  assert.deepEqual(projets.map(({ projet: { nom }, role, etat }) => [nom, role, etat]), [["Balado", "Responsable", "En retard"], ["Guide", "Participant", "En cours"]]);
  assert.deepEqual(mandats.map(({ projet: { nom }, role, etat }) => [nom, role, etat]), [["Formation", "Responsable", "Actif"]]);
  const dater = (date) => ({ modification: { date } });
  const recents = listerParticipations({
    projets: [{ ...projet("Ancien", "benoit", ["benoit"]), notes: [dater("2026-01-01")] }, { ...projet("Relu", "benoit", ["benoit"]), notes: [dater("2026-02-01"), dater("2026-06-01")] }],
    autres: [projet("Sans date B", "benoit", ["benoit"], {}, null), projet("Sans date A", "benoit", ["benoit"], {}, null), { ...projet("Fermé", "benoit", ["benoit"], {}, null), ...dater("2026-03-01") }],
  }, { id: "benoit", nom: "benoit" }, "2026-12-25");
  assert.deepEqual(recents.projets.map(({ projet: { nom } }) => nom), ["Relu", "Fermé", "Ancien", "Sans date A", "Sans date B"], "du plus récent au moins récent");
  assert.deepEqual(listerParticipations({}, { id: "zoe", nom: "Zoé" }, "2026-12-25"), { projets: [], mandats: [] });
});
