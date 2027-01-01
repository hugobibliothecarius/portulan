// Vérifie l'adresse que Tailscale donne au serveur d'un groupe hébergé dans l'application, avec les réponses d'un Tailscale imité.
import { test } from "node:test";
import assert from "node:assert/strict";
import { choisirPortAdresse, listerPortsRelies, trouverLiaison } from "../src/server/tailscale.js";
import { trouverSorte } from "../src/shared/lien-invitation.js";

const NOM = "bureau.exemple.ts.net";
// liaisons : { port externe: port du serveur }. publics : ports externes accessibles par Internet.
const decrire = (liaisons, publics = []) => JSON.stringify({
  TCP: Object.fromEntries(Object.keys(liaisons).map((externe) => [externe, { HTTPS: true }])),
  Web: Object.fromEntries(Object.entries(liaisons).map(([externe, port]) => [`${NOM}:${externe}`, { Handlers: { "/": { Proxy: `http://127.0.0.1:${port}` } } }])),
  AllowFunnel: Object.fromEntries(publics.map((externe) => [`${NOM}:${externe}`, true])),
});

test("l'adresse du serveur est privée ou publique, selon ce que Tailscale répond", () => {
  assert.equal(trouverLiaison("{}", NOM, 43210), undefined);
  assert.equal(trouverLiaison("null", NOM, 43210), undefined);
  assert.deepEqual(trouverLiaison(decrire({ 443: 43210 }), NOM, 43210), { externe: 443, adresse: `wss://${NOM}`, estPublique: false });
  assert.deepEqual(trouverLiaison(decrire({ 443: 43210, 8443: 43211 }, [8443]), NOM, 43211), { externe: 8443, adresse: `wss://${NOM}:8443`, estPublique: true }, "un deuxième groupe a son propre port");
  assert.equal(trouverLiaison(decrire({ 443: 43210, 8443: 43211 }, [8443]), NOM, 43210).estPublique, false, "l'adresse publique d'un groupe ne change pas celle de l'autre");
});

test("une adresse qu'un autre programme emploie aussi n'est ni reprise ni rendue publique", () => {
  const partagee = JSON.parse(decrire({ 443: 43210 }));
  partagee.Web[`${NOM}:443`].Handlers["/autre"] = { Path: "/srv/autre" };
  assert.equal(trouverLiaison(JSON.stringify(partagee), NOM, 43210), undefined);
  assert.equal(choisirPortAdresse(JSON.stringify(partagee)), 8443);
});

test("le premier port libre est choisi parmi les trois que Tailscale accepte pour une adresse publique", () => {
  assert.equal(choisirPortAdresse("null"), 443);
  assert.equal(choisirPortAdresse(decrire({ 443: 1, 8443: 2 })), 10_000);
  assert.equal(choisirPortAdresse(decrire({ 443: 1, 8443: 2, 10000: 3 })), undefined);
});

test("les ports où mène une adresse sont connus, pour qu'un nouveau groupe n'en reçoive aucun", () => {
  assert.deepEqual(listerPortsRelies(decrire({ 443: 43210, 8443: 43211 })), [43210, 43211]);
  assert.deepEqual(listerPortsRelies('{"Web":{"a.ts.net:443":{"Handlers":{"/":{"Path":"/srv"},"/b":{"Proxy":"http://localhost:8080"}}}}}'), [8080]);
  assert.deepEqual(listerPortsRelies("null"), []);
});

test("la sorte d'adresse affichée est celle du serveur, et une adresse publique est toujours annoncée", () => {
  const privee = { etat: "connecte", adresse: `wss://${NOM}`, estPublique: false };
  const connecte = { etat: "connecte" };
  assert.equal(trouverSorte("", connecte), "aucune");
  assert.equal(trouverSorte("", { etat: "absent" }), "aucune");
  assert.equal(trouverSorte("", privee), "privee", "reliée, mais pas encore inscrite dans le groupe");
  assert.equal(trouverSorte(`wss://${NOM}`, privee), "privee");
  assert.equal(trouverSorte(`wss://${NOM}`, { ...privee, estPublique: true }), "publique");
  assert.equal(trouverSorte("wss://groupe.exemple.org", { ...privee, estPublique: true }), "publique", "le serveur est accessible par Internet, même si les liens ont une autre adresse");
  assert.equal(trouverSorte("wss://groupe.exemple.org", privee), "autre");
  assert.equal(trouverSorte("wss://groupe.exemple.org", { etat: "absent" }), "autre");
  assert.equal(trouverSorte(`wss://${NOM}`, { etat: "deconnecte" }), "inconnue");
});
