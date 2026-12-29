// Vérifie la copie d'avance des notes, avec un serveur Hocuspocus et un dossier temporaire.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { Server } from "@hocuspocus/server";
import { ouvrirDossiersDirects } from "./aides/dossiers-directs.js";
import { A_RELIRE } from "../src/shared/avis.js";
import { ouvrirCopies } from "../src/main/copies.js";
import { situerVersions } from "../src/server/fichiers-internes.js";
import { ouvrirNoms } from "../src/main/noms.js";

const PORT = 4396;
const droits = {}; // droit dans chaque projet. Sans droit, la connexion est refusée.
const connexions = []; // notes demandées, avec le genre de connexion
const serveur = new Server({
  port: PORT,
  address: "127.0.0.1",
  quiet: true,
  async onAuthenticate({ documentName, connectionConfig, requestParameters }) {
    connexions.push([documentName, requestParameters.has("copie")]);
    const droit = droits[documentName.split("/")[0]];
    if (!droit) throw new Error("Accès refusé");
    connectionConfig.readOnly = droit === "lecture";
  },
});
before(() => serveur.listen());
after(async () => {
  for (const note of notes.values()) await note.disconnect();
  await serveur.destroy();
});

// Note du serveur, en mémoire jusqu'à la fin des tests.
const notes = new Map();
async function lireNote(note) {
  if (!notes.has(note)) notes.set(note, await serveur.hocuspocus.openDirectConnection(note, {}));
  return notes.get(note).document.getText("contenu");
}
// Écrit dans une note, comme une autre personne.
const ecrireServeur = async (note, texte) => (await lireNote(note)).insert(0, texte);
const lireServeur = async (note) => (await lireNote(note)).toString();

// Chaque test emploie son propre projet. date : date d'enregistrement donnée par le serveur.
async function preparer(t, projet, { droit = "modification", autreServeur = false } = {}) {
  const dossier = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(dossier, { recursive: true }));
  const [textes, bases] = [join(dossier, "alice"), join(dossier, "bases")];
  const fichier = join(textes, projet, "plan.md");
  if (autreServeur) ouvrirNoms(ouvrirDossiersDirects(textes), bases, "ws://b").suivre("b", `${projet}/plan`);
  const noms = ouvrirNoms(ouvrirDossiersDirects(textes), bases, "ws://a");
  const jetes = [];
  const ouvertes = new Set();
  const copies = ouvrirCopies({
    dossiers: ouvrirDossiersDirects(textes), bases, serveur: `ws://127.0.0.1:${PORT}`, jeton: "jeton", noms,
    estOuverte: (id) => ouvertes.has(id),
    jeter: async (chemin) => { jetes.push(readFileSync(chemin, "utf8")); rmSync(chemin); },
    surChangement: () => {},
  });
  droits[projet] = droit;
  noms.suivre("a", `${projet}/plan`);
  const creerListe = (date) => [{ id: projet, notes: [{ id: "a", nom: "plan", enregistrement: date }] }];
  await ecrireServeur(`${projet}/a`, "Un. Deux.");
  await copies.synchroniser(creerListe("1"));
  return {
    copies, noms, jetes, ouvertes, fichier, note: `${projet}/a`, bases,
    synchroniser: (date) => copies.synchroniser(creerListe(date)),
    lire: () => readFileSync(fichier, "utf8"),
    lister: () => readdirSync(dirname(fichier)).filter((nom) => nom !== "plan.md"),
    aRelire: () => copies.completer({ projets: creerListe("1") }).projets[0].notes[0].aRelire,
  };
}

test("une note est copiée sans être ouverte, puis seulement si elle change", { timeout: 10_000 }, async (t) => {
  const { copies, lire, synchroniser, note } = await preparer(t, "copie", { droit: "lecture" });
  assert.equal(lire(), "Un. Deux.");
  assert.deepEqual([copies.lire("a"), copies.lire("inconnue")], ["Un. Deux.", null]);
  const demandes = () => connexions.filter(([nom]) => nom === note);
  assert.deepEqual(demandes(), [[note, true]], "connexion qui ne marque pas la note comme lue");
  await synchroniser("1");
  assert.equal(demandes().length, 1);
  await ecrireServeur(note, "Zéro. ");
  await synchroniser("2");
  assert.equal(lire(), "Zéro. Un. Deux.");
});

test("un texte écrit pendant une coupure est envoyé, et une note changée des deux côtés est à relire", { timeout: 10_000 }, async (t) => {
  const { lire, synchroniser, note, fichier, aRelire, copies } = await preparer(t, "envoi");
  writeFileSync(fichier, "Un. Deux. Trois.");
  await synchroniser("1");
  assert.equal(await lireServeur(note), "Un. Deux. Trois.");
  assert.equal(aRelire(), false);

  writeFileSync(fichier, "Un. Deux. Trois. Quatre.");
  await ecrireServeur(note, "Zéro. ");
  await synchroniser("2");
  assert.equal(lire(), "Zéro. Un. Deux. Trois. Quatre.");
  assert.equal(await lireServeur(note), lire());
  assert.equal(aRelire(), true);
  assert.equal(copies.prendreAvis("a"), A_RELIRE);
  assert.equal(aRelire(), false, "avis donné à l'ouverture de la note");
});

test("une note du groupe devenue inaccessible quitte l'appareil, mais un texte jamais envoyé y demeure", { timeout: 10_000 }, async (t) => {
  const { copies, note, fichier, jetes, ouvertes } = await preparer(t, "groupe");
  const fermer = () => copies.synchroniser([{ id: "groupe", notes: [], inaccessibles: ["a", "inconnue"] }]);
  const lireAnnonces = () => copies.completer({ projets: [] }).annonces;
  ouvertes.add("a");
  await fermer();
  assert.equal(existsSync(fichier), true, "la note est affichée : à la prochaine vérification");
  ouvertes.clear();
  await fermer();
  assert.deepEqual([existsSync(fichier), jetes, lireAnnonces()], [false, [], []], "sans passer par la corbeille, où le texte demeurerait lisible");
  assert.equal(await lireServeur(note), "Un. Deux.");
});

test("un texte jamais envoyé d'une note devenue inaccessible est conservé et annoncé", { timeout: 10_000 }, async (t) => {
  const { copies, fichier } = await preparer(t, "ferme");
  writeFileSync(fichier, "Un. Deux. Jamais envoyé.");
  await copies.synchroniser([{ id: "ferme", notes: [], inaccessibles: ["a"] }]);
  const [copie] = readdirSync(dirname(fichier));
  assert.equal(readFileSync(join(dirname(fichier), copie), "utf8"), "Un. Deux. Jamais envoyé.");
  const [annonce] = copies.completer({ projets: [] }).annonces;
  assert.match(annonce, /^Vous n'avez plus accès à la note « .*plan ». Votre texte qui n'a pas été envoyé est conservé dans « .*\.md »\.$/);
});

test("un texte refusé devient une copie datée", { timeout: 10_000 }, async (t) => {
  const { lire, lister, synchroniser, note, fichier, copies } = await preparer(t, "refus");
  droits.refus = "lecture";
  writeFileSync(fichier, "Un. Deux. Refusé.");
  await synchroniser("1");
  assert.equal(await lireServeur(note), "Un. Deux.");
  assert.equal(lire(), "Un. Deux.");
  assert.equal(readFileSync(join(dirname(fichier), lister()[0]), "utf8"), "Un. Deux. Refusé.");
  assert.match(copies.prendreAvis("a"), /^Votre texte est conservé dans « plan \(copie /);
});

test("sans y participer, l'ordinateur conserve seulement la note visible d'un projet", { timeout: 10_000 }, async (t) => {
  const { copies, noms, jetes, fichier } = await preparer(t, "visible", { droit: "lecture" });
  noms.suivre("v", "visible/visible");
  await ecrireServeur("visible/v", "Texte visible.");
  await copies.synchroniser([{ id: "visible", nom: "visible", droit: "lecture", participe: false, notes: [{ id: "v", nom: "visible", enregistrement: "1" }] }]);
  assert.deepEqual([jetes, existsSync(fichier), noms.lireNom("a") ?? null], [["Un. Deux."], false, null]);
  assert.equal(copies.lire("v"), "Texte visible.");
});

test("la note qu'un autre membre ne montre plus est effacée, sans passer par la corbeille", { timeout: 10_000 }, async (t) => {
  const espace = { id: "notes-benoit", nom: "Benoît Roy", sorte: "visibles", droit: "lecture", participe: false };
  const { copies, noms, jetes, fichier } = await preparer(t, espace.id, { droit: "lecture" });
  noms.suivre("autre", `${espace.id}/autre`);
  await ecrireServeur(`${espace.id}/autre`, "Autre texte.");
  const notes = [{ id: "autre", nom: "autre", enregistrement: "1" }];
  await copies.synchroniser([{ ...espace, notes: [{ id: "a", nom: "plan", enregistrement: "1" }, ...notes] }]);
  await copies.synchroniser([{ ...espace, notes }]);
  assert.deepEqual([existsSync(fichier), copies.lire("autre"), copies.lire("a"), jetes], [false, "Autre texte.", null, []]);
  await copies.synchroniser([], new Map([[espace.id, espace]])); // sa dernière note visible
  assert.deepEqual([copies.lire("autre"), jetes], [null, []]);
});

test("une note ouverte n'est jamais copiée ni retirée", { timeout: 10_000 }, async (t) => {
  const { lire, synchroniser, note, ouvertes, copies } = await preparer(t, "ouverte");
  ouvertes.add("a");
  await ecrireServeur(note, "Zéro. ");
  await synchroniser("2");
  await copies.synchroniser([]);
  assert.equal(lire(), "Un. Deux.");
});

test("un accès retiré place les notes dans la corbeille", { timeout: 10_000 }, async (t) => {
  const { copies, jetes, fichier, noms, bases } = await preparer(t, "retrait");
  await copies.synchroniser([], new Map([["retrait", { nom: "Retrait" }]]));
  assert.deepEqual(jetes, ["Un. Deux."]);
  assert.equal(existsSync(dirname(fichier)), false);
  assert.equal(existsSync(situerVersions(bases, "retrait")), false);
  assert.deepEqual(noms.lister(), []);
  assert.deepEqual(copies.completer({}).annonces, ["Vous n'avez plus accès au projet « Retrait ». Ses notes sont supprimées de cet appareil, mais demeurent sur le serveur."]);
});

test("les copies d'un projet supprimé sont retirées sans parler d'un accès retiré", { timeout: 10_000 }, async (t) => {
  const supprime = (id) => new Map([[id, { nom: "Atlas", estSupprime: true }]]);
  const { copies, jetes, fichier } = await preparer(t, "supprime");
  await copies.synchroniser([], supprime("supprime"));
  assert.deepEqual([jetes.length, existsSync(fichier), copies.completer({}).annonces], [1, false, []]);

  // La note a changé dans sa page, après la dernière copie : le serveur a reçu ce texte.
  const recue = await preparer(t, "supprime-recu");
  writeFileSync(recue.fichier, "Un. Deux. Trois.");
  const empreintes = { [recue.noms.lister()[0]]: createHash("sha256").update("Un. Deux. Trois.").digest("hex") };
  await recue.copies.synchroniser([], new Map([["supprime-recu", { nom: "Atlas", estSupprime: true, empreintes }]]));
  assert.deepEqual([recue.jetes, recue.copies.completer({}).annonces], [["Un. Deux. Trois."], []]);

  const autre = await preparer(t, "supprime-garde");
  writeFileSync(autre.fichier, "Un. Deux. Trois.");
  await autre.copies.synchroniser([], supprime("supprime-garde"));
  assert.match(autre.copies.completer({}).annonces[0], /^Le projet « Atlas » a été supprimé\. Votre texte qui n'a pas été envoyé est conservé dans « supprime-garde/);
});

test("un texte jamais envoyé ne va pas dans la corbeille, ni les autres fichiers du dossier", { timeout: 10_000 }, async (t) => {
  const { copies, jetes, fichier, lister } = await preparer(t, "garde");
  writeFileSync(fichier, "Un. Deux. Trois.");
  writeFileSync(join(dirname(fichier), "personnel.md"), "Personnel");
  await copies.synchroniser([]);
  assert.deepEqual(jetes, []);
  assert.deepEqual(lister().map((nom) => readFileSync(join(dirname(fichier), nom), "utf8")).sort(), ["Personnel", "Un. Deux. Trois."]);
  assert.match(copies.completer({}).annonces[0], /n'a pas été envoyé est conservé dans « garde\/plan \(copie /);
});

test("un départ du groupe retire les copies sans annoncer chaque projet, sauf pour un texte jamais envoyé", { timeout: 10_000 }, async (t) => {
  const { copies, jetes, fichier } = await preparer(t, "depart");
  assert.deepEqual(copies.listerNonEnvoyees(), []);
  await copies.synchroniser([], new Map(), true);
  assert.deepEqual([jetes.length, existsSync(fichier), copies.completer({}).annonces], [1, false, []]);

  const autre = await preparer(t, "depart-garde");
  writeFileSync(autre.fichier, "Un. Deux. Trois.");
  assert.deepEqual(autre.copies.listerNonEnvoyees(), ["plan"], "la fenêtre de départ le dit avant");
  await autre.copies.synchroniser([], new Map(), true);
  assert.deepEqual(autre.jetes, []);
  assert.match(autre.copies.completer({}).annonces[0], /n'a pas été envoyé est conservé/);
});

test("un fichier employé avec un autre serveur reste sur l'ordinateur", { timeout: 10_000 }, async (t) => {
  const { copies, jetes, lire } = await preparer(t, "partage", { autreServeur: true });
  await copies.synchroniser([]);
  assert.deepEqual(jetes, []);
  assert.equal(lire(), "Un. Deux.");
  assert.deepEqual(copies.completer({}).annonces, []);
});

test("une note fusionnée va dans la corbeille, sauf un texte que le serveur n'a pas reçu", { timeout: 10_000 }, async (t) => {
  const empreinte = createHash("sha256").update("Texte fusionné").digest("hex");
  const retirer = async (projet, texte, ouverte = false) => {
    const { copies, jetes, ouvertes, fichier, lister, noms } = await preparer(t, projet);
    writeFileSync(fichier, texte);
    if (ouverte) ouvertes.add("a");
    await copies.synchroniser([{ id: projet, notes: [], fusions: [{ id: "a", empreinte }, { id: "inconnue", empreinte }] }]);
    return [jetes, lister().length, existsSync(fichier), noms.lireNom("a") !== undefined, copies.completer({}).annonces.length];
  };
  assert.deepEqual(await retirer("fusion-recue", "Texte fusionné"), [["Texte fusionné"], 0, false, false, 0]);
  assert.deepEqual(await retirer("fusion-copiee", "Un. Deux."), [["Un. Deux."], 0, false, false, 0]);
  assert.deepEqual(await retirer("fusion-perdue", "Jamais envoyé"), [[], 1, false, false, 1]);
  assert.deepEqual(await retirer("fusion-ouverte", "Texte fusionné", true), [[], 0, true, true, 0]);
});

test("une note supprimée par une autre personne va dans la corbeille, sauf un texte que le serveur n'a pas reçu", { timeout: 10_000 }, async (t) => {
  const empreinte = createHash("sha256").update("Texte supprimé").digest("hex");
  const retirer = async (projet, texte) => {
    const { copies, jetes, fichier, lister } = await preparer(t, projet);
    writeFileSync(fichier, texte);
    await copies.synchroniser([{ id: projet, notes: [], suppressions: [{ id: "a", empreinte }] }]);
    return [jetes, lister().length, copies.completer({}).annonces];
  };
  assert.deepEqual(await retirer("suppression-recue", "Texte supprimé"), [["Texte supprimé"], 0, []]);
  const [jetes, conservees, [annonce]] = await retirer("suppression-perdue", "Jamais envoyé");
  assert.deepEqual([jetes, conservees], [[], 1]);
  assert.match(annonce, /a été supprimée\. Votre texte qui n'a pas été envoyé est conservé/);
});
