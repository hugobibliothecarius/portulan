// Vérifie le choix des notes synchronisées, quand la personne accepte le partage d'un domaine.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ajouterDomaines } from "../src/shared/choix-synchronisation.js";

test("un domaine partagé est synchronisé au complet, et les autres choix demeurent", () => {
  assert.deepEqual(ajouterDomaines({ idees: ["a"], contacts: true }, ["journal", "idees"]), { idees: true, contacts: true, journal: true });
  assert.deepEqual(ajouterDomaines(null, ["ressources"]), { ressources: true }); // aucun choix confirmé
  assert.equal(ajouterDomaines({ journal: true }, ["journal"]), undefined);
  assert.equal(ajouterDomaines({}, ["projets"]), undefined); // déjà sur le serveur
});
