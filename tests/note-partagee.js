// Vérifie le partage d'une note personnelle avec des participants, sur le serveur : ses accès, ce que voient les autres membres, et le départ de son auteur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { calculerEmpreinte } from "../src/server/acces.js";
import { creerNote, demanderNote, demanderProjets, demanderRecherche, demanderVersions, envoyerVisible, modifierAcces, modifierVisibilite, modifierVisibiliteProjet, nommerResponsable, partagerNote, renommerNote, restaurerNote, retirerMembre, supprimerNote } from "../src/shared/projets.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4371;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const TEXTE = "---\ntype: idee\ncategorie: Atelier\netat: À explorer\n---\n\nPhrase lisible.\n";

async function preparer(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Gagnon") }, projets: {} }));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: [], retires: [] }));
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => {
    serveur.kill();
    await once(serveur, "exit");
    rmSync(donnees, { recursive: true });
  });
  while (!journal.includes("Serveur prêt")) await attendre(20);
}
const lister = (id) => demanderProjets(ADRESSE, `jeton-${id}`);
const regler = (niveau) => modifierVisibilite(ADRESSE, "jeton-alice", { type: "idees", niveau });
// Benoît partage une idée avec Chloé. Alice est propriétaire de l'équipe.
async function partager(demande = {}) {
  const id = demande.id ?? randomUUID();
  return { id, ...await partagerNote(ADRESSE, "jeton-benoit", { id, type: "idees", nom: "Carte sonore", texte: TEXTE, niveau: "invisible", participants: { chloe: "lecture" }, ...demande }) };
}
const listerCopies = async (qui) => (await lister(qui)).espacesVisibles.flatMap(({ responsable, notes }) => notes.map(({ nom, niveau }) => [responsable, nom, niveau]));

// Ouvre la note comme le fait une fenêtre. action(texte) : modification facultative. Retourne le texte.
async function ouvrir(t, qui, { projet, id }, action) {
  const provider = new HocuspocusProvider({ url: ADRESSE, name: `${projet}/${id}`, token: `jeton-${qui}` });
  try {
    await new Promise((resoudre, rejeter) => { provider.on("synced", resoudre); provider.on("authenticationFailed", () => rejeter(new Error("Accès refusé"))); });
    const texte = provider.document.getText("contenu");
    action?.(texte);
    while (provider.hasUnsyncedChanges) await attendre(20);
    return texte.toString();
  } finally {
    provider.destroy();
  }
}

test("une note partagée est à ses participants seulement, et le propriétaire du groupe n'y a pas accès", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  for (const [demande, message] of [[{ participants: {} }, /incomplète/], [{ participants: { chloe: "public" } }, /incomplète/], [{ participants: { inconnue: "lecture" } }, /plus membre/], [{ type: "mandats" }, /incomplète/], [{ nom: "a/b" }, /./]]) assert.match((await partager(demande)).erreur, message);
  assert.deepEqual((await lister("benoit")).notesPartagees, [], "un refus ne crée rien");

  const note = await partager();
  assert.equal(note.nom, "Idées/Carte sonore");
  assert.deepEqual(await partager({ id: note.id }), note, "la même demande ne crée pas une deuxième note");
  assert.match((await partagerNote(ADRESSE, "jeton-chloe", { id: note.id, type: "idees", nom: "Autre", texte: "", niveau: "titre", participants: { alice: "lecture" } })).erreur, /refusé/);
  const decrire = async (qui) => (await lister(qui)).notesPartagees.map(({ sorte, droit, estResponsable, responsable, notes, membres }) => [sorte, droit, estResponsable, responsable, notes.map(({ id, nom }) => [id, nom]), membres.length]);
  assert.deepEqual(await decrire("benoit"), [["partagee", "modification", true, "Benoît Roy", [[note.id, "Idées/Carte sonore"]], 2]]);
  assert.deepEqual(await decrire("chloe"), [["partagee", "lecture", false, "Benoît Roy", [[note.id, "Idées/Carte sonore"]], 2]]);
  const { notesPartagees, projets, autres, mandats, autresMandats, espacesVisibles } = await lister("alice");
  assert.deepEqual([notesPartagees, projets, autres, mandats, autresMandats, espacesVisibles], [[], [], [], [], [], []]);
  assert.equal((await demanderNote(ADRESSE, "jeton-alice", note)).refus, true);
  assert.ok((await demanderVersions(ADRESSE, "jeton-alice", note)).erreur);
  assert.deepEqual((await demanderRecherche(ADRESSE, "jeton-alice", "lisible")).notes, []);
  assert.equal((await demanderRecherche(ADRESSE, "jeton-chloe", "lisible")).notes.length, 1);
  await assert.rejects(ouvrir(t, "alice", note), /refusé/);
  assert.equal(await ouvrir(t, "chloe", note), TEXTE);
  assert.match(await modifierAcces(ADRESSE, "jeton-alice", { projet: note.projet, personnes: ["alice"], droit: "lecture" }), /Seul le responsable peut modifier les accès de cette note/);
  assert.match(await modifierAcces(ADRESSE, "jeton-chloe", { projet: note.projet, personnes: ["chloe"], droit: "modification" }), /Seul le responsable/);
  assert.ok((await creerNote(ADRESSE, "jeton-benoit", { projet: note.projet, id: randomUUID(), nom: "Autre" })).erreur, "l'espace ne contient qu'une note");
  assert.ok((await demanderNote(ADRESSE, "jeton-benoit", { projet: note.projet, nom: "Note partagée" })).erreur);

  // Le rôle « Contributeur » modifie le contenu de la note. Seul le responsable peut modifier son titre et la supprime.
  assert.equal(await modifierAcces(ADRESSE, "jeton-benoit", { projet: note.projet, personnes: ["chloe"], droit: "modification" }), undefined);
  assert.match(await renommerNote(ADRESSE, "jeton-chloe", { projet: note.projet, id: note.id, nom: "Carte des sons" }), /Seul le responsable peut modifier le titre/);
  assert.equal(await renommerNote(ADRESSE, "jeton-benoit", { projet: note.projet, id: note.id, nom: "Carte des sons" }), undefined);
  assert.equal((await lister("benoit")).notesPartagees[0].notes[0].nom, "Idées/Carte des sons");
  assert.match(await supprimerNote(ADRESSE, "jeton-chloe", { projet: note.projet, id: note.id }), /Seul le responsable peut supprimer/);
  assert.equal(await modifierAcces(ADRESSE, "jeton-benoit", { projet: note.projet, personnes: ["chloe"], droit: null }), undefined);
  assert.deepEqual([(await decrire("chloe")).length, (await decrire("benoit")).length], [0, 1], "sans participant, la note demeure sur le serveur");
});

test("les autres membres voient une note partagée selon l'accès de son domaine, une fois confirmé par son auteur", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  const note = await partager();
  await regler("note");
  assert.deepEqual(await listerCopies("alice"), [], "l'auteur n'a rien confirmé");
  assert.equal((await lister("benoit")).notesPartagees[0].aConfirmer, "note");
  assert.equal((await lister("benoit")).notesPartagees[0].type, "idees", "la page sait de quel domaine est la note");
  assert.equal((await lister("chloe")).notesPartagees[0].aConfirmer, undefined, "une participante ne confirme pas");
  const confirmer = (qui) => modifierVisibiliteProjet(ADRESSE, `jeton-${qui}`, { projet: note.projet, niveau: "note" });
  assert.match(await confirmer("chloe"), /Seul le responsable peut partager cette note/);
  assert.equal(await confirmer("benoit"), undefined);
  assert.deepEqual(await listerCopies("alice"), [["Benoît Roy", "Idées/Carte sonore", "note"]]);
  assert.deepEqual(await listerCopies("chloe"), [], "une participante a l'original");
  assert.deepEqual((await lister("benoit")).envoyees, [], "son ordinateur ne retire pas la copie");
  await envoyerVisible(ADRESSE, "jeton-benoit", { source: note.id, niveau: "invisible" });
  assert.equal((await listerCopies("alice")).length, 1, "un ordinateur en retard ne la retire pas non plus");

  // La copie suit le texte et le titre de l'original.
  await ouvrir(t, "benoit", note, (texte) => texte.insert(texte.length, "Suite ajoutée.\n"));
  const lireCopie = async () => { const espace = (await lister("alice")).espacesVisibles[0]; return ouvrir(t, "alice", { projet: espace.id, id: espace.notes[0].id }); };
  while (!(await lireCopie()).includes("Suite ajoutée")) await attendre(200);
  await renommerNote(ADRESSE, "jeton-benoit", { projet: note.projet, id: note.id, nom: "Carte des sons" });
  assert.deepEqual(await listerCopies("alice"), [["Benoît Roy", "Idées/Carte des sons", "note"]]);

  // Un accès plus fermé vaut aussitôt. Les participants conservent le leur.
  await regler("titre");
  assert.deepEqual(await listerCopies("alice"), [["Benoît Roy", "Idées/Carte des sons", "titre"]]);
  assert.doesNotMatch(await lireCopie(), /lisible/);
  await regler("invisible");
  assert.deepEqual(await listerCopies("alice"), []);
  assert.equal((await lister("chloe")).notesPartagees[0].droit, "lecture");
  await regler("note");
  assert.deepEqual(await listerCopies("alice"), [["Benoît Roy", "Idées/Carte des sons", "note"]], "l'auteur l'avait déjà accepté");

  assert.equal(await supprimerNote(ADRESSE, "jeton-benoit", { projet: note.projet, id: note.id }), undefined);
  assert.deepEqual([await listerCopies("alice"), (await lister("chloe")).notesPartagees[0].notes], [[], []]);
  assert.equal((await lister("chloe")).notesPartagees[0].suppressions[0].nom, undefined, "une participante ne la restaure pas");
  await restaurerNote(ADRESSE, "jeton-benoit", { projet: note.projet, id: note.id });
  assert.deepEqual([(await listerCopies("alice")).length, (await lister("chloe")).notesPartagees[0].notes.length], [1, 1]);
});

test("le départ du responsable donne la note à un participant, et un autre responsable reçoit la copie visible", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  await regler("titre");
  const [une, seule] = [await partager({ niveau: "titre" }), await partager({ nom: "Essai", niveau: "titre" })];
  await modifierAcces(ADRESSE, "jeton-benoit", { projet: seule.projet, personnes: ["chloe"], droit: null });
  assert.match(await nommerResponsable(ADRESSE, "jeton-benoit", { projet: une.projet, responsable: "alice" }), /participer à la note/);
  assert.equal((await listerCopies("alice")).length, 2);
  assert.equal(await retirerMembre(ADRESSE, "jeton-alice", { id: "benoit" }), undefined, "ses notes partagées n'empêchent pas son départ");
  const { notesPartagees } = await lister("chloe");
  assert.deepEqual(notesPartagees.map(({ responsable, droit, estResponsable, notes }) => [responsable, droit, estResponsable, notes[0].nom]), [["Chloé Gagnon", "modification", true, "Idées/Carte sonore"]]);
  assert.deepEqual(await listerCopies("alice"), [["Chloé Gagnon", "Idées/Carte sonore", "titre"]]);
});

test("au niveau « Écriture », tous les membres modifient le contenu de la note, et son responsable seul en modifie le titre et la supprime", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  assert.match((await partager({ niveau: "ecriture", participants: {} })).erreur, /incomplète/, "le propriétaire n'a pas donné cet accès");
  await regler("ecriture");
  const note = await partager({ niveau: "ecriture", participants: {} });
  assert.equal(note.erreur, undefined);

  const { espacesVisibles, notesPartagees } = await lister("alice");
  assert.deepEqual(notesPartagees, []);
  assert.deepEqual(espacesVisibles.map(({ id, droit, contribue, responsable, estResponsable, notes }) => [id, droit, contribue, responsable, estResponsable, notes.map(({ id: autre, niveau }) => [autre, niveau])]),
    [[note.projet, "lecture", true, "Benoît Roy", false, [[note.id, "ecriture"]]]], "l'original, et aucune copie");
  await ouvrir(t, "alice", note, (texte) => texte.insert(texte.length, "Ajout d'Alice.\n"));
  assert.match(await ouvrir(t, "benoit", note), /Ajout d'Alice/);
  assert.ok(JSON.stringify(await demanderRecherche(ADRESSE, "jeton-alice", "lisible")).includes(note.id), "la recherche la trouve");
  assert.match(await renommerNote(ADRESSE, "jeton-alice", { projet: note.projet, id: note.id, nom: "Autre" }), /Seul le responsable/);
  assert.match(await supprimerNote(ADRESSE, "jeton-alice", { projet: note.projet, id: note.id }), /Seul le responsable/);

  // Un participant conserve le rôle que le responsable lui a donné.
  await modifierAcces(ADRESSE, "jeton-benoit", { projet: note.projet, personnes: ["chloe"], droit: "lecture" });
  assert.equal((await lister("chloe")).notesPartagees[0].droit, "lecture");
  assert.deepEqual((await lister("chloe")).espacesVisibles, []);

  // Un accès plus fermé vaut aussitôt : les membres lisent une copie.
  await regler("note");
  assert.deepEqual(await listerCopies("alice"), [["Benoît Roy", "Idées/Carte sonore", "note"]]);
  await assert.rejects(ouvrir(t, "alice", note), /Accès refusé/);
  await regler("invisible");
  assert.deepEqual(await listerCopies("alice"), []);

  // Un accès plus ouvert attend le responsable, comme les autres niveaux.
  const autre = await partager({ niveau: "invisible" });
  await regler("ecriture");
  await assert.rejects(ouvrir(t, "alice", autre), /Accès refusé/);
  assert.equal((await lister("benoit")).notesPartagees.find(({ id }) => id === autre.projet).aConfirmer, "ecriture");
  await modifierVisibiliteProjet(ADRESSE, "jeton-benoit", { projet: autre.projet, niveau: "ecriture" });
  await ouvrir(t, "alice", autre);
});

test("au départ de son responsable, une note que tous les membres modifient va au propriétaire du groupe", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  await regler("ecriture");
  const note = await partager({ niveau: "ecriture", participants: {} });
  assert.equal(await retirerMembre(ADRESSE, "jeton-alice", { id: "benoit" }), undefined);
  assert.deepEqual((await lister("alice")).notesPartagees.map(({ id, estResponsable }) => [id, estResponsable]), [[note.projet, true]]);
  assert.equal((await lister("chloe")).espacesVisibles[0].responsable, "Alice Martin");
});

test("un contact se partage comme les autres notes, et le nom d'une personne change avec le titre de sa fiche", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  const texte = "---\ntype: contact\nprenom: Jeanne\nnom: Côté\n---\n\nTexte libre.\n";
  const { id, projet } = await partager({ type: "contacts", nom: "Jeanne Côté", texte });
  assert.deepEqual((await lister("chloe")).notesPartagees.map(({ type, notes }) => [type, notes[0].nom]), [["contacts", "Contacts/Jeanne Côté"]]);
  assert.match(await renommerNote(ADRESSE, "jeton-benoit", { projet, id, nom: "Jeanne Roy", personne: { prenom: "Anne", nom: "Roy" } }), /incomplète/);
  assert.equal(await renommerNote(ADRESSE, "jeton-benoit", { projet, id, nom: "Jeanne Roy", personne: { prenom: "Jeanne", nom: "Roy" } }), undefined);
  assert.match(await ouvrir(t, "benoit", { projet, id }), /prenom: Jeanne\nnom: Roy/);
});
