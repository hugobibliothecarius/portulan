// Vérifie le partage d'un projet : ce que voit une personne qui n'y participe pas, et les changements d'accès faits par le responsable.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { calculerEmpreinte } from "../src/server/acces.js";
import { creerNote, creerProjet, demanderMentions, demanderNote, demanderProjets, demanderRecherche, effacerNote, modifierAcces, nommerResponsable, renommerNote, restaurerNote, supprimerNote } from "../src/shared/projets.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4393;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const REGISTRE = JSON.stringify({
  personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Gagnon") },
  projets: { atelier: { nom: "Atelier", responsable: "alice", membres: { alice: "modification" } } },
});
const TEXTE = `---
type: projet
etat: En cours
echeance: 2027-02-07
priorite: 2
tags: [entrevues]
demandeur: "[[Jeanne Côté]]"
client: Client réservé
objectif: Objectif réservé
commentaire: Commentaire réservé
lien: https://exemple.org/reserve
---

Texte réservé.

## Documents

- [Document réservé](https://exemple.org/reserve.pdf)
`;

async function preparer(t) {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  remplacerFichier(situerRegistre(donnees, "acces"), REGISTRE);
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => {
    serveur.kill();
    await once(serveur, "exit");
    rmSync(donnees, { recursive: true });
  });
  while (!journal.includes("Serveur prêt")) await attendre(20);
  const id = randomUUID();
  const { projet } = await creerProjet(ADRESSE, "jeton-alice", { id, nom: "Guide", texte: TEXTE });
  return { donnees, id, projet };
}
const lister = (id) => demanderProjets(ADRESSE, `jeton-${id}`);

test("une personne qui ne participe pas à un projet voit seulement ce que la liste affiche", { timeout: 15_000 }, async (t) => {
  const { id, projet } = await preparer(t);
  const { projets, autres } = await lister("benoit");
  assert.deepEqual(projets, []);
  assert.deepEqual(autres.map(({ nom }) => nom), ["Atelier", "Guide"]);
  const [, { modification, ...affiche }] = autres;
  assert.match(modification.date, /^\d{4}-/);
  assert.deepEqual(Object.keys(modification), ["date"], "sans le nom de la personne");
  assert.deepEqual(affiche, {
    id: projet, nom: "Guide", visibilite: "titre", droit: null, estResponsable: false, responsable: "Alice Martin",
    membres: [{ id: "alice", nom: "Alice Martin", droit: "modification" }],
    suivi: { etat: "En cours", echeance: "2027-02-07", priorite: 2, demandeurs: ["Jeanne Côté"], motsCles: ["entrevues"] },
  });
  assert.doesNotMatch(JSON.stringify(autres), /réservé|exemple\.org/);
  assert.deepEqual((await lister("alice")).autres, []);

  assert.deepEqual(await demanderNote(ADRESSE, "jeton-benoit", { projet, id }), { erreur: "Accès refusé", refus: true });
  assert.deepEqual(await demanderNote(ADRESSE, "jeton-benoit", { projet, nom: "Guide" }), { erreur: "Accès refusé", refus: true });
  assert.deepEqual(await demanderRecherche(ADRESSE, "jeton-benoit", "réservé"), { notes: [] });
  assert.ok((await demanderMentions(ADRESSE, "jeton-benoit", { projet, id })).erreur);
});

test("un nom de projet est unique dans tout le groupe", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  const creer = (nom) => creerProjet(ADRESSE, "jeton-benoit", { id: randomUUID(), nom, texte: "" });
  assert.match((await creer("guide")).erreur, /déjà ce titre/);
  const { projet } = await creer("Balado");
  const { projets } = await lister("benoit");
  assert.equal(await renommerNote(ADRESSE, "jeton-benoit", { projet, id: projets[0].notes[0].id, nom: "Atelier" }), "Un projet a déjà ce titre.");
  assert.equal(await renommerNote(ADRESSE, "jeton-benoit", { projet, id: projets[0].notes[0].id, nom: "BALADO" }), undefined, "le projet ne se fait pas concurrence");
});

test("le responsable ajoute des personnes, change leur rôle et les retire", { timeout: 15_000 }, async (t) => {
  const { donnees, id, projet } = await preparer(t);
  const changer = (jeton, personnes, droit, cible = projet) => modifierAcces(ADRESSE, `jeton-${jeton}`, { projet: cible, personnes, droit });
  assert.match(await changer("benoit", ["benoit"], "modification"), /Seul le responsable/);
  assert.match(await changer("alice", ["zoe"], "lecture"), /plus membre/);
  assert.match(await changer("alice", ["__proto__"], "lecture"), /plus membre/);
  assert.match(await changer("alice", ["alice"], "lecture"), /conserve son accès/);
  assert.match(await changer("alice", ["alice"], null), /conserve son accès/);
  assert.match(await changer("alice", ["benoit"], "tout"), /incomplète/);
  assert.match(await changer("alice", [], "lecture"), /incomplète/);
  assert.match(await changer("alice", ["benoit"], "lecture", "inconnu"), /Seul le responsable/);
  assert.match(await changer("alice", ["benoit", "zoe"], "lecture"), /plus membre/);
  assert.equal((await lister("benoit")).projets.length, 0, "une demande refusée ne change rien");

  assert.equal(await changer("alice", ["benoit", "chloe"], "modification"), undefined);
  assert.equal(await changer("alice", ["chloe"], "lecture"), undefined);
  assert.match(await changer("benoit", ["chloe"], "modification"), /Seul le responsable/, "le rôle « Contributeur » ne suffit pas");
  const [recu] = (await lister("chloe")).projets;
  assert.deepEqual([recu.droit, recu.membres.map(({ droit }) => droit)], ["lecture", ["modification", "modification", "lecture"]]);

  // Une fenêtre de Chloé est ouverte au moment du retrait.
  const connexion = new HocuspocusProvider({ url: ADRESSE, name: `${projet}/${id}`, token: "jeton-chloe" });
  t.after(() => connexion.destroy());
  await new Promise((resoudre) => connexion.on("synced", resoudre));
  const fermeture = new Promise((resoudre) => connexion.on("close", resoudre));
  assert.equal(await changer("alice", ["chloe"], null), undefined);
  await fermeture;
  const { projets, autres } = await lister("chloe");
  assert.deepEqual([projets.length, autres.length], [0, 2], "le projet reste dans la liste du groupe");

  assert.equal(await changer("alice", ["chloe"], "lecture", "atelier"), undefined, "projet inscrit dans acces.json");
  assert.equal((await lister("chloe")).projets[0].id, "atelier");
  assert.equal(readFileSync(situerRegistre(donnees, "acces"), "utf8"), REGISTRE, "acces.json reste intact");
});

test("le responsable en nomme un autre et conserve le rôle « Contributeur »", { timeout: 15_000 }, async (t) => {
  const { projet } = await preparer(t);
  const nommer = (jeton, responsable) => nommerResponsable(ADRESSE, `jeton-${jeton}`, { projet, responsable });
  assert.match(await nommer("alice", "benoit"), /participer au projet/);
  await modifierAcces(ADRESSE, "jeton-alice", { projet, personnes: ["benoit"], droit: "lecture" });
  assert.match(await nommer("benoit", "benoit"), /Seul le responsable/);
  assert.equal(await nommer("alice", "benoit"), undefined, "une personne en lecture reçoit le rôle « Contributeur »");
  const [recu] = (await lister("alice")).projets.filter(({ id }) => id === projet);
  assert.deepEqual([recu.droit, recu.estResponsable, recu.responsable], ["modification", false, "Benoît Roy"]);
  assert.match(await nommer("alice", "alice"), /Seul le responsable/);
  assert.equal(await modifierAcces(ADRESSE, "jeton-benoit", { projet, personnes: ["alice"], droit: null }), undefined, "l'ancien responsable peut être retiré");
});

test("une note de projet est supprimée et restaurée par la personne qui l'a créée ou par le responsable du projet, mais par aucun autre contributeur", { timeout: 15_000 }, async (t) => {
  const { projet, id: principale } = await preparer(t);
  await modifierAcces(ADRESSE, "jeton-alice", { projet, personnes: ["benoit", "chloe"], droit: "modification" });
  const [id, autre] = [randomUUID(), randomUUID()];
  await creerNote(ADRESSE, "jeton-benoit", { projet, id, nom: "Parcours" });
  await creerNote(ADRESSE, "jeton-alice", { projet, id: autre, nom: "Budget" });
  const { id: liee } = await demanderNote(ADRESSE, "jeton-benoit", { projet, nom: "Haltes" }); // créée par un lien
  const lire = async (membre, note) => (await lister(membre)).projets.find((autre) => autre.id === projet).notes.find((decrite) => decrite.id === note);
  assert.equal((await lire("chloe", id)).responsable, "Benoît Roy");
  assert.deepEqual(await Promise.all(["alice", "benoit", "chloe"].map(async (membre) => (await lire(membre, id)).estResponsable)), [true, true, false]);
  assert.deepEqual([(await lire("benoit", autre)).estResponsable, (await lire("benoit", principale)).estResponsable], [false, false]);

  assert.match(await renommerNote(ADRESSE, "jeton-chloe", { projet, id, nom: "Trajets" }), /^Seuls le responsable de la note et celui du projet peuvent modifier le titre de cette note/);
  assert.equal(await renommerNote(ADRESSE, "jeton-benoit", { projet, id, nom: "Trajets" }), undefined);
  assert.equal(await renommerNote(ADRESSE, "jeton-alice", { projet, id, nom: "Parcours" }), undefined);
  assert.match(await supprimerNote(ADRESSE, "jeton-chloe", { projet, id }), /^Seuls le responsable de la note et celui du projet peuvent supprimer cette note/);
  assert.match(await supprimerNote(ADRESSE, "jeton-benoit", { projet, id: autre }), /^Seuls le responsable/);
  assert.equal(await supprimerNote(ADRESSE, "jeton-benoit", { projet, id }), undefined);
  assert.ok((await restaurerNote(ADRESSE, "jeton-chloe", { projet, id })).erreur);
  assert.equal((await restaurerNote(ADRESSE, "jeton-benoit", { projet, id })).nom, "Parcours");
  assert.equal((await lire("alice", id)).responsable, "Benoît Roy", "la restauration ne change pas le responsable");
  assert.equal(await supprimerNote(ADRESSE, "jeton-alice", { projet, id }), undefined);
  assert.equal(await effacerNote(ADRESSE, "jeton-benoit", { projet, id }), undefined);

  // Le rôle « Lecteur » ne permet plus de supprimer, même sa propre note.
  await modifierAcces(ADRESSE, "jeton-alice", { projet, personnes: ["benoit"], droit: "lecture" });
  assert.equal(await supprimerNote(ADRESSE, "jeton-benoit", { projet, id: liee }), "Accès refusé");
});
