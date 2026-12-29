// Vérifie que l'application apprend le refus d'un texte. Hocuspocus ne l'annonce pas : une mise à jour pourrait changer ce message.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { Server } from "@hocuspocus/server";
import * as Y from "yjs";
import { ecouterRefus } from "../src/renderer/refus.js";

const PORT = 4373;
const serveur = new Server({
  port: PORT,
  address: "127.0.0.1",
  quiet: true,
  async onAuthenticate({ token, connectionConfig }) {
    connectionConfig.readOnly = token === "lecture";
  },
});
before(() => serveur.listen());
after(() => serveur.destroy());

// Se connecte avec le texte déjà présent dans le document. Retourne le nombre de refus.
async function connecter(t, droit, document) {
  let refus = 0;
  const connexion = new HocuspocusProvider({ url: `ws://127.0.0.1:${PORT}`, name: "note", document, token: droit });
  t.after(() => connexion.destroy());
  ecouterRefus(connexion, () => { refus += 1; });
  await new Promise((recu) => connexion.on("synced", recu));
  await attendre(200);
  return refus;
}

test("seul un texte absent du serveur est refusé à un lecteur", { timeout: 10_000 }, async (t) => {
  const auteur = new Y.Doc();
  assert.equal(await connecter(t, "modification", auteur), 0);
  auteur.getText("contenu").insert(0, "Un. Deux. Trois.");
  await attendre(200);

  const enRetard = new Y.Doc();
  Y.applyUpdate(enRetard, Y.encodeStateAsUpdate(auteur));
  const horsLigne = new Y.Doc();
  Y.applyUpdate(horsLigne, Y.encodeStateAsUpdate(auteur));
  const efface = new Y.Doc();
  Y.applyUpdate(efface, Y.encodeStateAsUpdate(auteur));
  auteur.getText("contenu").delete(0, 4);
  auteur.getText("contenu").insert(0, "Début. ");
  await attendre(200);

  assert.equal(await connecter(t, "lecture", new Y.Doc()), 0, "première ouverture");
  assert.equal(await connecter(t, "lecture", enRetard), 0, "copie en retard");
  assert.equal(enRetard.getText("contenu").toString(), "Début. Deux. Trois.");

  horsLigne.getText("contenu").insert(0, "Ajout. ");
  assert.equal(await connecter(t, "lecture", horsLigne), 1, "ajout");
  efface.getText("contenu").delete(4, 6);
  assert.equal(await connecter(t, "lecture", efface), 1, "suppression");
});
