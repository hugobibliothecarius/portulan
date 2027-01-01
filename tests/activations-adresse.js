// Vérifie l'activation de l'adresse que Tailscale donne à un serveur : attente, échec, nouvel essai et annulation, avec un Tailscale imité.
import { test } from "node:test";
import assert from "node:assert/strict";
import { creerActivations } from "../src/main/activations-adresse.js";
import { attendreCertificat } from "../src/server/tailscale.js";

const PORT = 43210;
const PRIVEE = { adresse: "wss://bureau.exemple.ts.net", estPublique: false };
// repond : réponses successives du serveur. La dernière est répétée.
function imiter(repond, depart = {}, certifier = async () => {}) {
  const etat = { acces: depart, enregistrees: [], retraits: 0 };
  const activations = creerActivations({
    lire: async () => ({ etat: "connecte", ...etat.acces }),
    donner: async (_, { estPublique }) => { etat.acces = { ...PRIVEE, estPublique }; return PRIVEE.adresse; },
    retirer: async () => { etat.acces = {}; etat.retraits += 1; },
    certifier,
    repond: () => (repond.length > 1 ? repond.shift() : repond[0]),
    activer() {}, expliquer: ({ message }) => message, patience: 5, pause: 1,
  });
  return { etat, activations, activer: (estPublique = false) => activations.activer(1, PORT, estPublique, async (adresse) => { etat.enregistrees.push(adresse); }) };
}

test("l'adresse est donnée au groupe quand le serveur y répond", async () => {
  const { etat, activations, activer } = imiter([false, true]);
  assert.equal(await activer(), undefined);
  assert.deepEqual(etat.enregistrees, [PRIVEE.adresse]);
  await activations.annuler(1);
  assert.deepEqual(etat.acces, PRIVEE, "une activation réussie ne s'annule plus");
  assert.ok(activations.estVide());
});

test("après un échec, l'annulation ferme l'adresse, même après un deuxième essai", async () => {
  const { etat, activations, activer } = imiter([false]);
  assert.match(await activer(), /n'y répond pas encore/);
  assert.match(await activer(), /n'y répond pas encore/);
  assert.deepEqual(etat.acces, PRIVEE);
  await activations.annuler(1);
  assert.deepEqual(etat.acces, {});
  assert.deepEqual(etat.enregistrees, []);
});

test("l'annulation pendant l'attente n'attend pas le serveur, et ferme l'adresse", async () => {
  const { etat, activations, activer } = imiter([new Promise(() => {})]);
  const activation = activer();
  await new Promise(setImmediate);
  await activations.annulerTout();
  assert.equal(await activation, undefined);
  assert.deepEqual(etat.acces, {});
});

test("l'annulation rétablit l'accès privé que le groupe avait au départ", async () => {
  const { etat, activations, activer } = imiter([false], PRIVEE);
  await activer(true);
  assert.equal(etat.acces.estPublique, true);
  await activations.annuler(1);
  assert.deepEqual([etat.acces.estPublique, etat.retraits], [false, 0]);
});

test("l'annulation ferme l'adresse après l'échec du certificat", async () => {
  const { etat, activations, activer } = imiter([true], {}, async () => { throw new Error("certificat refusé"); });
  assert.equal(await activer(), "certificat refusé");
  assert.deepEqual(etat.enregistrees, []);
  await activations.annuler(1);
  assert.deepEqual(etat.acces, {});
});

// erreurs : codes successifs de la connexion. La connexion réussit ensuite.
// avis : ceux que Tailscale donne ensuite.
async function certifier(erreurs, { avis = [], ...options } = {}) {
  let connexions = 0;
  const connecter = async (_, signal) => {
    connexions += 1;
    const code = erreurs.shift();
    if (code === "attente") await new Promise((_resoudre, rejeter) => { signal.addEventListener("abort", () => rejeter(signal.reason)); });
    else if (code) throw Object.assign(new Error(code), { code });
  };
  const refus = await attendreCertificat(PRIVEE.adresse, new AbortController().signal, { pause: 1, connecter, lireEtat: async () => JSON.stringify({ Health: avis }), ...options }).then(() => null, ({ message }) => message);
  return { connexions, refus };
}

test("une adresse encore introuvable est essayée de nouveau", async () => {
  assert.deepEqual(await certifier(["ENOTFOUND", "ECONNREFUSED"]), { connexions: 3, refus: null });
});

test("un certificat refusé n'est demandé qu'une fois", async () => {
  const { connexions, refus } = await certifier(["ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR"]);
  assert.equal(connexions, 1);
  assert.match(refus, /n'a pas obtenu le certificat/);
});

test("une connexion sans réponse s'arrête après le délai", async () => {
  // Les délais d'AbortSignal ne maintiennent pas Node.js actif.
  const actif = setTimeout(() => {}, 5_000);
  const { connexions, refus } = await certifier(["attente"], { patience: 20 });
  clearTimeout(actif);
  assert.equal(connexions, 1);
  assert.match(refus, /n'a pas obtenu le certificat/);
});

test("une adresse qui demeure introuvable n'accuse pas le certificat", async () => {
  const { refus } = await certifier(Array(1_000).fill("ENOTFOUND"), { patience: 20 });
  assert.match(refus, /n'y répond pas encore/);
});

test("si Tailscale ne joint pas son service, le message nomme cette cause", async () => {
  const { connexions, refus } = await certifier(["ERR_SSL_TLSV1_ALERT_INTERNAL_ERROR"], { avis: ["Unable to connect to the Tailscale coordination server to synchronize the state of your tailnet."] });
  assert.equal(connexions, 1);
  assert.match(refus, /autre réseau privé virtuel/);
});

test("l'application qui se ferme attend une annulation déjà commencée", async () => {
  const { etat, activations, activer } = imiter([false]);
  await activer();
  activations.annuler(1); // la page est détruite : personne n'attend cette annulation
  assert.equal(activations.estVide(), false);
  await activations.annulerTout();
  assert.deepEqual(etat.acces, {});
  assert.ok(activations.estVide());
});
