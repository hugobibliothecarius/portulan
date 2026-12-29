// Vérifie les commentaires conservés sur l'ordinateur et leur envoi au retour du serveur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { remplacerFichier } from "../src/server/conservation.js";
import { ouvrirConversations } from "../src/main/conversations.js";
import { situerCommentaires, situerRegistre } from "../src/server/fichiers-internes.js";
import { HORS_LIGNE } from "../src/shared/projets.js";

const NOTE = { projet: "atelier", id: "n1" };
const recu = (id, texte = id) => ({ id, resolution: null, resoluble: true, commentaires: [{ id, nom: "Benoît", date: "2026-12-22", texte }] });

// Serveur d'essai : repondre peut être remplacé pendant le test.
function preparer(t) {
  const bases = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(bases, { recursive: true }));
  const essai = { bases, demandes: [], changements: [], conversations: [recu("c1")] };
  essai.repondre = (_, demande) => {
    const commentaire = { id: demande.id, nom: "Alice", date: "2026-12-23", texte: demande.texte };
    const trouvee = essai.conversations.find(({ id }) => id === demande.conversation);
    if (demande.conversation && !trouvee) return { erreur: "Cette conversation n'existe plus", statut: 404 };
    if (trouvee) trouvee.commentaires.push(commentaire);
    else essai.conversations.push({ ...recu(demande.id), commentaires: [commentaire] });
    return { conversations: essai.conversations };
  };
  essai.ouvrir = (serveur = "ws://a") => ouvrirConversations({
    bases, serveur, nommerNote: () => "Plan",
    decrire: () => ({ nom: "Alice", nommer: (id) => ({ benoit: "Benoît" })[id] ?? null }),
    surChangement: (note) => essai.changements.push(note),
    demandes: {
      lire: async () => (essai.coupe ? { erreur: HORS_LIGNE } : { conversations: structuredClone(essai.conversations) }),
      commenter: async (note, demande) => {
        if (essai.coupe) return { erreur: HORS_LIGNE };
        essai.demandes.push(demande.id);
        return structuredClone(essai.repondre(note, demande));
      },
    },
  });
  return essai;
}
const lireTextes = (conversations) => conversations.map(({ commentaires }) => commentaires.map(({ texte }) => texte));

test("un commentaire écrit sans serveur s'affiche, puis part à son retour, même après un redémarrage", async (t) => {
  const essai = preparer(t);
  await essai.ouvrir().demander(NOTE);
  essai.coupe = true;
  const sansServeur = essai.ouvrir();
  await sansServeur.commenter({ ...NOTE, demande: { action: "ajouter", id: "c2", conversation: "c1", texte: "Réponse", destinataires: ["benoit"] } });
  const { conversations, horsLigne } = await sansServeur.commenter({ ...NOTE, demande: { action: "ajouter", id: "c3", texte: "Question", passage: { citation: "extrait" } } });
  assert.equal(horsLigne, true);
  assert.deepEqual(lireTextes(conversations), [["c1", "Réponse"], ["Question"]]);
  const ajoute = conversations[0].commentaires[1];
  assert.deepEqual([ajoute.nom, ajoute.destinataires, ajoute.enAttente, ajoute.modifiable], ["Alice", ["Benoît"], true, false]);
  assert.equal(conversations[1].passage.citation, "extrait");
  assert.deepEqual(essai.ouvrir("ws://b").lire("n1"), [], "un autre serveur");

  essai.coupe = false;
  const retour = essai.ouvrir();
  assert.deepEqual(lireTextes(retour.lire("n1")), [["c1", "Réponse"], ["Question"]]);
  await retour.reprendre();
  assert.deepEqual([essai.demandes, essai.changements], [["c2", "c3"], ["n1"]], "dans leur ordre");
  assert.equal(JSON.stringify(retour.lire("n1")).includes("enAttente"), false);
  await retour.reprendre();
  assert.equal(essai.demandes.length, 2, "envoyés une seule fois");
});

test("une réponse à une conversation supprimée pendant la coupure en ouvre une nouvelle", async (t) => {
  const essai = preparer(t);
  essai.coupe = true;
  const ordinateur = essai.ouvrir();
  await ordinateur.commenter({ ...NOTE, demande: { action: "ajouter", id: "c2", conversation: "disparue", texte: "Réponse" } });
  essai.coupe = false;
  await ordinateur.reprendre();
  assert.deepEqual(lireTextes(ordinateur.lire("n1")), [["c1"], ["Réponse"]]);
  assert.deepEqual(ordinateur.annonces, []);
});

test("un refus va au formulaire, ou à une annonce qui contient le texte", async (t) => {
  const essai = preparer(t);
  const ordinateur = essai.ouvrir();
  essai.coupe = true;
  await ordinateur.commenter({ ...NOTE, demande: { action: "ajouter", id: "c2", texte: "Écrit plus tôt" } });
  essai.coupe = false;
  essai.repondre = () => ({ erreur: "Accès refusé", statut: 403 });
  assert.deepEqual(await ordinateur.commenter({ ...NOTE, demande: { action: "ajouter", id: "c3", texte: "Maintenant" } }), { erreur: "Accès refusé" });
  assert.equal(ordinateur.annonces.length, 1);
  assert.match(ordinateur.annonces[0], /« Plan ».*« Écrit plus tôt »/);
  assert.deepEqual(essai.ouvrir().lire("n1"), [], "ils n'attendent plus");
});

test("une erreur du serveur laisse le commentaire en attente", async (t) => {
  const essai = preparer(t);
  const { repondre } = essai;
  essai.repondre = () => ({ erreur: "Réponse non disponible", statut: 500 });
  const ordinateur = essai.ouvrir();
  assert.equal((await ordinateur.commenter({ ...NOTE, demande: { action: "ajouter", id: "c2", texte: "Suite" } })).horsLigne, true);
  essai.repondre = repondre;
  await ordinateur.reprendre();
  assert.equal(essai.conversations.length, 2);
});

test("une modification attend le serveur", async (t) => {
  const essai = preparer(t);
  essai.coupe = true;
  const ordinateur = essai.ouvrir();
  assert.deepEqual(await ordinateur.commenter({ ...NOTE, demande: { action: "resoudre", id: "c1" } }), { erreur: HORS_LIGNE });
  assert.deepEqual(ordinateur.lire("n1"), []);
});

test("les copies suivent la liste, et quittent l'ordinateur avec l'accès", async (t) => {
  const essai = preparer(t);
  const ordinateur = essai.ouvrir();
  const lister = (...notes) => [{ id: "atelier", notes }];
  const note = { id: "n1", commentaires: { enregistrement: "1" } };
  await ordinateur.synchroniser(lister(note, { id: "n2", commentaires: null }, { id: "../n3", commentaires: { enregistrement: "1" } }));
  assert.deepEqual(readdirSync(situerCommentaires(essai.bases)), ["n1.json"]);
  essai.conversations = [recu("c1", "Nouveau")];
  await ordinateur.synchroniser(lister(note));
  assert.deepEqual(lireTextes(ordinateur.lire("n1")), [["c1"]], "la date n'a pas changé");
  await ordinateur.synchroniser(lister({ ...note, commentaires: { enregistrement: "2" } }));
  assert.deepEqual(lireTextes(ordinateur.lire("n1")), [["Nouveau"]]);
  await ordinateur.synchroniser(lister());
  assert.deepEqual(readdirSync(situerCommentaires(essai.bases)), []);
  assert.deepEqual([ordinateur.lire("n1"), ordinateur.lire("../acces")], [[], []]);
});

test("une copie abîmée est redemandée", async (t) => {
  const essai = preparer(t);
  remplacerFichier(join(situerCommentaires(essai.bases), "n1.json"), "{");
  remplacerFichier(situerRegistre(essai.bases, "commentaires"), "{");
  const ordinateur = essai.ouvrir();
  assert.deepEqual(ordinateur.lire("n1"), []);
  await ordinateur.synchroniser([{ id: "atelier", notes: [{ id: "n1", commentaires: { enregistrement: "1" } }] }]);
  assert.equal(ordinateur.lire("n1").length, 1);
});
