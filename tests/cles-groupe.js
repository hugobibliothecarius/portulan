// Vérifie que le serveur ne reçoit jamais une clé de récupération que l'appareil n'a pas conservée, malgré un arrêt, une coupure du réseau ou un disque plein.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ouvrirCles } from "../src/main/cles-groupe.js";
import { ouvrirGroupesAppareil } from "../src/main/groupes-appareil.js";
import { creerCle, lirePubliques } from "../src/server/recuperation.js";

const ALICE = { dossier: "alice", serveur: "ws://127.0.0.1:1234" };
const inverser = (texte) => [...texte].reverse().join("");
const AVEC = { estOffert: () => true, chiffrer: inverser, dechiffrer: inverser };
const COUPURE = "Hors ligne";

// serveur.signature : ce que le serveur annonce. serveur.panne : « avant » la réception de la demande, ou « apres », quand la réponse se perd.
function preparer(t) {
  const dossier = mkdtempSync(join(tmpdir(), "cles-"));
  t.after(() => rmSync(dossier, { recursive: true, force: true }));
  const chemin = join(dossier, "serveurs.json");
  const serveur = { signature: null, recues: [] };
  const inscrire = async (personne, publiques) => {
    assert.ok(readFileSync(chemin, "utf8").includes(personne.serveur), "la clé est sur le disque avant la demande");
    if (serveur.panne === "avant") return COUPURE;
    serveur.signature = publiques.signature;
    serveur.recues.push(publiques);
    return serveur.panne === "apres" ? COUPURE : undefined;
  };
  const lancer = (chiffrement = AVEC) => { // comme un nouveau lancement de l'application
    const appareil = ouvrirGroupesAppareil(chemin, chiffrement);
    return { appareil, cles: ouvrirCles(appareil, inscrire) };
  };
  return { chemin, serveur, lancer };
}

test("un groupe ouvert par .env, absent des groupes de l'appareil, conserve sa clé, et le serveur la reçoit après la confirmation", async (t) => {
  const { chemin, serveur, lancer } = preparer(t);
  const { appareil, cles } = lancer();
  const cle = cles.proposer(ALICE, null);
  assert.equal(lancer().cles.lireAConserver({ ...ALICE, dossier: "benoit" }, undefined), undefined, "un membre n'a aucune clé");
  assert.equal(serveur.signature, null, "la clé est montrée avant d'être inscrite");
  assert.equal(cles.lire(ALICE, null), null);
  assert.equal(await cles.confirmer(ALICE, cle), undefined);
  assert.equal(serveur.signature, lirePubliques(cle).signature);
  assert.deepEqual(lancer().cles.lire(ALICE, serveur.signature), { cle, estAConserver: false });
  assert.deepEqual(appareil.lister("alice"), [], "aucun groupe n'est ajouté");
  assert.equal(readFileSync(chemin, "utf8").includes(cle), false, "la clé est chiffrée");
});

test("une fenêtre fermée ou un arrêt avant la confirmation : l'ancienne clé demeure, et un nouvel essai montre la même", async (t) => {
  const { serveur, lancer } = preparer(t);
  const { cles } = lancer();
  const ancienne = cles.proposer(ALICE, null);
  await cles.confirmer(ALICE, ancienne);
  const nouvelle = cles.proposer(ALICE, serveur.signature);
  assert.notEqual(nouvelle, ancienne);
  const suivant = lancer().cles;
  assert.equal(suivant.lire(ALICE, serveur.signature).cle, ancienne);
  assert.equal(suivant.lireAConserver(ALICE, serveur.signature), undefined, "un remplacement annulé ne revient pas au lancement");
  serveur.panne = "avant";
  await suivant.confirmer(ALICE, nouvelle);
  serveur.panne = undefined;
  assert.equal(suivant.lireAConserver(ALICE, serveur.signature), nouvelle, "une clé notée, que le serveur n'a pas reçue, revient");
  assert.equal(suivant.lireAConserver(ALICE, undefined), undefined, "hors ligne, sans savoir quelle clé le serveur emploie");
  assert.equal(suivant.proposer(ALICE, serveur.signature), nouvelle);
  await suivant.confirmer(ALICE, nouvelle);
  assert.equal(suivant.lire(ALICE, serveur.signature).cle, nouvelle);
  assert.equal(suivant.lireAConserver(ALICE, serveur.signature), undefined);
});

for (const panne of ["avant", "apres"]) {
  test(`une coupure ${panne === "avant" ? "avant la réception de la demande" : "avant la réponse du serveur"} ne perd pas la clé`, async (t) => {
    const { serveur, lancer } = preparer(t);
    const { cles } = lancer();
    const cle = cles.proposer(ALICE, null);
    serveur.panne = panne;
    assert.equal(await cles.confirmer(ALICE, cle), COUPURE);
    assert.equal(lancer().cles.lireAConserver(ALICE, serveur.signature), cle);
    serveur.panne = undefined;
    const suivant = lancer().cles;
    assert.equal(await suivant.confirmer(ALICE, cle), undefined, "la même demande se répète");
    assert.deepEqual(suivant.lire(ALICE, serveur.signature), { cle, estAConserver: false });
  });
}

test("un appareil qui ne peut pas conserver la clé n'en donne aucune au serveur", async (t) => {
  t.mock.method(console, "error", () => {});
  const { chemin, serveur, lancer } = preparer(t);
  const illisible = lancer({ ...AVEC, dechiffrer() { throw new Error("refusé"); } }).cles;
  await assert.rejects(async () => illisible.fonder(ALICE), /n'est pas lisible/);
  const { cles } = lancer();
  mkdirSync(`${chemin}.tmp`); // l'écriture échoue
  assert.throws(() => cles.proposer(ALICE, "autre"));
  assert.throws(() => cles.proposer(ALICE, "autre"), "un deuxième essai échoue aussi");
  assert.deepEqual(serveur.recues, []);
});

test("un nouveau groupe a sa clé dès le départ, et la montre jusqu'à la confirmation", async (t) => {
  const { serveur, lancer } = preparer(t);
  serveur.panne = "apres";
  assert.equal(await lancer().cles.fonder(ALICE), COUPURE);
  serveur.panne = undefined;
  const { cles } = lancer();
  const cle = cles.lireAConserver(ALICE, serveur.signature);
  assert.equal(lirePubliques(cle).signature, serveur.signature);
  assert.equal(await cles.confirmer(ALICE, cle), undefined);
  assert.equal(cles.lireAConserver(ALICE, serveur.signature), undefined);
});

test("une clé remplacée à partir d'un autre appareil n'est pas confondue avec celle de cet appareil", async (t) => {
  const { serveur, lancer } = preparer(t);
  const { cles } = lancer();
  const cle = cles.proposer(ALICE, null);
  await cles.confirmer(ALICE, cle);
  const enAttente = cles.proposer(ALICE, serveur.signature);
  serveur.signature = lirePubliques(creerCle()).signature;
  assert.equal(cles.lire(ALICE, serveur.signature), null);
  assert.equal(cles.lireAConserver(ALICE, serveur.signature), undefined);
  assert.notEqual(cles.proposer(ALICE, serveur.signature), enAttente);
  assert.match(await cles.confirmer(ALICE, enAttente), /n'est plus celle/);
});

test("la clé qu'une version précédente a conservée est lue, confirmée, puis retirée avec le groupe", async (t) => {
  const { chemin, lancer } = preparer(t);
  const cle = creerCle();
  writeFileSync(chemin, JSON.stringify({ alice: { serveurs: [{ adresse: ALICE.serveur, jeton: "secret", chiffre: false, cle: { texte: cle, chiffre: false, estAConserver: true } }] } }));
  const { signature } = lirePubliques(cle);
  const { appareil, cles } = lancer();
  assert.equal(cles.lireAConserver(ALICE, signature), cle);
  const proposee = cles.proposer(ALICE, signature);
  assert.equal(await cles.confirmer(ALICE, cle), undefined, "la clé en attente n'est pas inscrite à la place");
  assert.equal(cles.proposer(ALICE, signature), proposee);
  assert.deepEqual(lancer().cles.lire(ALICE, signature), { cle, estAConserver: false });
  appareil.retirer("alice", ALICE.serveur);
  assert.equal(lancer().cles.lire(ALICE, signature), null);
});
