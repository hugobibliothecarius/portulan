// Vérifie qu'une note se reconnecte peu après le retour du serveur, même après une longue coupure.
import { test } from "node:test";
import assert from "node:assert/strict";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { Server } from "@hocuspocus/server";
import * as Y from "yjs";
import { DELAI_REPRISE } from "../src/renderer/reprise.js";

const PORT = 4374;

test("le texte écrit pendant une coupure est envoyé au retour du serveur, sans geste", { timeout: 40_000 }, async (t) => {
  const document = new Y.Doc();
  document.getText("contenu").insert(0, "Hors ligne");
  let tentatives = 0;
  const connexion = new HocuspocusProvider({ url: `ws://127.0.0.1:${PORT}`, name: "note", document, token: "jeton", maxDelay: DELAI_REPRISE });
  t.after(() => connexion.destroy());
  connexion.on("disconnect", () => { tentatives += 1; });
  await attendre(16_000); // sans réglage, l'attente entre deux tentatives peut alors dépasser 10 secondes
  assert.ok(tentatives >= 5, `${tentatives} tentatives`);

  const serveur = new Server({ port: PORT, address: "127.0.0.1", quiet: true });
  await serveur.listen();
  t.after(() => serveur.destroy());
  const debut = Date.now();
  await new Promise((recu) => connexion.on("synced", recu));
  assert.ok(Date.now() - debut < DELAI_REPRISE + 1_000);
  await attendre(200);
  assert.equal(serveur.hocuspocus.documents.get("note").getText("contenu").toString(), "Hors ligne");
});
