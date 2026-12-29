// Vérifie que l'arrêt et le retour du serveur sont annoncés sans que la page demande quoi que ce soit.
import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as attendre } from "node:timers/promises";
import { estJoignable } from "../src/shared/projets.js";
import { creerVeille } from "../src/main/veille.js";

const DELAI = 50;

// Démarre un serveur HTTP qui donne toujours le même code. Un port 0 en choisit un libre.
async function demarrer(code, port = 0) {
  const serveur = createServer((_, reponse) => reponse.writeHead(code).end());
  serveur.listen(port, "127.0.0.1");
  await once(serveur, "listening");
  return serveur;
}
async function arreter(serveur) {
  serveur.closeAllConnections();
  serveur.close();
  await once(serveur, "close");
}

test("l'arrêt et le retour du serveur sont annoncés une seule fois chacun", async (t) => {
  let serveur = await demarrer(200);
  const { port } = serveur.address();
  const annonces = [];
  const veille = creerVeille({ serveur: `ws://127.0.0.1:${port}`, delai: DELAI, surChangement: (joignable) => annonces.push(joignable) });
  t.after(() => veille.arreter());
  assert.equal(veille.lire(), undefined);
  await attendre(4 * DELAI);
  assert.deepEqual(annonces, [true]);

  await arreter(serveur);
  await attendre(6 * DELAI);
  assert.deepEqual(annonces, [true, false]);
  assert.equal(veille.lire(), false);

  serveur = await demarrer(200, port);
  t.after(() => arreter(serveur));
  await attendre(6 * DELAI);
  assert.deepEqual(annonces, [true, false, true]);
});

test("une vérification demandée n'attend pas la suivante", async (t) => {
  const serveur = await demarrer(200);
  const veille = creerVeille({ serveur: `ws://127.0.0.1:${serveur.address().port}`, delai: 60_000, surChangement() {} });
  t.after(() => veille.arreter());
  await veille.verifier();
  assert.equal(veille.lire(), true);
  await arreter(serveur);
  await veille.verifier();
  assert.equal(veille.lire(), false);
});

// Un relais répond 502 quand le serveur est arrêté derrière lui. Toute autre réponse vient du serveur.
for (const [code, attendu] of [[200, true], [401, true], [500, true], [502, false], [503, false], [504, false]]) {
  test(`réponse ${code} : serveur ${attendu ? "joignable" : "non joignable"}`, async (t) => {
    const serveur = await demarrer(code);
    t.after(() => arreter(serveur));
    assert.equal(await estJoignable(`ws://127.0.0.1:${serveur.address().port}`), attendu);
  });
}
