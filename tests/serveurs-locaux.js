// Vérifie les serveurs des groupes créés sur l'appareil : leur port, leur départ, leur reprise et leur arrêt.
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter, once } from "node:events";
import { createServer } from "node:net";
import { setTimeout as attendre } from "node:timers/promises";
import { choisirPort, nommerAdresse, ouvrirServeursLocaux } from "../src/main/serveurs-locaux.js";

function simuler() {
  const lances = [];
  const lancer = ({ id, port }) => {
    const processus = Object.assign(new EventEmitter(), { id, port, messages: [], postMessage(message) { processus.messages.push(message); setImmediate(() => processus.emit("exit", 0)); }, kill() {} });
    lances.push(processus);
    return processus;
  };
  return { lances, serveurs: ouvrirServeursLocaux({ lancer, reprise: 5 }) };
}

test("un port déjà pris par un autre groupe ou un autre programme n'est pas choisi", async (t) => {
  const premier = await choisirPort([]);
  const occupant = createServer().listen(premier, "127.0.0.1");
  await once(occupant, "listening");
  t.after(() => occupant.close());
  const deuxieme = await choisirPort([]);
  assert.ok(deuxieme > premier);
  assert.ok(await choisirPort([nommerAdresse(deuxieme)]) > deuxieme);
});

test("un serveur arrêté seul est relancé au même port, et un serveur arrêté par l'application ne l'est pas", async () => {
  const { lances, serveurs } = simuler();
  const depart = serveurs.demarrer({ id: "a", port: 1 });
  lances[0].emit("message", "pret");
  assert.equal(await depart, true);
  lances[0].emit("exit", 1);
  await attendre(20);
  assert.deepEqual(lances.map(({ port }) => port), [1, 1]);
  await serveurs.arreter("a");
  assert.deepEqual(lances[1].messages, ["arreter"]);
  await attendre(20);
  assert.equal(lances.length, 2);
  assert.ok(serveurs.estVide());
});

test("à l'annonce de l'arrêt de Windows, chaque serveur écrit sans s'arrêter", () => {
  const lances = [];
  const serveurs = ouvrirServeursLocaux({ lancer: ({ id }) => {
    const processus = Object.assign(new EventEmitter(), { id, messages: [], postMessage: (message) => processus.messages.push(message), kill() {} });
    lances.push(processus);
    return processus;
  } });
  serveurs.demarrer({ id: "a", port: 1 });
  serveurs.demarrer({ id: "b", port: 2 });
  serveurs.ecrire();
  assert.deepEqual(lances.map(({ messages }) => messages), [["ecrire"], ["ecrire"]]);
  assert.equal(serveurs.estVide(), false);
});

test("un serveur qui ne démarre pas l'annonce, et la fermeture arrête tous les serveurs", async () => {
  const { lances, serveurs } = simuler();
  const depart = serveurs.demarrer({ id: "a", port: 1 });
  lances[0].emit("exit", 1);
  assert.equal(await depart, false);
  serveurs.demarrer({ id: "b", port: 2 });
  await serveurs.fermer();
  await attendre(20);
  assert.ok(serveurs.estVide());
  assert.ok(lances.length <= 2, "aucun serveur n'est relancé après la fermeture");
});
