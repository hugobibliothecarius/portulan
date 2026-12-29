// Vérifie les règles et la conservation des commentaires.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appliquerDemande, conserverCommentaires, deplacerCommentaires, lireCommentaires, lireDateCommentaires, LONGUEUR, LONGUEUR_CITATION, presenter, transfererCommentaires } from "../src/server/commentaires.js";

const alice = { personne: "alice", droit: "modification", estResponsable: true };
const benoit = { personne: "benoit", droit: "lecture", estResponsable: false };
const chloe = { personne: "chloe", droit: "modification", estResponsable: false };
const uuid = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const [A, B, C] = [1, 2, 3].map(uuid);
const date = (heure) => `2026-12-22T${heure}:00:00.000Z`;

// Applique des demandes permises, l'une après l'autre.
const suivre = (...demandes) => demandes.reduce((conversations, [membre, demande], rang) => {
  const resultat = appliquerDemande(conversations, membre, demande, date(10 + rang));
  assert.equal(resultat.erreur, undefined);
  return resultat.conversations;
}, []);
const refuser = (conversations, membre, demande) => appliquerDemande(conversations, membre, demande, date(20)).code;

const OUVRIR = [benoit, { action: "ajouter", id: A, texte: " Bonjour\r\nà tous \n" }];
const REPONDRE = [alice, { action: "ajouter", id: B, conversation: A, texte: "Merci" }];

test("une personne en lecture seule commente, et une autre lui répond", () => {
  assert.deepEqual(suivre(OUVRIR, REPONDRE), [{
    id: A, personne: "benoit", resolution: null, commentaires: [
      { id: A, personne: "benoit", date: date(10), texte: "Bonjour\nà tous" },
      { id: B, personne: "alice", date: date(11), texte: "Merci" },
    ],
  }]);
});

test("la même demande reçue deux fois n'ajoute qu'un commentaire", () => {
  const conversations = suivre(OUVRIR, REPONDRE);
  assert.deepEqual(appliquerDemande(conversations, ...REPONDRE, date(20)), { conversations, change: false });
  assert.equal(refuser(conversations, chloe, REPONDRE[1]), 403, "l'identifiant appartient au commentaire d'une autre personne");
});

test("un commentaire vide, trop long ou incomplet est refusé", () => {
  const ajouter = (demande) => refuser([], alice, { action: "ajouter", id: A, texte: "Texte", ...demande });
  assert.deepEqual([{ texte: " \n" }, { texte: 12 }, { texte: "a".repeat(LONGUEUR + 1) }, { id: "a" }, { id: [A] }, { action: "constructor" }].map(ajouter), Array(6).fill(400));
  assert.equal(ajouter({ conversation: B }), 404);
  assert.equal(appliquerDemande([], alice, { action: "ajouter", id: A, texte: "a".repeat(LONGUEUR) }, date(10)).change, true);
});

test("chaque personne modifie seulement son commentaire", () => {
  const conversations = suivre(OUVRIR, REPONDRE);
  const modifier = { action: "modifier", id: A, texte: "Bonsoir" };
  assert.deepEqual([alice, chloe].map((membre) => refuser(conversations, membre, modifier)), [403, 403], "même la personne responsable");
  const { commentaires: [premier] } = appliquerDemande(conversations, benoit, modifier, date(20)).conversations[0];
  assert.deepEqual([premier.texte, premier.date, premier.modification], ["Bonsoir", date(10), date(20)]);
  assert.equal(refuser(conversations, benoit, { ...modifier, id: C }), 404);
  assert.equal(conversations[0].commentaires[0].texte, "Bonjour\nà tous", "la liste reçue ne change pas");
});

test("un commentaire est supprimé par son auteur ou par la personne responsable", () => {
  const conversations = suivre(OUVRIR, REPONDRE);
  const supprimer = (id) => ({ action: "supprimer", id });
  assert.equal(refuser(conversations, chloe, supprimer(A)), 403);
  assert.equal(refuser(conversations, benoit, supprimer(B)), 403);

  const sansPremier = appliquerDemande(conversations, alice, supprimer(A), date(20)).conversations;
  assert.deepEqual(sansPremier[0].commentaires.map(({ id, supprime, texte }) => [id, supprime, texte]), [[A, true, undefined], [B, undefined, "Merci"]], "il a reçu une réponse");
  assert.equal(refuser(sansPremier, benoit, supprimer(A)), 404);
  assert.equal(refuser(sansPremier, benoit, { action: "modifier", id: A, texte: "Retour" }), 404);
  assert.deepEqual(appliquerDemande(conversations, alice, supprimer(B), date(20)).conversations[0].commentaires.length, 1, "sans réponse, il disparaît");
  assert.deepEqual(appliquerDemande(sansPremier, alice, supprimer(B), date(21)).conversations, [], "la conversation n'a plus de commentaire");
});

test("une conversation est résolue par son auteur ou avec le droit « modification »", () => {
  const conversations = suivre(REPONDRE.with(1, { action: "ajouter", id: B, texte: "Question" }));
  const resoudre = { action: "resoudre", id: B };
  assert.equal(refuser(conversations, benoit, resoudre), 403, "lecture seule, conversation d'une autre personne");
  const resolues = appliquerDemande(conversations, chloe, resoudre, date(20)).conversations;
  assert.deepEqual(resolues[0].resolution, { personne: "chloe", date: date(20) });
  assert.equal(appliquerDemande(resolues, alice, resoudre, date(21)).change, false, "la première résolution reste");
  assert.equal(refuser(resolues, benoit, { action: "rouvrir", id: B }), 403);
  assert.equal(appliquerDemande(resolues, alice, { action: "rouvrir", id: B }, date(21)).conversations[0].resolution, null);
  assert.equal(appliquerDemande(suivre(OUVRIR), benoit, { action: "resoudre", id: A }, date(20)).change, true, "sa propre conversation");
});

test("la page reçoit des noms et des droits, sans l'identifiant de l'auteur d'un commentaire qui ne lui est pas adressé", () => {
  const conversations = suivre(OUVRIR, REPONDRE, [alice, { action: "resoudre", id: A }]);
  const nommer = (personne) => ({ alice: "Alice" })[personne] ?? null; // Benoît n'est plus dans le registre
  const [{ resoluble, resolution, commentaires }] = presenter(conversations, chloe, nommer);
  assert.deepEqual([resoluble, resolution], [true, { nom: "Alice", date: date(12) }]);
  assert.deepEqual(commentaires.map(({ nom, modifiable, supprimable }) => [nom, modifiable, supprimable]), [[null, false, false], ["Alice", false, false]]);
  assert.doesNotMatch(JSON.stringify(commentaires), /benoit|personne/);
  const droits = (membre) => presenter(conversations, membre, nommer)[0].commentaires.map(({ modifiable, supprimable }) => [modifiable, supprimable]);
  assert.deepEqual(droits(alice), [[false, true], [true, true]]);
  assert.deepEqual(droits(benoit), [[true, true], [false, false]]);
});

test("une conversation conserve son passage, et refuse un passage incomplet", () => {
  const passage = { debut: "AbC+/w==", fin: "Ab12", citation: "de 30 à 90 minutes" };
  const ajouter = (recu, suite) => appliquerDemande([], benoit, { action: "ajouter", id: A, texte: "Trop long?", passage: recu, ...suite }, date(10));
  const { conversations } = ajouter({ ...passage, autre: "ignoré" });
  assert.deepEqual(conversations[0].passage, passage);
  assert.deepEqual(presenter(conversations, alice, String)[0].passage, passage);
  const refuses = [{}, { ...passage, debut: undefined }, { ...passage, fin: "<b>" }, { ...passage, debut: "a".repeat(201) }, { ...passage, citation: " " }, { ...passage, citation: "a".repeat(LONGUEUR_CITATION + 1) }];
  assert.deepEqual(refuses.map((recu) => ajouter(recu).code), Array(refuses.length).fill(400));
  assert.equal(Object.hasOwn(ajouter(undefined).conversations[0], "passage"), false, "la note entière");
});

test("un commentaire est adressé seulement à des participants", () => {
  const estParticipant = (personne) => ["alice", "benoit"].includes(personne);
  const adresser = (destinataires) => appliquerDemande([], alice, { action: "ajouter", id: A, texte: "Peux-tu vérifier?", destinataires }, date(10), estParticipant).conversations;
  assert.deepEqual(adresser(["benoit", "benoit", "alice", "chloe", 12])[0].commentaires[0].destinataires, ["benoit"], "ni l'auteur, ni une personne sans accès");
  assert.deepEqual([["chloe"], "benoit", undefined].map((recus) => Object.hasOwn(adresser(recus)[0].commentaires[0], "destinataires")), [false, false, false]);
  const [{ commentaires: [vu] }] = presenter(adresser(["benoit"]), chloe, (personne) => ({ benoit: "Benoît" })[personne] ?? null);
  assert.deepEqual(vu.destinataires, ["Benoît"], "tous les participants voient à qui il s'adresse");
  const lireExpediteur = (personne) => presenter(adresser(["benoit"]), { personne, droit: "lecture" }, String)[0].commentaires[0].expediteur;
  assert.deepEqual(["benoit", "chloe", "alice"].map(lireExpediteur), ["alice", undefined, undefined], "seule la personne visée reçoit l'expéditeur");
});

test("un commentaire nomme ses destinataires dans son texte", () => {
  const noms = { alice: "Alice", benoit: "Benoît", benoit2: "Benoît", chloe: "Chloé" };
  const nommer = (personne) => noms[personne] ?? null;
  const participants = new Set(Object.keys(noms));
  const estParticipant = (personne) => participants.has(personne);
  const appliquer = (conversations, demande) => appliquerDemande(conversations, alice, { id: A, ...demande }, date(10), estParticipant, nommer).conversations;
  const lire = (conversations, membre = alice) => presenter(conversations, membre, nommer)[0].commentaires[0];
  const debut = appliquer([], { action: "ajouter", texte: "@Benoît et Chloé?", destinataires: ["benoit", "chloe"] });
  assert.deepEqual([lire(debut).nommes, lire(debut).destinataires, lire(debut).adresses, lire(debut, benoit).adresses], [["Benoît", null], ["Benoît", "Chloé"], ["benoit", "chloe"], undefined]);

  // Modification : le texte décide, sauf pour un destinataire qu'il ne nommait pas. Une application plus ancienne n'envoie pas de destinataires.
  const modifie = appliquer(debut, { action: "modifier", texte: "Finalement, @Alice et @Chloé", destinataires: ["chloe"] });
  assert.deepEqual([lire(modifie).destinataires, lire(modifie).nommes], [["Chloé"], ["Chloé"]]);
  assert.deepEqual(lire(appliquer(debut, { action: "modifier", texte: "Texte", destinataires: [] })).destinataires, ["Chloé"]);
  assert.deepEqual(lire(appliquer(debut, { action: "modifier", texte: "@Benoît?" })).destinataires, ["Benoît", "Chloé"]);

  // Personne renommée : son nom suit, sans modifier le commentaire. Deux personnes du même nom : le nom écrit demeure.
  noms.benoit = "Benoît Roy";
  assert.deepEqual([lire(debut).texte, lire(debut).nommes], ["@Benoît Roy et Chloé?", ["Benoît Roy", null]]);
  assert.equal(appliquerDemande(debut, alice, { action: "modifier", id: A, texte: "@Benoît Roy et Chloé?", destinataires: ["benoit"] }, date(20), estParticipant, nommer).change, false);
  noms.benoit = "Benoît";
  const homonymes = appliquer([], { action: "ajouter", texte: "@Benoît", destinataires: ["benoit", "benoit2"] });
  noms.benoit = "Benoît Roy";
  assert.deepEqual([lire(homonymes).texte, lire(homonymes).nommes], ["@Benoît", ["Benoît", "Benoît"]]);

  // Personne retirée du registre : le nom écrit demeure, même après une modification.
  delete noms.benoit;
  participants.delete("benoit");
  assert.deepEqual([lire(debut).texte, lire(debut).nommes, lire(debut).destinataires], ["@Benoît et Chloé?", ["Benoît", null], [null, "Chloé"]]);
  assert.deepEqual(lire(appliquer(debut, { action: "modifier", texte: "@Benoît, oui", destinataires: [] })).nommes, ["Benoît", null]);
});

test("les commentaires sont conservés, puis transférés à la note qui reste", (t) => {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  assert.deepEqual([lireCommentaires(dossier, "n1"), lireDateCommentaires(dossier, "n1")], [[], null]);
  const [ancienne, recente] = [suivre(OUVRIR), suivre(REPONDRE.with(1, { action: "ajouter", id: C, texte: "Suite" })).map((conversation) => (
    { ...conversation, commentaires: conversation.commentaires.map((commentaire) => ({ ...commentaire, date: date(15) })) }))];
  conserverCommentaires(dossier, "n1", ancienne);
  conserverCommentaires(dossier, "n2", recente);
  assert.ok(lireDateCommentaires(dossier, "n1"));
  transfererCommentaires(dossier, "n1", "n2");
  assert.deepEqual(lireCommentaires(dossier, "n2").map(({ id }) => id), [A, C], "de la plus ancienne à la plus récente");
  assert.equal(existsSync(join(dossier, "n1.json")), false);
  transfererCommentaires(dossier, "n1", "n2"); // note sans commentaire
  assert.equal(lireCommentaires(dossier, "n2").length, 2);

  const corbeille = join(dossier, "corbeille");
  deplacerCommentaires(dossier, corbeille, "n2");
  assert.deepEqual([lireCommentaires(dossier, "n2").length, lireCommentaires(corbeille, "n2").length], [0, 2]);
  deplacerCommentaires(corbeille, dossier, "n2");
  deplacerCommentaires(corbeille, dossier, "n2"); // rien à déplacer
  assert.equal(lireCommentaires(dossier, "n2").length, 2);

  writeFileSync(join(dossier, "n3.json"), "{");
  assert.throws(() => transfererCommentaires(dossier, "n3", "n2"));
  assert.ok(existsSync(join(dossier, "n3.json")), "un fichier illisible reste en place");
});
