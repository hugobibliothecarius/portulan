// Vérifie le choix des notes synchronisées, quand la personne accepte le partage d'un espace.
import { test } from "node:test";
import assert from "node:assert/strict";
import { ajouterEspaces } from "../src/shared/choix-synchronisation.js";

test("un espace partagé est synchronisé au complet, et les autres choix demeurent", () => {
  assert.deepEqual(ajouterEspaces({ idees: ["a"], contacts: true }, ["journal", "idees"]), { idees: true, contacts: true, journal: true });
  assert.deepEqual(ajouterEspaces(null, ["ressources"]), { ressources: true }); // aucun choix confirmé
  assert.equal(ajouterEspaces({ journal: true }, ["journal"]), undefined);
  assert.equal(ajouterEspaces({}, ["projets"]), undefined); // déjà sur le serveur
  assert.deepEqual(ajouterEspaces({}, ["espace-0a1b2c3d"]), { "espace-0a1b2c3d": true }); // ajouté par le groupe
});
