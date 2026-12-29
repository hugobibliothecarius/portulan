import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { decrireGroupes, ouvrirGroupesAppareil } from "../src/main/groupes-appareil.js";

const SERVEUR = "wss://archives.exemple.org";
const inverser = (texte) => [...texte].reverse().join("");
const AVEC = { estOffert: () => true, chiffrer: inverser, dechiffrer: inverser };
const SANS = { estOffert: () => false };

function preparer(t) {
  const dossier = mkdtempSync(join(tmpdir(), "groupes-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  return join(dossier, "serveurs.json");
}

test("un groupe ajouté est retrouvé au lancement suivant, et son jeton est chiffré dans le fichier", (t) => {
  const chemin = preparer(t);
  ouvrirGroupesAppareil(chemin, AVEC).ajouter("alice", { serveur: SERVEUR, jeton: "secret" });
  assert.equal(readFileSync(chemin, "utf8").includes("secret"), false);
  assert.deepEqual(ouvrirGroupesAppareil(chemin, AVEC).lister("alice"), [{ serveur: SERVEUR, jeton: "secret" }]);
  assert.deepEqual(ouvrirGroupesAppareil(chemin, AVEC).lister("benoit"), []);
});

test("un système sans trousseau conserve le jeton", (t) => {
  const chemin = preparer(t);
  ouvrirGroupesAppareil(chemin, SANS).ajouter("alice", { serveur: SERVEUR, jeton: "secret" });
  assert.deepEqual(ouvrirGroupesAppareil(chemin, SANS).lister("alice"), [{ serveur: SERVEUR, jeton: "secret" }]);
});

test("un groupe ajouté de nouveau n'est pas en double", (t) => {
  const groupes = ouvrirGroupesAppareil(preparer(t), AVEC);
  groupes.ajouter("alice", { serveur: SERVEUR, jeton: "ancien" });
  groupes.ajouter("alice", { serveur: SERVEUR, jeton: "nouveau" });
  assert.deepEqual(groupes.lister("alice"), [{ serveur: SERVEUR, jeton: "nouveau" }]);
});

test("un jeton que le système ne déchiffre plus n'empêche pas d'ouvrir les autres groupes", (t) => {
  const chemin = preparer(t);
  const groupes = ouvrirGroupesAppareil(chemin, AVEC);
  groupes.ajouter("alice", { serveur: SERVEUR, jeton: "secret" });
  ouvrirGroupesAppareil(chemin, SANS).ajouter("alice", { serveur: "wss://autre.exemple.org", jeton: "clair" });
  t.mock.method(console, "error", () => {});
  const refuse = { ...AVEC, dechiffrer() { throw new Error("refusé"); } };
  assert.deepEqual(ouvrirGroupesAppareil(chemin, refuse).lister("alice"), [{ serveur: "wss://autre.exemple.org", jeton: "clair" }]);
});

test("les accès lus au lancement ne demandent plus le trousseau", async (t) => {
  const chemin = preparer(t);
  const groupes = ouvrirGroupesAppareil(chemin, AVEC);
  groupes.ajouter("alice", { serveur: SERVEUR, jeton: "secret" });
  groupes.noterCle("alice", SERVEUR, "clé");
  groupes.proposerCle("alice", SERVEUR, { cle: "suivante", remplace: null });
  const bloque = { ...AVEC, dechiffrer() { throw new Error("lecture qui bloque l'application"); }, dechiffrerSansBloquer: async (texte) => inverser(texte) };
  const relus = ouvrirGroupesAppareil(chemin, bloque);
  await relus.preparer();
  assert.deepEqual(relus.lister("alice"), [{ serveur: SERVEUR, jeton: "secret" }]);
  assert.equal(relus.lireCle("alice", SERVEUR).cle, "clé");
  assert.equal(relus.lireProposee("alice", SERVEUR).cle, "suivante");
});

test("un accès refusé au lancement n'est pas demandé de nouveau", async (t) => {
  const chemin = preparer(t);
  ouvrirGroupesAppareil(chemin, AVEC).ajouter("alice", { serveur: SERVEUR, jeton: "secret" });
  t.mock.method(console, "error", () => {});
  const demandes = t.mock.fn(async () => { throw new Error("refusé"); });
  const relus = ouvrirGroupesAppareil(chemin, { ...AVEC, dechiffrer: demandes, dechiffrerSansBloquer: demandes });
  await relus.preparer();
  assert.deepEqual(relus.lister("alice"), []);
  assert.equal(demandes.mock.callCount(), 1);
  assert.equal(readFileSync(chemin, "utf8").includes(inverser("secret")), true); // l'accès demeure : le prochain lancement le demande
});

test("le groupe affiché est conservé, sans changer les accès", (t) => {
  const chemin = preparer(t);
  const groupes = ouvrirGroupesAppareil(chemin, SANS);
  assert.equal(groupes.lireAffiche("alice"), undefined);
  groupes.ajouter("alice", { serveur: SERVEUR, jeton: "secret" });
  groupes.afficher("alice", SERVEUR);
  assert.equal(ouvrirGroupesAppareil(chemin, SANS).lireAffiche("alice"), SERVEUR);
  assert.equal(groupes.lister("alice").length, 1);
});

test("un groupe retiré n'est plus ouvert ni affiché, et les autres demeurent", (t) => {
  const groupes = ouvrirGroupesAppareil(preparer(t), SANS);
  groupes.ajouter("alice", { serveur: SERVEUR, jeton: "secret" });
  groupes.ajouter("alice", { serveur: "ws://127.0.0.1:43210", jeton: "autre", local: "un" });
  groupes.afficher("alice", SERVEUR);
  groupes.ajouterHote("alice", { id: "deux", adresse: "ws://127.0.0.1:43211", groupe: SERVEUR });
  groupes.ajouterHote("alice", { id: "trois", adresse: "ws://127.0.0.1:43212", groupe: SERVEUR });
  groupes.retirerHote("alice", "trois");
  assert.deepEqual([groupes.listerHotes("alice", SERVEUR), groupes.listerHotes("alice", "ws://127.0.0.1:43210")], [[{ id: "deux", adresse: "ws://127.0.0.1:43211" }], [{ id: "un", adresse: "ws://127.0.0.1:43210" }]]);
  assert.deepEqual(["ws://127.0.0.1:43211", "ws://127.0.0.1:4470"].map((adresse) => groupes.estHote("alice", SERVEUR, adresse)), [true, false]); // une adresse de l'appareil ne suffit pas
  assert.equal(groupes.estHote("benoit", SERVEUR, "ws://127.0.0.1:43211"), false); // un membre n'a pas le serveur du groupe
  assert.deepEqual(groupes.listerLocaux().map(({ id }) => id), ["un", "deux"]);
  groupes.retirer("alice", SERVEUR);
  assert.equal(groupes.lireAffiche("alice"), undefined);
  assert.deepEqual(groupes.lister("alice").map(({ jeton }) => jeton), ["autre"]);
  assert.deepEqual(groupes.listerLocaux(), [{ id: "un", adresse: "ws://127.0.0.1:43210" }]);
});

test("un fichier illisible n'est pas remplacé par une liste vide", (t) => {
  const chemin = preparer(t);
  writeFileSync(chemin, "{");
  assert.throws(() => ouvrirGroupesAppareil(chemin, SANS));
});

test("les groupes sont en ordre alphabétique, et le serveur distingue deux groupes de même nom", () => {
  const groupes = [["b", "Patrimoine", "wss://b.org"], ["c", "Édition", "wss://c.org"], ["a", "Patrimoine", "ws://a.org:4321"]]
    .map(([cle, nom, serveur]) => ({ cle, nom, serveur, estAffiche: false, aLire: false }));
  assert.deepEqual(decrireGroupes(groupes).map(({ cle, serveur }) => [cle, serveur]), [["c", undefined], ["a", "a.org:4321"], ["b", "b.org"]]);
});

test("la clé de récupération est chiffrée comme le jeton, et la personne confirme qu'elle l'a conservée ailleurs", (t) => {
  const chemin = preparer(t);
  const groupes = ouvrirGroupesAppareil(chemin, AVEC);
  groupes.ajouter("alice", { serveur: SERVEUR, jeton: "secret" });
  assert.equal(groupes.lireCle("alice", SERVEUR), undefined);
  groupes.proposerCle("alice", SERVEUR, { cle: "CLE-SECRETE", remplace: null });
  groupes.retenirCle("alice", SERVEUR, { estAConserver: true });
  assert.equal(readFileSync(chemin, "utf8").includes("CLE-SECRETE"), false);
  assert.deepEqual(ouvrirGroupesAppareil(chemin, AVEC).lireCle("alice", SERVEUR), { cle: "CLE-SECRETE", estAConserver: true });
  groupes.confirmerCle("alice", SERVEUR);
  assert.deepEqual(ouvrirGroupesAppareil(chemin, AVEC).lireCle("alice", SERVEUR), { cle: "CLE-SECRETE", estAConserver: false });
  assert.deepEqual(groupes.lister("alice"), [{ serveur: SERVEUR, jeton: "secret" }], "le jeton n'a pas changé");
});
