// Vérifie les requêtes au serveur, avec un faux serveur pour chaque réponse.
import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { creerProjet, demanderMentions, demanderNote, demanderProjets, demanderRecherche, demanderVersion, demanderVersions, retablirVersion, supprimerNote } from "../src/shared/projets.js";

// Démarre un serveur qui donne toujours la même réponse. Retourne son adresse.
async function simuler(t, code, contenu) {
  const serveur = createServer((requete, reponse) => {
    const autorise = ["GET /projets", "POST /notes", "POST /mentions", "POST /recherche", "POST /creations-projets", "POST /suppressions", "POST /historique", "POST /versions", "POST /retablissements"].includes(`${requete.method} ${requete.url}`) && requete.headers.authorization === "Bearer jeton";
    reponse.writeHead(autorise ? code : 400).end(contenu);
  });
  serveur.listen(0, "127.0.0.1");
  await once(serveur, "listening");
  t.after(() => serveur.close());
  return `ws://127.0.0.1:${serveur.address().port}`;
}

const cas = [
  ["liste reçue", 200, '{"nom":"Alice","projets":[]}', { nom: "Alice", projets: [] }],
  ["jeton refusé", 401, "{}", { erreur: "Accès refusé", refus: true, retire: false }],
  ["personne retirée du groupe", 401, '{"retire":true}', { erreur: "Accès refusé", refus: true, retire: true }],
  ["erreur du serveur", 500, "{}", { erreur: "Liste des projets non disponible" }],
  ["serveur d'une version antérieure", 200, "Welcome to Hocuspocus!", { erreur: "Liste des projets non disponible" }],
];
for (const [nom, code, contenu, attendu] of cas) {
  test(nom, async (t) => {
    assert.deepEqual(await demanderProjets(await simuler(t, code, contenu), "jeton"), attendu);
  });
}

const casNote = [
  ["note reçue", 200, '{"id":"a1","nom":"plan"}', { id: "a1", nom: "plan" }],
  ["note refusée", 403, '{"erreur":"Accès refusé"}', { erreur: "Accès refusé", refus: true }],
  ["note absente", 404, '{"erreur":"Cette note n\'existe pas"}', { erreur: "Cette note n'existe pas" }],
  ["note supprimée", 410, '{"erreur":"Cette note a été supprimée"}', { erreur: "Cette note a été supprimée", supprimee: true }],
  ["note demandée à un serveur d'une version antérieure", 200, "Welcome to Hocuspocus!", { erreur: "Note non disponible" }],
];
for (const [nom, code, contenu, attendu] of casNote) {
  test(nom, async (t) => {
    assert.deepEqual(await demanderNote(await simuler(t, code, contenu), "jeton", { projet: "atelier", nom: "plan" }), attendu);
  });
}

test("les mentions ne sont pas disponibles sans serveur, ou avec un serveur d'une version antérieure", async (t) => {
  assert.deepEqual(await demanderMentions(await simuler(t, 200, '{"mentions":[]}'), "jeton", {}), { mentions: [] });
  assert.deepEqual(await demanderMentions(await simuler(t, 200, "Welcome to Hocuspocus!"), "jeton", {}), { erreur: "Mentions non disponibles" });
  assert.deepEqual(await demanderMentions("ws://127.0.0.1:1", "jeton", {}), { erreur: "Hors ligne" });
});

test("l'historique n'est pas disponible sans serveur, ou avec un serveur d'une version antérieure", async (t) => {
  assert.deepEqual(await demanderVersions(await simuler(t, 200, '{"versions":[]}'), "jeton", {}), { versions: [] });
  assert.deepEqual(await demanderVersions(await simuler(t, 200, "Welcome to Hocuspocus!"), "jeton", {}), { erreur: "Historique non disponible" });
  assert.deepEqual(await demanderVersions("ws://127.0.0.1:1", "jeton", {}), { erreur: "Hors ligne" });
  assert.deepEqual(await demanderVersion(await simuler(t, 404, '{"erreur":"Cette version n\'existe pas"}'), "jeton", {}), { erreur: "Cette version n'existe pas" });
  assert.equal(await retablirVersion(await simuler(t, 200, "{}"), "jeton", {}), undefined);
  assert.equal(await retablirVersion(await simuler(t, 403, '{"erreur":"Accès refusé"}'), "jeton", {}), "Accès refusé");
  assert.equal(await retablirVersion("ws://127.0.0.1:1", "jeton", {}), "Hors ligne");
});

test("un serveur plus ancien ne connaît ni la recherche ni la création d'un projet", async (t) => {
  const ancien = await simuler(t, 200, "Welcome to Hocuspocus!");
  assert.deepEqual(await demanderRecherche(ancien, "jeton", "a"), { erreur: "Recherche non disponible" });
  assert.match((await creerProjet(ancien, "jeton", {})).erreur, /à mettre à jour/);
  assert.deepEqual(await demanderRecherche(await simuler(t, 200, '{"notes":[]}'), "jeton", "a"), { notes: [] });
  assert.deepEqual(await demanderRecherche("ws://127.0.0.1:1", "jeton", "a"), { erreur: "Hors ligne" });
  assert.match((await creerProjet("ws://127.0.0.1:1", "jeton", {})).erreur, /Le serveur est nécessaire/);
});

test("une suppression refusée, ou demandée à un serveur plus ancien, est annoncée", async (t) => {
  assert.equal(await supprimerNote(await simuler(t, 200, "{}"), "jeton", {}), undefined);
  assert.match(await supprimerNote(await simuler(t, 200, "Welcome to Hocuspocus!"), "jeton", {}), /à mettre à jour/);
  assert.equal(await supprimerNote(await simuler(t, 403, '{"erreur":"Accès refusé"}'), "jeton", {}), "Accès refusé");
  assert.equal(await supprimerNote("ws://127.0.0.1:1", "jeton", {}), "Hors ligne");
});

test("serveur arrêté", async () => {
  assert.deepEqual(await demanderNote("ws://127.0.0.1:1", "jeton", {}), { erreur: "Hors ligne" });
  assert.deepEqual(await demanderProjets("ws://127.0.0.1:1", "jeton"), { erreur: "Hors ligne" });
});
