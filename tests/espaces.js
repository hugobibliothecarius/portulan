// Vérifie les espaces qu'un groupe ajoute, renomme et supprime : ce que le serveur conserve, le dossier des notes, leurs champs et la liste de la page.
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { setTimeout as attendre } from "node:timers/promises";
import { calculerEmpreinte } from "../src/server/acces.js";
import { remplacerFichier } from "../src/server/conservation.js";
import { ouvrirDossiers } from "../src/server/dossiers.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";
import { ouvrirLocales } from "../src/main/locales.js";
import { chercherNotes, employerChamps, lireRecherche } from "../src/shared/chercher.js";
import { abregerEspaces, composerEspaces, estAjoute, listerAjoutes, listerEspaces, listerReglables, lireSortePage, nommerSorte, reunirNotes, trouverPage } from "../src/shared/espace.js";
import { completer, conserverEspaces, corrigerReglages, effacerEspaces, employerListes, reunirChamps, verifierConservation, verifierReglages } from "../src/shared/listes-equipe.js";
import { decrireNoteEspace, listerChampsEspace, retenirNotesEspace, trierNotesEspace } from "../src/shared/notes-espace.js";
import { demanderProjets, demanderRecherche, demanderSynchronisation, demanderUsages, envoyerVisible, modifierReglages, modifierVisibilite, reglerSynchronisation } from "../src/shared/projets.js";

const CLE = "espace-0a1b2c3d";
const ETAT = { cle: "etat_2", nom: "État", type: "Sélection unique", valeurs: [{ nom: "En vigueur" }, { nom: "En révision" }] };
const REVISION = { cle: "date_de_revision", nom: "Date de révision", type: "Date" };
const PROCEDURES = { espaces: [{ cle: "journal" }, { cle: "projets" }, { cle: CLE, nom: "Procédures" }], [CLE]: { champs: [ETAT, REVISION], disposition: [{ cle: "etat_2" }, { cle: "date_de_revision" }] } };
const TEXTE = "---\ntype: Procédures\ncreation: 2026-12-01\netat_2: En vigueur\ndate_de_revision: 2027-03-15\n---\n\nPréparer le microphone.\n";

test("un groupe place, renomme, supprime et ajoute des espaces, et les espaces qu'il n'a pas nommés demeurent", (t) => {
  t.after(() => employerListes());
  employerListes({ espaces: [{ cle: CLE, nom: "Procédures" }, { cle: "idees", nom: "Pistes" }, { cle: "contacts", retire: true }] });
  assert.deepEqual(listerEspaces().map(({ nom, dossier }) => [nom, dossier]), [["Procédures", "Procédures"], ["Pistes", "Pistes"], ["Journal", "Journal"], ["Projets", "Projets"], ["Mandats", "Mandats"], ["Ressources", "Ressources"]]);
  assert.deepEqual([listerAjoutes().length, nommerSorte("Idées"), nommerSorte(CLE), nommerSorte("espace-ffffffff")], [1, "Pistes", "Procédures", "Espace inconnu"]);
  const [pathname, search] = trouverPage(CLE).split("?");
  assert.equal(lireSortePage({ pathname: `/src/renderer/${pathname}`, search: `?${search}` }), CLE);
  assert.deepEqual([CLE, "espace-1", "Idées", undefined].map(estAjoute), [true, false, false, false]);
});

test("un nom vide, réservé ou déjà pris est refusé, et le Journal ne se supprime pas", () => {
  const verifier = (espaces) => verifierReglages(corrigerReglages({ espaces }), {});
  assert.equal(verifier([{ cle: CLE, nom: "Procédures" }]), "");
  assert.match(verifier([{ cle: CLE, nom: "  " }]), /vide/);
  assert.match(verifier([{ cle: CLE, nom: "archives" }]), /réservé/);
  assert.match(verifier([{ cle: CLE, nom: "idées" }]), /déjà dans la liste/);
  assert.match(verifier([{ cle: CLE, nom: "Contacts" }, { cle: "contacts", retire: true }]), /espace supprimé/);
  assert.match(verifier([{ cle: "journal", retire: true }]), /ne peut pas être supprimé/);
  assert.match(verifier([{ cle: "autre", nom: "Autre" }]), /clé/);
  assert.match(verifierReglages(corrigerReglages({ [CLE]: PROCEDURES[CLE] }), {}), /inconnu/);
});

test("une version précédente de Portulan n'efface aucun espace", () => {
  assert.deepEqual(conserverEspaces({ projets: { champs: [] } }, PROCEDURES), { ...PROCEDURES, projets: { champs: [] } });
  assert.deepEqual(conserverEspaces({ espaces: [{ cle: "journal" }] }, PROCEDURES).espaces, [{ cle: "journal" }, { cle: CLE, nom: "Procédures", retire: true }]);
});

test("un espace ajouté puis supprimé sans aucune note est effacé, et son nom est libre", () => {
  const supprime = { ...PROCEDURES, espaces: [{ cle: "journal" }, { cle: "contacts", retire: true }, { cle: CLE, nom: "Procédures", retire: true }] };
  assert.deepEqual(effacerEspaces(supprime, () => false), supprime, "il a des notes");
  const efface = effacerEspaces(supprime, () => true);
  assert.deepEqual(efface.espaces, [{ cle: "journal" }, { cle: "contacts", retire: true }, { cle: CLE, nom: "Procédures", retire: true, efface: true }], "un espace fourni n'est jamais effacé");
  assert.equal(efface[CLE], undefined, "ses champs sont effacés");
  assert.ok(!listerReglables(efface).some(({ cle }) => cle === CLE));

  const AUTRE = "espace-ffffffff";
  const nouveau = corrigerReglages({ espaces: abregerEspaces([...listerReglables(efface), { cle: AUTRE, nom: "Procédures" }], efface) });
  assert.equal(verifierReglages(nouveau, efface), "");
  assert.deepEqual(conserverEspaces(nouveau, efface).espaces.find(({ cle }) => cle === CLE), efface.espaces[2]);
  const noms = Object.fromEntries(composerEspaces(nouveau).map(({ cle, dossier }) => [cle, dossier]));
  assert.deepEqual([noms[AUTRE], noms[CLE]], ["Procédures", "Procédures (0a1b2c3d)"], "une note demeurée sur un appareil conserve son dossier");

  const ancienne = conserverEspaces({ espaces: [{ cle: CLE, nom: "Procédures", retire: true }] }, efface);
  assert.equal(ancienne.espaces[0].efface, true, "une version précédente n'envoie pas la marque");
  assert.equal(conserverEspaces({ espaces: [{ cle: CLE, nom: "Procédures", retire: true, efface: true }] }, PROCEDURES).espaces[0].efface, undefined, "seul le serveur efface");
  assert.deepEqual(conserverEspaces({ espaces: [{ cle: CLE, nom: "Procédures" }] }, efface).espaces, [{ cle: CLE, nom: "Procédures" }], "un profil peut le ramener");
});

function preparerDossiers(t) {
  const racine = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(racine, { recursive: true, force: true }));
  const [textes, bases] = ["textes", "bases"].map((nom) => join(racine, nom));
  for (const dossier of [textes, bases]) mkdirSync(dossier);
  const composer = (reglages) => ({ projets: [{ id: "guide", nom: "Guide", notes: [] }], equipe: { reglages } });
  return { textes, bases, composer, ouvrir: (reglages) => ouvrirDossiers({ textes, bases, liste: composer(reglages) }), existe: (chemin) => existsSync(join(textes, chemin)), lire: (chemin) => readFileSync(join(textes, chemin), "utf8") };
}

test("un serveur plus ancien, qui ne conserve pas les espaces, est annoncé", () => {
  const avec = { equipe: { reglages: { espaces: PROCEDURES.espaces } } };
  const sans = { equipe: { reglages: {} } };
  assert.match(verifierConservation(PROCEDURES, sans), /serveur doit être mis à jour/);
  assert.equal(verifierConservation(PROCEDURES, avec), "");
  assert.equal(verifierConservation({ projets: {} }, sans), "", "la demande ne change aucun espace");
  assert.equal(verifierConservation(PROCEDURES, { ...sans, erreur: "Hors ligne" }), "", "la liste conservée sur l'ordinateur précède la demande");
  assert.equal(verifierConservation(PROCEDURES, null), "");
});

test("les notes d'un espace ajouté sont dans son dossier, qui suit son nom avec les liens", (t) => {
  const { textes, bases, composer, ouvrir, existe, lire } = preparerDossiers(t);
  const dossiers = ouvrir(PROCEDURES);
  const locales = ouvrirLocales({ dossiers, bases, jeter: async () => {} });
  const espace = composerEspaces(PROCEDURES).find(({ cle }) => cle === CLE);
  const creer = (titre, entete) => locales.creerNote({ espace, titre, date: "2026-12-01", entete });
  const { id } = creer("Entrevue", "---\netat_2: En vigueur\n---\n");
  assert.match(lire("Procédures/Entrevue.md"), /^type: Procédures$[\s\S]*^etat_2: En vigueur$/m);
  assert.match(creer("entrevue").erreur, /existe déjà|déjà/);
  assert.match(locales.creerNote({ espace: { cle: "idees", nom: "Idées" }, titre: "Autre", date: "2026-12-01" }).erreur, /n'existe pas/);
  dossiers.ecrire("Hors projets/Idées/Carte", `[Entrevue](../${CLE}/Entrevue.md)\n`);
  writeFileSync(join(textes, "Procédures", "Ajoutée.md"), "Texte\n"); // par un autre logiciel
  assert.deepEqual(locales.lister().filter(({ nom }) => nom.startsWith(CLE)).map(({ nom, champs }) => [nom, champs]).sort(), [[`${CLE}/Ajoutée`, undefined], [`${CLE}/Entrevue`, { etat_2: ["En vigueur"] }]]);

  dossiers.suivre(composer({ ...PROCEDURES, espaces: [{ cle: CLE, nom: "Guides pratiques" }, { cle: "idees", nom: "Pistes" }] }));
  assert.ok(!existe("Procédures") && !existe("Idées"));
  assert.equal(lire("Pistes/Carte/Carte.md"), "[Entrevue](../../Guides%20pratiques/Entrevue.md)\n");
  assert.equal(locales.lister().find((note) => note.id === id).nom, `${CLE}/Entrevue`);
  assert.deepEqual(ouvrir({ espaces: [{ cle: CLE, nom: "Guides pratiques" }, { cle: "idees", nom: "Pistes" }] }).lister(CLE).sort(), [`${CLE}/Ajoutée`, `${CLE}/Entrevue`].sort());

  dossiers.suivre(composer({ espaces: [{ cle: CLE, nom: "Guides pratiques", retire: true }, { cle: "contacts", retire: true }] }));
  assert.ok(existe("Guides pratiques/Entrevue.md"), "les notes d'un espace supprimé demeurent");
  assert.ok(!existe("Contacts"), "un dossier vide ne demeure pas");
});

test("la page d'un espace filtre et trie d'après les champs du groupe", (t) => {
  t.after(() => { employerListes(); employerChamps([]); });
  employerListes(PROCEDURES);
  const champs = listerChampsEspace(CLE);
  assert.deepEqual(champs.map(({ nom }) => nom), ["État", "Date de révision"]);
  employerChamps(champs.map(({ cle }) => cle));
  const creer = (id, titre, autres) => ({ id, nom: `${CLE}/${titre}`, motsCles: [], modification: { date: `2026-12-0${id}` }, ...autres });
  const espace = { notes: [creer(1, "Entrevue", { champs: { etat_2: ["En vigueur"], date_de_revision: ["2027-03-15"] } }), creer(2, "Dépôt", { champs: { etat_2: ["En révision"], date_de_revision: ["2027-01-20"] } }), creer(3, "Bande", { archive: true })] };
  const liste = { nom: "Alice Martin", espacesVisibles: [{ id: "v1", responsable: "Benoît Roy", notes: [creer(4, "Accueil", { niveau: "note" })] }] };
  const notes = reunirNotes(CLE, espace, liste).map(decrireNoteEspace);
  const retenir = (filtre, portee = "toutes") => retenirNotesEspace(notes, { portee, filtre, champs });
  const titres = (retenues) => retenues.map(({ titre }) => titre);
  assert.deepEqual([titres(retenir("")), titres(retenir("", "miennes")), titres(retenir("", "archives"))], [["Entrevue", "Dépôt", "Accueil"], ["Entrevue", "Dépôt"], ["Bande"]]);
  assert.deepEqual(titres(retenir('etat_2:"En vigueur"')), ["Entrevue"]);
  assert.deepEqual(titres(retenir('responsable:"Benoît Roy"')), ["Accueil"]);
  assert.deepEqual(titres(trierNotesEspace(retenir(""), { colonne: "date_de_revision", croissant: true }, champs)), ["Dépôt", "Entrevue", "Accueil"], "une valeur absente est à la fin");
  employerChamps([]);
  assert.deepEqual(lireRecherche("etat_2:x").mots, ["etat_2:x"]);
  assert.deepEqual(lireRecherche("domaine:Idées").espaces, [{ texte: "Idées", exact: false }], "mot d'une version précédente");
});

test("les champs d'un espace se cherchent avec le texte de ses notes", () => {
  const listes = completer(PROCEDURES);
  const chercher = (mot) => chercherNotes([{ id: "Hors projets", nom: "Hors projets", notes: [{ id: "a", nom: `${CLE}/Entrevue` }] }], mot, () => TEXTE, (sorte) => reunirChamps(sorte, listes));
  assert.equal(chercher("microphone").length, 1);
  assert.match(chercher("vigueur")[0].passage.avant, /^État/);
  assert.equal(chercher("absent").length, 0);
});

const PORT = 4478;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
test("le serveur conserve un espace, son niveau d'accès de départ et les champs de ses notes", { timeout: 20_000 }, async (t) => {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  const creerPersonne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
  remplacerFichier(situerRegistre(donnees, "acces"), JSON.stringify({ personnes: { alice: creerPersonne("alice", "Alice Martin"), benoit: creerPersonne("benoit", "Benoît Roy"), chloe: creerPersonne("chloe", "Chloé Gagnon") }, projets: {} }));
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
  const regler = (qui, demande) => modifierReglages(ADRESSE, `jeton-${qui}`, demande);
  const lire = async (qui) => (await demanderProjets(ADRESSE, `jeton-${qui}`));

  assert.match(await regler("benoit", { avant: {}, reglages: PROCEDURES, niveaux: { [CLE]: "note" } }), /Seuls/);
  assert.match(await regler("chloe", { avant: {}, reglages: PROCEDURES, niveaux: { idees: "note" } }), /incomplète/, "seul le propriétaire change un niveau");
  assert.equal(await regler("chloe", { avant: {}, reglages: PROCEDURES, niveaux: { [CLE]: "note" } }), undefined);
  const { equipe } = await lire("benoit");
  assert.deepEqual([equipe.visibilite[CLE], equipe.reglages.espaces.at(-1)], ["note", { cle: CLE, nom: "Procédures" }]);
  assert.match(await regler("chloe", { avant: equipe.reglages, reglages: equipe.reglages, niveaux: { [CLE]: "ecriture" } }), /incomplète/, "l'espace existe déjà");

  const envoyer = () => envoyerVisible(ADRESSE, "jeton-benoit", { source: randomUUID(), type: CLE, niveau: "note", nom: "Entrevue", texte: TEXTE });
  assert.equal(await envoyer(), undefined);
  const [note] = (await lire("alice")).espacesVisibles[0].notes;
  assert.deepEqual([note.nom, note.champs], [`${CLE}/Entrevue`, { etat_2: ["En vigueur"], date_de_revision: ["2027-03-15"] }]);
  assert.equal((await demanderRecherche(ADRESSE, "jeton-alice", "vigueur")).notes.length, 1);

  assert.equal(await modifierVisibilite(ADRESSE, "jeton-alice", { type: CLE, niveau: "titre" }), undefined);
  const [reduite] = (await lire("alice")).espacesVisibles[0].notes;
  assert.deepEqual([reduite.nom, reduite.niveau, reduite.champs], [`${CLE}/Entrevue`, "titre", undefined], "un niveau plus fermé vaut aussitôt");

  const VIDE = "espace-11111111";
  const SYNCHRONISE = "espace-22222222";
  const LOCAL = "espace-33333333";
  const changer = async (changement, occupes) => {
    const { reglages } = (await lire("chloe")).equipe;
    assert.equal(await regler("chloe", { avant: reglages, reglages: { ...reglages, espaces: changement(reglages.espaces) }, ...(occupes && { occupes }) }), undefined);
    return Object.fromEntries((await lire("chloe")).equipe.reglages.espaces.map((espace) => [espace.cle, espace.efface]));
  };
  await changer((espaces) => [...espaces, { cle: VIDE, nom: "Erreur" }, { cle: SYNCHRONISE, nom: "Entretien" }, { cle: LOCAL, nom: "Local" }], []);
  const id = randomUUID();
  assert.equal(await reglerSynchronisation(ADRESSE, "jeton-benoit", { choix: { [SYNCHRONISE]: true } }), undefined);
  const recue = await demanderSynchronisation(ADRESSE, "jeton-benoit").ecrire({ id, nom: `${SYNCHRONISE}/Micro`, texte: "Texte", date: "2026-12-30T12:00:00Z", revision: 0 });
  assert.equal(recue.erreur, undefined);
  assert.deepEqual((await demanderUsages(ADRESSE, "jeton-chloe")).espaces, { [CLE]: 1, [SYNCHRONISE]: 1 });
  const retirer = (espaces) => espaces.map((espace) => (estAjoute(espace.cle) ? { ...espace, retire: true } : espace));
  assert.equal((await changer(retirer))[VIDE], undefined, "une version précédente n'efface rien");
  const effaces = await changer(retirer, [LOCAL]);
  assert.deepEqual([VIDE, CLE, SYNCHRONISE, LOCAL].map((cle) => effaces[cle]), [true, undefined, undefined, undefined], "une note partagée, synchronisée ou sur l'appareil conserve son espace");
  assert.equal((await changer((espaces) => [...espaces, { cle: "espace-44444444", nom: "Erreur" }], []))[VIDE], true, "le nom est libre");
});
