// Vérifie la visibilité des notes pour les membres de l'équipe : réglage du propriétaire, niveau d'un projet, et ce que lit une personne qui n'y participe pas.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { HocuspocusProvider } from "@hocuspocus/provider";
import { calculerEmpreinte } from "../src/server/acces.js";
import { commenterNote, creerMandat, creerNote, creerProjet, demanderMentions, demanderNote, demanderProjets, demanderRecherche, demanderVersions, envoyerVisible, modifierAcces, modifierVisibilite, modifierVisibiliteProjet, renommerNote, restaurerNote, retirerMembre, supprimerNote } from "../src/shared/projets.js";
import { reduireTexte } from "../src/shared/reduction.js";
import { completerNiveaux, estNiveau, lireNiveau } from "../src/shared/visibilite.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";

const PORT = 4390;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
const REGISTRE = {
  personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Gagnon") },
  projets: { atelier: { nom: "Atelier", responsable: "benoit", membres: { benoit: "modification" } } },
};
const TEXTE = "---\ntype: projet\netat: En cours\n---\n\nPhrase lisible.\n\nVoir [Plan](Plan.md).\n";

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
  return donnees;
}
const lister = (id) => demanderProjets(ADRESSE, `jeton-${id}`);
const regler = (id, type, niveau) => modifierVisibilite(ADRESSE, `jeton-${id}`, { type, niveau });
const creer = async (nom, action = creerProjet) => {
  const id = randomUUID();
  return { id, projet: (await action(ADRESSE, "jeton-benoit", { id, nom, texte: TEXTE })).projet };
};

test("les niveaux inconnus sont remplacés par ceux du départ, et tous les types ont les mêmes", () => {
  const depart = { groupe: "ecriture", journal: "invisible", projets: "titre", mandats: "titre", contacts: "invisible", idees: "invisible", ressources: "invisible" };
  for (const niveaux of [undefined, null, {}, { projets: "public", autre: "note" }]) assert.deepEqual(completerNiveaux(niveaux), depart);
  assert.deepEqual(completerNiveaux({ idees: "note" }), { ...depart, idees: "note" });
  assert.deepEqual(completerNiveaux({ contacts: "ecriture" }), { ...depart, contacts: "ecriture" });
  for (const [type, niveau] of [["contacts", "public"], ["autre", "titre"], ["__proto__", "titre"], ["idees", undefined]]) assert.equal(estNiveau(type, niveau), false);
  assert.deepEqual([{}, { visibilite: "public" }, { visibilite: "invisible" }].map(lireNiveau), ["titre", "titre", "invisible"]);
});

test("le propriétaire seul choisit l'accès des membres : plus fermé, il vaut aussitôt pour tous les projets, et plus ouvert, il attend chaque responsable", { timeout: 15_000 }, async (t) => {
  const donnees = await preparer(t);
  await creer("Ancien");
  assert.match(await regler("chloe", "projets", "note"), /Seul le propriétaire/, "un administrateur");
  assert.match(await regler("benoit", "projets", "note"), /Seul le propriétaire/);
  assert.match(await regler("alice", "contacts", "public"), /incomplète/);
  assert.equal(await regler("alice", "projets", "invisible"), undefined);
  assert.equal(await regler("alice", "mandats", "note"), undefined);
  assert.equal((await lister("chloe")).equipe.visibilite.projets, "invisible", "tout membre lit le réglage");
  assert.deepEqual(JSON.parse(readFileSync(situerRegistre(donnees, "equipe"), "utf8")).visibilite, { projets: "invisible", mandats: "note" });

  await creer("Discret");
  await creer("Formation", creerMandat);
  const { autres, mandats, autresMandats } = await lister("chloe");
  assert.deepEqual(autres, [], "aucun projet n'est dans la liste, même ancien");
  assert.deepEqual([mandats.map(({ nom, droit, participe }) => [nom, droit, participe]), autresMandats], [[["Formation", "lecture", false]], []]);
  assert.doesNotMatch(JSON.stringify(await lister("chloe")), /Discret/);
  assert.ok((await lister("benoit")).projets.some(({ nom }) => nom === "Discret"), "ses participants le voient");
  assert.ok((await lister("alice")).projets.some(({ nom }) => nom === "Discret"), "le propriétaire du groupe aussi");
  const refus = await retirerMembre(ADRESSE, "jeton-chloe", { id: "benoit" });
  assert.match(refus, /responsable d'un projet que les membres ne voient pas, de « Formation »\./);
  assert.doesNotMatch(refus, /Discret/);

  // Un accès plus ouvert : l'ancien projet retrouve son niveau, et le projet créé sous « Aucun » attend son responsable.
  assert.equal(await regler("alice", "projets", "titre"), undefined);
  assert.deepEqual((await lister("chloe")).autres.map(({ nom }) => nom), ["Atelier", "Ancien"]);
  assert.equal(await regler("alice", "projets", "note"), undefined);
  const attendus = async (qui) => (await lister(qui)).projets.map(({ nom, aConfirmer }) => [nom, aConfirmer]);
  assert.deepEqual(await attendus("benoit"), [["Atelier", "note"], ["Ancien", "note"], ["Discret", "note"]]);
  assert.deepEqual((await attendus("alice")).filter(([, niveau]) => niveau), [], "le propriétaire du groupe ne confirme pas à la place du responsable");
  const ancien = (await lister("benoit")).projets.find(({ nom }) => nom === "Ancien").id;
  assert.equal(await modifierVisibiliteProjet(ADRESSE, "jeton-benoit", { projet: ancien, niveau: "note" }), undefined);
  assert.deepEqual(await attendus("benoit"), [["Atelier", "note"], ["Ancien", undefined], ["Discret", "note"]]);
  assert.deepEqual(await attendus("chloe"), [["Ancien", undefined]]);
});

test("un membre lit la note d'un projet visible, et aucune autre note de ce projet", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  const { id, projet } = await creer("Guide");
  const plan = randomUUID();
  await creerNote(ADRESSE, "jeton-benoit", { projet, id: plan, nom: "Plan" });
  const changer = (qui, niveau, cible = projet) => modifierVisibiliteProjet(ADRESSE, `jeton-${qui}`, { projet: cible, niveau });
  assert.match(await changer("chloe", "note"), /Seul le responsable/);
  assert.match(await changer("benoit", "public"), /incomplète/);
  assert.equal((await demanderNote(ADRESSE, "jeton-chloe", { projet, id })).refus, true);
  assert.equal(await changer("benoit", "note"), undefined);
  assert.equal((await demanderNote(ADRESSE, "jeton-chloe", { projet, id })).refus, true, "un niveau plus ouvert que celui du groupe n'a pas d'effet");
  assert.equal(await regler("alice", "projets", "note"), undefined);

  const { projets, autres } = await lister("chloe");
  assert.deepEqual(projets.map(({ nom, droit, participe, estResponsable, notes }) => [nom, droit, participe, estResponsable, notes.map((note) => note.nom)]), [["Guide", "lecture", false, false, ["Guide"]]]);
  assert.deepEqual([projets[0].fusions, projets[0].suppressions, autres.map(({ nom }) => nom)], [[], [], ["Atelier"]]);
  assert.deepEqual(await demanderNote(ADRESSE, "jeton-chloe", { projet, nom: "guide" }), { id, nom: "Guide" });
  for (const note of [{ projet, id: plan }, { projet, nom: "Plan" }, { projet, nom: "Absente" }]) assert.equal((await demanderNote(ADRESSE, "jeton-chloe", note)).refus, true);
  assert.deepEqual((await demanderRecherche(ADRESSE, "jeton-chloe", "lisible")).notes.length, 1);
  assert.deepEqual((await demanderRecherche(ADRESSE, "jeton-chloe", "plan")).notes.map((note) => note.id), [id], "« Plan » elle-même n'est pas trouvée");
  assert.deepEqual((await demanderMentions(ADRESSE, "jeton-chloe", { projet, id })).mentions, []);
  assert.ok((await demanderVersions(ADRESSE, "jeton-chloe", { projet, id })).versions, "un membre voit l'historique de la note qu'il lit");
  assert.ok((await demanderVersions(ADRESSE, "jeton-chloe", { projet, id: plan })).erreur, "et non celui des autres notes");
  const commentaire = { action: "ajouter", id: randomUUID(), texte: "@Benoît Roy Merci", destinataires: ["benoit", "alice"] };
  assert.equal((await commenterNote(ADRESSE, "jeton-chloe", { projet, id }, commentaire)).conversations[0].commentaires[0].destinataires.length, 2, "tous les membres lisent la note");
  assert.deepEqual((await lister("benoit")).notifications.map((avis) => [avis.projet, avis.note, avis.genre]), [[projet, id, "adresse"]]);
  assert.equal((await commenterNote(ADRESSE, "jeton-chloe", { projet, id: plan }, { ...commentaire, id: randomUUID() })).statut, 403);
  assert.ok(await renommerNote(ADRESSE, "jeton-chloe", { projet, id, nom: "Autre" }), "lecture seulement");

  // Une fenêtre de Chloé est ouverte au moment où la note redevient invisible.
  const connexion = new HocuspocusProvider({ url: ADRESSE, name: `${projet}/${id}`, token: "jeton-chloe" });
  t.after(() => connexion.destroy());
  await new Promise((resoudre) => connexion.on("synced", resoudre));
  assert.equal(connexion.authorizedScope, "readonly");
  const fermeture = new Promise((resoudre) => connexion.on("close", resoudre));
  assert.equal(await changer("alice", "invisible"), undefined, "le propriétaire du groupe");
  await fermeture;
  assert.doesNotMatch(JSON.stringify(await lister("chloe")), /Guide/);

  // Un changement d'accès conserve le niveau, et une participante a tout le projet.
  await modifierAcces(ADRESSE, "jeton-benoit", { projet, personnes: ["chloe"], droit: "lecture" });
  const [recu] = (await lister("chloe")).projets;
  assert.deepEqual([recu.visibilite, recu.participe, recu.notes.length], ["invisible", undefined, 2]);
  assert.equal(await changer("benoit", "titre", "atelier"), undefined, "projet inscrit dans acces.json");
});

test("une note supprimée d'un projet visible n'est ni annoncée, ni trouvée, ni restaurable par un membre qui n'y participe pas", { timeout: 15_000 }, async (t) => {
  await preparer(t);
  const { projet } = await creer("Guide");
  const plan = randomUUID();
  await creerNote(ADRESSE, "jeton-benoit", { projet, id: plan, nom: "Plan réservé" });
  await regler("alice", "projets", "note");
  await modifierVisibiliteProjet(ADRESSE, "jeton-benoit", { projet, niveau: "note" });
  assert.equal(await supprimerNote(ADRESSE, "jeton-benoit", { projet, id: plan }), undefined);
  assert.doesNotMatch(JSON.stringify(await lister("chloe")), /Plan réservé/);
  assert.ok(!JSON.stringify(await lister("chloe")).includes(plan));
  assert.deepEqual((await demanderRecherche(ADRESSE, "jeton-chloe", "réservé")).notes, []);
  assert.ok((await demanderNote(ADRESSE, "jeton-chloe", { projet, id: plan })).erreur);
  assert.ok((await restaurerNote(ADRESSE, "jeton-chloe", { projet, id: plan })).erreur);

  // Un participant en lecture apprend la suppression, sans la description de la note.
  await modifierAcces(ADRESSE, "jeton-benoit", { projet, personnes: ["chloe"], droit: "lecture" });
  assert.deepEqual((await lister("chloe")).projets[0].suppressions.map(Object.keys), [["id", "empreinte"]]);
  assert.ok((await restaurerNote(ADRESSE, "jeton-chloe", { projet, id: plan })).erreur);
  assert.equal((await restaurerNote(ADRESSE, "jeton-benoit", { projet, id: plan })).nom, "Plan réservé");
});

const IDEE = "---\ntype: idée\ncategorie: Exposition\netat: En réflexion # avis personnel\ncommentaire: Commentaire réservé\ncreation: 2026-12-01\ntags:\n  - entrevues\n---\n\nTexte réservé.\n\n## Ressources\n\n- [Adresse réservée](https://exemple.org/reserve)\n";
const CONTACT = "---\ntype: contact\nprenom: Jeanne\nnom: Côté\nposte: Archiviste\nunite: Unité réservée\norganisation: \"[[Musée des sons]]\"\ncourriel: jeanne@exemple.org\n---\n\nTexte réservé.\n";

test("une note réduite contient seulement ses champs de base", () => {
  assert.equal(reduireTexte("idees", IDEE), "---\ntype: idée\ncategorie: Exposition\netat: En réflexion\ncreation: 2026-12-01\ntags:\n  - entrevues\n---\n");
  assert.equal(reduireTexte("contacts", CONTACT), '---\ntype: contact\nprenom: Jeanne\nnom: Côté\nposte: Archiviste\norganisation: "[[Musée des sons]]"\ncourriel: jeanne@exemple.org\n---\n');
  for (const texte of ["", "Texte réservé.", "Texte\n---\ntype: idée\n---\n", "---\ntype: [\n---\n", "---\ntype: idée\n", "---\n- type\n---\n", "---\ntype:\n  cache: Réservé\n---\n"]) assert.equal(reduireTexte("idees", texte), "");
  assert.equal(reduireTexte("journal", "---\r\ntype: Rencontre\r\ndate: 2026-12-01\r\n---\r\nTexte réservé."), "---\ntype: Rencontre\ndate: 2026-12-01\n---\n");
});

test("une note personnelle visible est lue par les autres membres, selon son niveau, et disparaît du serveur quand son auteur la retire", { timeout: 20_000 }, async (t) => {
  const donnees = await preparer(t);
  const source = randomUUID();
  const envoyer = (qui, demande) => envoyerVisible(ADRESSE, `jeton-${qui}`, { source, type: "idees", nom: "Carte sonore", texte: IDEE, ...demande });
  const lire = async (qui) => (await lister(qui)).espacesVisibles;
  assert.equal(await envoyer("benoit", { niveau: "note" }), undefined);
  assert.deepEqual([await lire("chloe"), (await lister("benoit")).envoyees], [[], []], "aucun accès : le serveur ne conserve rien");
  await regler("alice", "idees", "note");
  assert.match(await envoyer("benoit", { niveau: "public" }), /incomplète/);
  assert.match(await envoyer("benoit", { niveau: "note", type: "projets" }), /incomplète/);
  assert.match(await envoyer("benoit", { niveau: "public", type: "contacts" }), /incomplète/);
  assert.ok(await envoyer("benoit", { niveau: "titre", nom: "../Autre" }));

  // Le serveur réduit le texte, même si l'ordinateur ne l'a pas fait.
  assert.equal(await envoyer("benoit", { niveau: "titre" }), undefined);
  const [espace] = await lire("chloe");
  assert.deepEqual([espace.droit, espace.participe, espace.estResponsable, espace.responsable, espace.membres.map(({ nom }) => nom)], ["lecture", false, false, "Benoît Roy", ["Benoît Roy"]]);
  const [titre] = espace.notes;
  assert.deepEqual([titre.nom, titre.niveau, titre.etat, titre.categorie, titre.motsCles], ["Idées/Carte sonore", "titre", "En réflexion", "Exposition", ["entrevues"]]);
  assert.doesNotMatch(JSON.stringify(await lister("chloe")), /réservé|exemple\.org/i);
  assert.deepEqual((await demanderRecherche(ADRESSE, "jeton-chloe", "réservé")).notes, []);
  const { espacesVisibles, envoyees } = await lister("benoit");
  assert.deepEqual([espacesVisibles, envoyees], [[], [source]], "l'auteur a déjà l'original");
  assert.deepEqual((await lister("alice")).projets.map(({ nom }) => nom), ["Atelier"], "ce n'est pas un projet");

  assert.equal(await envoyer("benoit", { niveau: "note" }), undefined);
  const [ouverte] = (await lire("alice"))[0].notes;
  assert.deepEqual([ouverte.id, ouverte.niveau], [titre.id, "note"], "la même note");
  assert.equal((await demanderRecherche(ADRESSE, "jeton-alice", "réservé")).notes.length, 1);
  const connexion = new HocuspocusProvider({ url: ADRESSE, name: `${espace.id}/${ouverte.id}`, token: "jeton-alice" });
  t.after(() => connexion.destroy());
  await new Promise((resoudre) => connexion.on("synced", resoudre));
  assert.equal(connexion.authorizedScope, "readonly", "le propriétaire du groupe lit seulement");
  assert.ok(await renommerNote(ADRESSE, "jeton-alice", { projet: espace.id, id: ouverte.id, nom: "Idées/Autre" }));
  assert.ok(await modifierAcces(ADRESSE, "jeton-alice", { projet: espace.id, personnes: ["chloe"], droit: "modification" }));
  assert.ok(await modifierVisibiliteProjet(ADRESSE, "jeton-alice", { projet: espace.id, niveau: "invisible" }));
  assert.ok((await demanderNote(ADRESSE, "jeton-chloe", { projet: espace.id, nom: espace.nom })).erreur, "aucune note principale");

  // Le même envoi change le texte et le titre. Un autre membre ne peut pas remplacer la note.
  assert.equal(await envoyer("benoit", { niveau: "note", nom: "Carte des sons", texte: "Nouveau texte." }), undefined);
  await envoyer("chloe", { niveau: "titre", nom: "Autre note" });
  const [recu] = (await lire("alice")).find(({ responsable }) => responsable === "Benoît Roy").notes;
  assert.deepEqual([recu.id, recu.nom], [titre.id, "Idées/Carte des sons"]);
  assert.equal(connexion.document.getText("contenu").toString(), "Nouveau texte.");

  // Un niveau plus fermé crée une autre note : l'ancien texte n'est plus sur le serveur.
  await envoyer("benoit", { niveau: "titre", nom: "Carte des sons" });
  const [fermee] = (await lire("alice")).find(({ responsable }) => responsable === "Benoît Roy").notes;
  assert.notEqual(fermee.id, titre.id);
  assert.ok(!readdirSync(join(donnees, "notes", "textes")).includes(`${titre.id}.yjs`));
  assert.ok(!existsSync(join(donnees, "notes", "historique", titre.id)), "aucune version n'est conservée");
  assert.equal(await envoyer("benoit", { niveau: "invisible" }), undefined);
  assert.equal(await envoyer("benoit", { niveau: "invisible" }), undefined, "déjà retirée");
  assert.deepEqual([(await lire("alice")).map(({ responsable }) => responsable), (await lister("benoit")).envoyees], [["Chloé Gagnon"], []]);

  assert.equal(await retirerMembre(ADRESSE, "jeton-alice", { id: "chloe" }), undefined);
  assert.deepEqual(await lire("alice"), [], "au départ d'un membre, ses notes visibles sont retirées");
  assert.doesNotMatch(readFileSync(situerRegistre(donnees, "notes"), "utf8"), /Autre note/);
});

test("un accès plus fermé réduit ou retire aussitôt les copies, sans l'ordinateur de l'auteur", { timeout: 20_000 }, async (t) => {
  const donnees = await preparer(t);
  await regler("alice", "idees", "note");
  await regler("alice", "journal", "note");
  const envoyer = (type, nom, texte) => envoyerVisible(ADRESSE, "jeton-benoit", { source: randomUUID(), type, nom, texte, niveau: "note" });
  await envoyer("idees", "Carte sonore", IDEE);
  await envoyer("journal", "Rencontre", "Texte du journal.");
  const lire = async () => (await lister("chloe")).espacesVisibles.flatMap(({ notes }) => notes);
  const [avant] = await lire();
  const connexion = new HocuspocusProvider({ url: ADRESSE, name: `${(await lister("chloe")).espacesVisibles[0].id}/${avant.id}`, token: "jeton-chloe" });
  t.after(() => connexion.destroy());
  await new Promise((resoudre) => connexion.on("synced", resoudre));
  const fermeture = new Promise((resoudre) => connexion.on("close", resoudre));

  assert.equal(await regler("alice", "idees", "titre"), undefined);
  await fermeture;
  const apres = await lire();
  assert.deepEqual(apres.map(({ nom, niveau }) => [nom, niveau]).sort(), [["Idées/Carte sonore", "titre"], ["Journal/Rencontre", "note"]]);
  const reduite = apres.find(({ niveau }) => niveau === "titre");
  assert.deepEqual([reduite.etat, reduite.modification.date], ["En réflexion", avant.modification.date], "la date ne change pas");
  assert.ok(!readdirSync(join(donnees, "notes", "textes")).includes(`${avant.id}.yjs`), "l'ancien texte n'est plus sur le serveur");
  assert.deepEqual((await demanderRecherche(ADRESSE, "jeton-chloe", "réservé")).notes, []);
  await regler("alice", "idees", "invisible");
  assert.deepEqual((await lire()).map(({ nom }) => nom), ["Journal/Rencontre"]);
});

test("au niveau « Écriture », tous les membres modifient la note d'un projet, et non son titre ni ses autres notes", { timeout: 20_000 }, async (t) => {
  await preparer(t);
  const { projet, id } = await creer("Fonds sonore");
  await regler("alice", "projets", "ecriture");
  const autre = randomUUID();
  await creerNote(ADRESSE, "jeton-benoit", { projet, id: autre, nom: "Budget" });
  const trouver = async (qui) => (await lister(qui)).projets.find((element) => element.id === projet);
  assert.equal(await trouver("chloe"), undefined, "le responsable n'a pas encore confirmé");
  await modifierVisibiliteProjet(ADRESSE, "jeton-benoit", { projet, niveau: "ecriture" });
  const vu = await trouver("chloe");
  assert.deepEqual([vu.droit, vu.contribue, vu.participe, vu.notes.map((note) => note.id)], ["lecture", true, false, [id]]);
  const demanderDroit = async (note) => {
    const provider = new HocuspocusProvider({ url: ADRESSE, name: `${projet}/${note}`, token: "jeton-chloe" });
    try {
      return await new Promise((resoudre) => {
        provider.on("authenticated", ({ scope }) => resoudre(scope));
        provider.on("authenticationFailed", () => resoudre("refus"));
      });
    } finally {
      provider.destroy();
    }
  };
  assert.equal(await demanderDroit(id), "read-write");
  assert.equal(await demanderDroit(autre), "refus");
  assert.match(await renommerNote(ADRESSE, "jeton-chloe", { projet, id, nom: "Autre" }), /Seul le responsable/);
  assert.match((await creerNote(ADRESSE, "jeton-chloe", { projet, id: randomUUID(), nom: "Nouvelle" })).erreur, /refusé/);
  assert.notEqual(await modifierAcces(ADRESSE, "jeton-chloe", { projet, personnes: ["chloe"], droit: "modification" }), undefined);
});
