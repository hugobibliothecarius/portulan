// Vérifie la ligne « Groupe » de la politique de partage : ce que les autres membres font des notes du groupe, à chaque niveau.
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
import { calculerEmpreinte, trouverDroitGroupe } from "../src/server/acces.js";
import { estFermee, lireDroitNote } from "../src/shared/espace.js";
import { listerNotesEquipe } from "../src/renderer/journal-liste.js";
import { creerNote, demanderNote, demanderProjets, demanderRecherche, fusionnerNotes, modifierVisibilite, renommerNote, supprimerNote } from "../src/shared/projets.js";
import { listerAssociations, listerAssociationsNote } from "../src/shared/ressources-liste.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4376;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const REGISTRE = { personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Gagnon") }, projets: {} };

const lister = async (id) => (await demanderProjets(ADRESSE, `jeton-${id}`)).espaceEquipe;
const regler = (id, niveau) => modifierVisibilite(ADRESSE, `jeton-${id}`, { type: "groupe", niveau });
const ouvrir = (id, projet, note) => demanderNote(ADRESSE, `jeton-${id}`, { projet, id: note });

// Connexion d'un membre à une note. etat() : son droit, ou « refus ».
function connecter(t, id, projet, note) {
  const provider = new HocuspocusProvider({ url: ADRESSE, name: `${projet}/${note}`, token: `jeton-${id}` });
  let refus = false;
  provider.on("authenticationFailed", () => { refus = true; });
  provider.on("close", ({ event }) => { if (event.reason === "Droit modifié") provider.authenticate(); }); // comme la page (voir liaison.js)
  t.after(() => provider.destroy());
  const etat = () => (refus ? "refus" : provider.authorizedScope);
  return { provider, async attendreEtat(voulu) {
    while (etat() !== voulu) await attendre(20);
  } };
}

async function preparer(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify(REGISTRE));
  remplacerFichier(situerRegistre(donnees, "equipe"), JSON.stringify({ nom: "Archives orales", proprietaire: "alice", administrateurs: ["chloe"], retires: [] }));
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => {
    serveur.kill();
    await once(serveur, "exit");
    rmSync(donnees, { recursive: true });
  });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  const { id: projet, notes: [principale] } = await lister("alice");
  const [bilan, charte] = [randomUUID(), randomUUID()];
  await creerNote(ADRESSE, "jeton-benoit", { projet, id: bilan, nom: "Bilan" });
  await creerNote(ADRESSE, "jeton-chloe", { projet, id: charte, nom: "Charte" });
  return { projet, principale: principale.id, bilan, charte };
}
const lireDroits = ({ notes }) => Object.fromEntries(notes.map(({ nom, droit }) => [nom, droit]));

test("le droit sur une note du groupe dépend du niveau, du propriétaire et de la personne qui l'a créée", () => {
  const lire = (groupe, qui, responsable) => trouverDroitGroupe({ personnes: REGISTRE.personnes, equipe: { proprietaire: "alice", visibilite: { groupe } } }, qui, responsable);
  for (const [niveau, droit] of [["ecriture", "modification"], [undefined, "modification"], ["public", "modification"], ["note", "lecture"], ["titre", null], ["invisible", null]]) {
    assert.deepEqual([lire(niveau, "alice", "benoit"), lire(niveau, "benoit", "benoit"), lire(niveau, "chloe", "benoit"), lire(niveau, "chloe", undefined)], ["modification", "modification", droit, droit], niveau);
  }
});

test("au départ, tous les membres modifient les notes du groupe, et le propriétaire seul change ce niveau", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  assert.equal((await demanderProjets(ADRESSE, "jeton-benoit")).equipe.visibilite.groupe, "ecriture");
  for (const id of ["alice", "benoit", "chloe"]) {
    const espace = await lister(id);
    assert.deepEqual([lireDroits(espace), espace.fermees, espace.inaccessibles], [{ Équipe: "modification", Bilan: "modification", Charte: "modification" }, [], []]);
  }
  for (const id of ["benoit", "chloe"]) assert.match(await regler(id, "note"), /Seul le propriétaire/);
  assert.ok(await regler("alice", "public"));
});

test("« Lecture » : le serveur refuse la modification des notes des autres, aussi dans une note ouverte", { timeout: 20_000 }, async (t) => {
  const { projet, principale, bilan, charte } = await preparer(t);
  const [autre, sienne, proprietaire] = [connecter(t, "chloe", projet, bilan), connecter(t, "benoit", projet, bilan), connecter(t, "alice", projet, bilan)];
  await Promise.all([autre, sienne, proprietaire].map((connexion) => connexion.attendreEtat("read-write")));
  assert.equal(await regler("alice", "note"), undefined);
  await autre.attendreEtat("readonly");
  autre.provider.document.getText("contenu").insert(0, "Refusé. ");
  sienne.provider.document.getText("contenu").insert(0, "Accepté. ");
  while (proprietaire.provider.document.getText("contenu").toString() !== "Accepté. ") await attendre(20);
  assert.deepEqual([sienne, proprietaire].map(({ provider }) => provider.authorizedScope), ["read-write", "read-write"]);

  assert.deepEqual(lireDroits(await lister("chloe")), { Équipe: "lecture", Bilan: "lecture", Charte: "modification" });
  assert.deepEqual(lireDroits(await lister("alice")), { Équipe: "modification", Bilan: "modification", Charte: "modification" });
  assert.ok(await renommerNote(ADRESSE, "jeton-chloe", { projet, id: bilan, nom: "Autre" }));
  assert.ok(await fusionnerNotes(ADRESSE, "jeton-chloe", { projet, id: charte, cible: bilan }), "elle ajouterait du texte à la note d'une autre personne");
  assert.ok(await fusionnerNotes(ADRESSE, "jeton-chloe", { projet, id: charte, cible: principale }));

  // Un membre crée encore une note, et la supprime.
  const id = randomUUID();
  assert.deepEqual(await creerNote(ADRESSE, "jeton-chloe", { projet, id, nom: "Guide", description: "Description" }), { id, nom: "Guide" });
  assert.equal(await supprimerNote(ADRESSE, "jeton-chloe", { projet, id }), undefined);
});

test("« Métadonnées seulement » et « Aucun » : le texte des autres notes ne quitte plus le serveur", { timeout: 20_000 }, async (t) => {
  const { projet, principale, bilan, charte } = await preparer(t);
  const connexion = connecter(t, "benoit", projet, bilan);
  await connexion.attendreEtat("read-write");
  connexion.provider.document.getText("contenu").insert(0, "---\ntype: rencontre\ndate: 2026-12-10\nresponsable: Benoît Roy\nmots-clés: [secret]\n---\n\nPhrase confidentielle.\n");
  while (connexion.provider.hasUnsyncedChanges) await attendre(20);
  const chercher = async (id) => (await demanderRecherche(ADRESSE, `jeton-${id}`, "confidentielle")).notes.length;
  assert.equal(await chercher("chloe"), 1);

  assert.equal(await regler("alice", "titre"), undefined);
  const espace = await lister("chloe");
  assert.deepEqual(espace.notes.map(({ nom }) => nom), ["Charte"], "ses notes seulement");
  const [{ modification, ...fermee }] = espace.fermees;
  assert.equal(espace.fermees.length, 1, "sans la note principale");
  assert.deepEqual(fermee, { id: bilan, nom: "Bilan", type: "rencontre", date: "2026-12-10", responsable: "Benoît Roy", responsables: ["Benoît Roy"], niveau: "titre" });
  assert.deepEqual(Object.keys(modification), ["date"]);
  assert.deepEqual(new Set(espace.inaccessibles), new Set([principale, bilan]));
  assert.deepEqual(espace.suivi, {});
  assert.equal((await ouvrir("chloe", projet, bilan)).refus, true);
  assert.equal((await demanderNote(ADRESSE, "jeton-chloe", { projet, nom: "Bilan" })).refus, true, "par son nom aussi");
  assert.deepEqual([await chercher("chloe"), await chercher("benoit"), await chercher("alice")], [0, 1, 1]);
  await connecter(t, "chloe", projet, bilan).attendreEtat("refus");
  assert.equal((await lister("alice")).notes.length, 3);

  assert.equal(await regler("alice", "invisible"), undefined);
  const apres = await lister("chloe");
  assert.deepEqual([apres.notes.map(({ nom }) => nom), apres.fermees], [["Charte"], []]);
  assert.equal((await ouvrir("chloe", projet, charte)).nom, "Charte");

  // Rien n'est supprimé : un niveau plus ouvert redonne tout.
  assert.equal(await regler("alice", "ecriture"), undefined);
  assert.deepEqual(lireDroits(await lister("chloe")), { Équipe: "modification", Bilan: "modification", Charte: "modification" });
  assert.equal(await chercher("chloe"), 1);
});

test("les pages suivent le droit de chaque note du groupe", () => {
  const composer = (droit, fermees = []) => ({
    id: "equipe", nom: "Équipe", sorte: "equipe", droit: "modification", suivi: {}, fermees, inaccessibles: fermees.map(({ id }) => id),
    notes: [...(droit ? [{ id: "e", nom: "Équipe", droit }] : []), { id: "c", nom: "Charte", droit: "modification", type: "" }, ...(droit ? [{ id: "b", nom: "Bilan", droit, type: "" }] : [])],
  });
  const lecture = composer("lecture");
  assert.deepEqual(["b", "c", "nouvelle"].map((id) => lireDroitNote(lecture, id)), ["lecture", "modification", "modification"]);
  assert.equal(lireDroitNote({ droit: "lecture", notes: [{ id: "a", droit: "modification" }] }, "a"), "lecture", "le droit du projet affiché passe en premier");
  const nommer = (associations) => associations.map(({ nom }) => nom);
  assert.deepEqual(nommer(listerAssociations([composer("modification")], [])), ["Groupe", "Charte", "Bilan"]);
  assert.deepEqual(nommer(listerAssociations([lecture], [])), ["Charte"], "une adresse URL va seulement dans ses notes");
  assert.deepEqual(nommer(listerAssociationsNote([lecture], [])), ["Groupe"], "une note s'ajoute encore au groupe");
  assert.deepEqual(listerAssociations([lecture], [], [{ projet: "equipe", note: "e" }]).map(({ nom, fixe }) => [nom, fixe]), [["Groupe", true], ["Charte", false]]);

  const ferme = composer(undefined, [{ id: "b", nom: "Bilan", type: "rencontre", date: "2026-12-10", responsables: ["Benoît Roy"], niveau: "titre" }]);
  assert.equal(lireDroitNote(ferme, "b"), "lecture");
  assert.deepEqual(listerNotesEquipe({ espaceEquipe: ferme }).map((note) => [note.titre, note.type, estFermee(note)]), [["Charte", "Note simple", false], ["Bilan", "Rencontre", true]]);
});
