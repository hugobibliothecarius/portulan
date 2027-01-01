// Vérifie les étapes de l'installation sans terminal, avec une fenêtre et un Tailscale imités. La vraie fenêtre est essayée dans executable.js, sous Windows.
import { test } from "node:test";
import assert from "node:assert/strict";
import { decrireAccueil, guider } from "../src/server/fenetre.js";
import { lireLiaison, lireNom } from "../src/server/tailscale.js";
import { parler } from "../src/shared/langue.js";

const ADRESSE = "https://serveur.exemple.ts.net";
// clics : contenu du champ à chaque clic, ou null si la personne ferme la fenêtre. Retourne les écrans affichés.
async function essayer(clics, actions = {}) {
  const ecrans = [];
  const fenetre = { afficher: (ecran) => ecrans.push(ecran), attendre: () => (clics.length > 0 ? Promise.resolve(clics.shift()) : new Promise(() => {})) };
  await guider(fenetre, {
    installer: async () => {}, aUnGroupe: () => false, trouverAdresse: async () => ADRESSE, relier: async () => {}, creerLien: (serveur) => `lien ${serveur}`, ...actions,
  });
  return ecrans;
}
const lireTitres = (ecrans) => ecrans.map(({ titre }) => titre);

test("un double-clic mène au lien du groupe", async () => {
  const relies = [];
  const ecrans = await essayer([ADRESSE, null], { relier: async (nom) => { relies.push(nom); } });
  assert.deepEqual(lireTitres(ecrans), ["Installation du serveur", "Le serveur est installé", "Connexion à Tailscale", "Héberger un groupe"]);
  assert.equal(ecrans[1].champ.valeur, ADRESSE);
  assert.match(ecrans[1].note, /visible publiquement/);
  assert.equal(ecrans[3].champ.valeur, "lien wss://serveur.exemple.ts.net");
  assert.deepEqual(relies, ["serveur.exemple.ts.net"]);
});

test("sans Tailscale, une autre adresse est acceptée et rien n'est relié", async () => {
  const ecrans = await essayer(["", "https://groupe.exemple.org", null], { trouverAdresse: async () => null, relier: () => assert.fail() });
  assert.equal(ecrans[1].erreur, undefined);
  assert.match(ecrans[2].erreur, /n'est pas celle d'un serveur/);
  assert.equal(ecrans.at(-1).champ.valeur, "lien wss://groupe.exemple.org");
});

test("un échec est affiché, et l'adresse écrite demeure", async () => {
  const [, ecran] = await essayer([null], { installer: async () => { throw new Error("Un autre serveur répond"); } });
  assert.deepEqual([ecran.titre, ecran.texte, ecran.principal], ["Le serveur n'est pas installé", "Un autre serveur répond", undefined]);
  const ecrans = await essayer([ADRESSE, null], { relier: async () => { throw new Error("Occupé"); } });
  assert.deepEqual([ecrans.at(-1).erreur, ecrans.at(-1).champ.valeur], ["Occupé", ADRESSE]);
});

test("la fermeture de la fenêtre arrête l'attente de Tailscale", async () => {
  const relier = (_, activer, signal) => new Promise((_resoudre, rejeter) => {
    signal.addEventListener("abort", () => rejeter(new DOMException("", "AbortError")));
    activer("https://login.tailscale.com/f/serve?node=n1");
  });
  const ecrans = await essayer([ADRESSE, null], { relier, creerLien: () => assert.fail() });
  assert.deepEqual([ecrans.at(-1).titre, ecrans.at(-1).lien.adresse], ["Activer le protocole HTTPS", "https://login.tailscale.com/f/serve?node=n1"]);
});

test("un groupe existant ne reçoit aucun nouveau lien", async () => {
  const ecrans = await essayer([null], { aUnGroupe: () => true, installer: undefined });
  assert.equal(ecrans.length, 1);
  assert.equal(ecrans[0].principal, undefined);
  assert.equal(ecrans[0].erreur, undefined);
});

test("le premier écran distingue une installation d'une mise à jour, dans la langue de l'appareil", () => {
  assert.deepEqual(["absent", "ancien", "installe"].map((etat) => decrireAccueil(etat).principal), ["Installer", "Mettre à jour", "Continuer"]);
  assert.equal(parler("en", () => decrireAccueil("absent")).titre, "Install server");
});

test("l'adresse de Tailscale vient d'un appareil connecté, et un autre programme n'est jamais remplacé", () => {
  assert.equal(lireNom('{"BackendState":"Running","Self":{"DNSName":"serveur.exemple.ts.net."}}'), "serveur.exemple.ts.net");
  assert.equal(lireNom('{"BackendState":"NeedsLogin","Self":{"DNSName":""}}'), null);
  const decrire = (port) => JSON.stringify({ TCP: { 443: { HTTPS: true } }, Web: { "serveur.exemple.ts.net:443": { Handlers: { "/": { Proxy: `http://127.0.0.1:${port}` } } } } });
  const lire = (services) => lireLiaison(services, "serveur.exemple.ts.net", 4321);
  assert.deepEqual([lire("{}"), lire("null"), lire(decrire(4321)), lire(decrire(8080)), lire('{"TCP":{"443":{"TCPForward":"127.0.0.1:22"}}}')], ["libre", "libre", "relie", "occupe", "occupe"]);
});
