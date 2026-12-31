// Vérifie les champs, les états et les priorités d'une équipe : leur forme, leur recherche, et leur modification par le serveur.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as attendre } from "node:timers/promises";
import { calculerEmpreinte } from "../src/server/acces.js";
import { completer, composerChamps, composerEtats, corrigerReglages, creerCle, employerListes, estModifiee, estArchiveSuivi, estPresent, listerChampsCreation, listerChampsNote, listerDisposition, listerEtats, listerPredefinis, LIVREES, nommerAttribution, nommerValeur, reunirChamps, SANS_CHAMP, trouverEtat, trouverPremierEtat, verifierReglages } from "../src/shared/listes-equipe.js";
import { creerProjet, demanderProjets, demanderRecherche, demanderUsages, modifierReglages } from "../src/shared/projets.js";
import { lireSuivi, lireTextesProprietes } from "../src/shared/suivi.js";
import { situerRegistre } from "../src/server/fichiers-serveur.js";
import { remplacerFichier } from "../src/server/conservation.js";

const { projets: PROJETS } = LIVREES;
const VOLET = { cle: "volet", nom: "Volet", type: "Sélection unique", valeurs: [{ nom: "Formation", anciens: ["Enseignement"] }, { nom: "Édition" }] };
const avecChamps = (...champs) => ({ projets: { champs: [...PROJETS.champs, ...champs] } });
const avecEtats = (etats) => ({ projets: { etats } });
const renommer = (ancien, nom) => PROJETS.etats.map((etat) => (etat.nom === ancien ? { ...etat, nom, anciens: [ancien] } : etat));
const verifier = (reglages, avant) => verifierReglages(corrigerReglages(reglages), avant);

test("les listes livrées sont valides, et une liste absente est la liste livrée", () => {
  assert.equal(verifier(LIVREES), "");
  const { projets, mandats } = completer();
  assert.deepEqual([projets.champs[0], mandats], [{ cle: "attribution", nom: "Attribution", type: "Sélection unique", membres: true, valeurs: [] }, LIVREES.mandats]);
  assert.deepEqual(projets.champs.slice(1).map(({ cle }) => cle), ["demandeur", "client", "role", "volet", "secteur", "stats_rcs", "commentaire"], "avec ceux d'une version précédente");
  assert.deepEqual(completer(avecChamps(VOLET)).projets.etats, PROJETS.etats);
  assert.equal(corrigerReglages("texte"), null);
  assert.equal(corrigerReglages({ projets: { champs: "volet" } }), null);
  assert.equal(corrigerReglages({ projets: { etats: [null] } }), null);
});

test("les noms sont corrigés, et un ancien nom repris par un autre élément le désigne", () => {
  const { projets } = corrigerReglages({ inconnu: 1, projets: { champs: [{ ...VOLET, nom: "  Volet  un ", autre: 1, valeurs: [...VOLET.valeurs, { nom: "Enseignement" }] }] } });
  assert.deepEqual(projets.champs, [{ cle: "volet", nom: "Volet un", type: "Sélection unique", valeurs: [{ nom: "Formation" }, { nom: "Édition" }, { nom: "Enseignement" }] }]);
});

test("une liste qui perdrait une donnée ou un effet est refusée", () => {
  const cas = [
    [avecChamps({ ...VOLET, nom: " " }), /vide/],
    [avecChamps({ ...VOLET, nom: "client" }), /déjà/],
    [avecChamps({ ...VOLET, valeurs: [] }), /aucune valeur/],
    [avecChamps({ ...VOLET, valeurs: [{ nom: "Édition" }, { nom: "édition" }] }), /déjà/],
    [avecChamps({ ...VOLET, type: "Liste" }), /inconnu/],
    [avecChamps({ ...VOLET, cle: "etat" }), /métadonnée valide/],
    [avecChamps({ ...VOLET, cle: "Volet 1" }), /métadonnée valide/],
    [avecChamps(VOLET, { ...VOLET, nom: "Autre" }), /métadonnée valide/],
    [{ projets: { champs: [{ cle: "client", nom: "Client", type: "Texte" }] } }, /ne peut pas changer/],
    [{ projets: { disposition: [{ cle: "etat" }, { cle: "etat" }] } }, /invalide/],
    [{ projets: { disposition: [{ cle: "etat", nom: "client" }] } }, /déjà/],
    [avecEtats([...PROJETS.etats, { nom: "En retard", effet: "archive" }]), /calculé/],
    [avecEtats([...PROJETS.etats, { nom: "Suspendu", effet: "pause" }]), /inconnu/],
    [avecEtats(PROJETS.etats.filter(({ effet }) => effet !== "archive")), /Archive le projet/],
    [avecEtats(PROJETS.etats.map((etat) => (etat.effet === "archive" ? { ...etat, retire: true } : etat))), /Archive le projet/],
    [avecEtats(PROJETS.etats.filter(({ effet }) => effet !== "nouveau")), /Par défaut/],
    [{ mandats: { etats: [{ nom: "Actif", effet: "en cours" }] } }, /inconnu/],
    [{ projets: { priorites: [] } }, /vide/],
  ];
  for (const [reglages, attendu] of cas) assert.match(verifier(reglages), attendu);
  assert.match(verifier(avecChamps({ ...VOLET, type: "Texte" }), avecChamps(VOLET)), /ne peut pas changer/);
  assert.equal(verifier(avecChamps(VOLET), avecChamps(VOLET)), "");
  assert.equal(verifier({ projets: { champs: PROJETS.champs.map((champ) => ({ ...champ, masque: true })) } }), "");
  assert.equal(verifier(avecEtats(PROJETS.etats.filter(({ effet }) => !["en cours", "attente"].includes(effet)))), "", "seuls l'état d'un nouveau projet et l'archivage sont nécessaires");
});

test("« Attribution » est livré sans valeur, et reprend le champ qu'un groupe avait attribué aux membres", (t) => {
  const champ = { cle: "specialite", nom: "Spécialité", type: "Sélection unique", membres: true, valeurs: [{ nom: "Son", anciens: ["Audio"] }, { nom: "Externe", projetsSeulement: true }] };
  const verifier = (cible, ...champs) => verifierReglages(corrigerReglages({ [cible]: { champs: [...LIVREES[cible].champs, ...champs] } }), {});
  assert.equal(verifier("projets", champ), "");
  assert.match(verifier("mandats", champ), /ne peut pas être attribué/);
  assert.match(verifier("projets", { ...champ, type: "Sélection multiple" }), /ne peut pas être attribué/);
  assert.match(verifier("projets", champ, { ...champ, cle: "autre", nom: "Autre" }), /Un seul champ/);
  assert.match(verifier("projets", { ...champ, valeurs: [champ.valeurs[1]] }), /disponible pour les membres/);
  assert.equal(verifier("projets", { ...champ, valeurs: [] }), "", "un groupe peut n'avoir aucune attribution");
  assert.match(verifier("projets", { ...champ, membres: undefined, valeurs: [] }), /aucune valeur/);

  // Le champ d'une équipe conserve sa propriété et ses valeurs, en tête et sous le nom fourni. Un champ ordinaire n'est jamais remplacé.
  const lire = (...champs) => completer(corrigerReglages({ projets: { champs: [...PROJETS.champs, ...champs] } })).projets.champs;
  assert.deepEqual([lire(champ)[0], lire(champ).length], [{ ...champ, nom: "Attribution" }, PROJETS.champs.length + 1]);
  assert.deepEqual(lire({ ...champ, cle: "attribution", membres: undefined })[0].valeurs.map(({ nom }) => nom), ["Son", "Externe"]);
  assert.deepEqual(lire({ cle: "attribution", nom: "Attribué à", type: "Texte" }).map(({ cle }) => cle), ["attribution_2", ...PROJETS.champs.map(({ cle }) => cle), "attribution"]);

  // Les mandats emploient ce champ, sans les valeurs réservées aux projets.
  const reglages = corrigerReglages({ projets: { champs: [...LIVREES.projets.champs, champ] } });
  assert.deepEqual(reunirChamps("mandats", completer(reglages)).map(({ cle, valeurs }) => [cle, valeurs?.map(({ nom }) => nom)]), [["specialite", ["Son"]], ["commentaire", undefined]]);
  assert.deepEqual(reunirChamps("mandats", completer({})), LIVREES.mandats.champs);
  for (const autre of [{ cle: "x", nom: "attribution" }, { cle: "specialite", nom: "X" }]) {
    const mandats = { champs: [...LIVREES.mandats.champs, { ...autre, type: "Texte" }] };
    assert.match(verifierReglages(corrigerReglages({ ...reglages, mandats }), {}), /Les mandats ont déjà le champ « Attribution »/);
  }

  t.after(() => employerListes());
  const nommer = (attribution) => nommerAttribution({ profil: { attribution } });
  assert.equal(nommer("Son"), undefined, "aucun champ attribué");
  employerListes({ projets: { champs: [champ] } });
  assert.deepEqual([listerChampsNote("projets")[0].cle, listerChampsNote("mandats")[0].cle], ["specialite", "specialite"]);
  assert.deepEqual(["Son", "Audio", "Externe", "Retirée", undefined].map(nommer), ["Son", "Son", undefined, undefined, undefined]);
  // Sans aucune valeur, le champ est absent des notes, sauf de celles qui en contiennent déjà une.
  employerListes();
  assert.deepEqual([listerChampsNote("projets")[0].cle, listerChampsNote("projets", { attribution: ["Son"] })[0].cle], ["demandeur", "attribution"]);
});

const nommerPresents = (cible, reglages) => listerDisposition(cible, completer(reglages)).map(({ nom }) => nom);
test("un groupe existant conserve tous ses champs, dans le même ordre", () => {
  // Sans disposition, aucun champ n'est supprimé : c'est le cas de tous les groupes créés avant ce réglage.
  assert.deepEqual([nommerPresents("projets"), nommerPresents("mandats")], [["Attribution", "État", "Échéance", "Priorité", "Demandeur", "Client", "Rôle", "Volet", "Secteur", "Statistiques", "Résumé"], ["Attribution", "État", "Résumé"]]);
  assert.deepEqual(nommerPresents("projets", avecChamps(VOLET)), ["Attribution", "État", "Échéance", "Priorité", "Demandeur", "Client", "Résumé", "Volet"]);
  assert.deepEqual([listerPredefinis("projets", completer()), listerPredefinis("mandats", completer())], [[], []]);
  for (const cible of ["projets", "mandats"]) for (const [suivi, attendu] of [[{ etat: "Terminé" }, true], [{ etat: "En attente" }, false], [{}, false], [{ archive: true }, true], [{ etat: "Terminé", archive: false }, true]]) assert.equal(estArchiveSuivi(cible, suivi, completer()), attendu);
});

test("supprimer un champ n'en retire aucun autre", (t) => {
  t.after(() => employerListes());
  const nommer = (champs) => champs.map(({ nom }) => nom);
  // Retire un champ comme le fait la page : seuls les champs changent.
  const supprimer = (reglages, cle) => {
    const listes = completer(reglages);
    const suivants = corrigerReglages({ ...reglages, projets: { ...reglages?.projets, champs: composerChamps("projets", listes.projets.champs.filter((champ) => !champ.membres && champ.cle !== cle), listes) } });
    assert.equal(verifierReglages(suivants, reglages), "");
    employerListes(suivants);
    return suivants;
  };
  const sansClient = supprimer(undefined, "client");
  assert.deepEqual(nommer(listerChampsNote("projets")), ["Demandeur", "Rôle", "Volet", "Secteur", "Statistiques", "Résumé"]);
  assert.deepEqual(nommer(listerChampsCreation()), ["Demandeur", "Secteur", "Statistiques"]);
  assert.deepEqual(nommer(listerPredefinis("projets")), ["Client"]);

  // Un ancien champ supprimé quitte aussi les notes qui le contiennent. Il demeure offert après une autre suppression.
  const sansSecteur = supprimer(supprimer(sansClient, "secteur"), "demandeur");
  assert.deepEqual(nommer(listerChampsNote("projets", { secteur: ["Droit"] })), ["Rôle", "Volet", "Statistiques", "Résumé"]);
  assert.deepEqual(nommer(listerPredefinis("projets")), ["Client", "Demandeur", "Secteur"]);
  const listes = completer(sansSecteur);
  const retrouve = listerPredefinis("projets", listes).find(({ nom }) => nom === "Secteur");
  const avec = { projets: { champs: composerChamps("projets", [...listes.projets.champs.filter(({ membres }) => !membres), retrouve], listes) } };
  assert.equal(verifier(avec, sansSecteur), "");
  assert.deepEqual(completer(avec).projets.retires, []);
  assert.ok(nommerPresents("projets", avec).includes("Secteur"));
  assert.equal(verifier({ projets: { champs: [...sansSecteur.projets.champs, { cle: "secteur_2", nom: "Secteur", type: "Date" }] } }, sansSecteur), "", "un autre champ peut reprendre son nom");
});

test("un nouveau groupe n'a aucun champ, et chaque champ peut être ajouté, déplacé, renommé et supprimé", (t) => {
  t.after(() => employerListes());
  assert.equal(verifier(SANS_CHAMP), "");
  assert.deepEqual([nommerPresents("projets", SANS_CHAMP), nommerPresents("mandats", SANS_CHAMP)], [[], []]);
  const vides = completer(SANS_CHAMP);
  assert.deepEqual(listerPredefinis("projets", vides).map(({ nom }) => nom), ["Attribution", "Client", "Demandeur", "Échéance", "État", "Priorité", "Résumé"]);
  assert.deepEqual(listerPredefinis("mandats", vides).map(({ nom }) => nom), ["Attribution", "État", "Résumé"]);
  employerListes(SANS_CHAMP);
  assert.deepEqual([listerChampsNote("projets"), listerChampsNote("mandats")], [[], []]);
  assert.equal(nommerAttribution({ profil: { attribution: "Son" } }), undefined);

  const attribution = { cle: "attribution", nom: "Attribution", type: "Sélection unique", membres: true, valeurs: [{ nom: "Son" }] };
  const choisis = corrigerReglages({ projets: { champs: [attribution, VOLET], disposition: [{ cle: "volet" }, { cle: "echeance", nom: "Remise" }, { cle: "attribution", nom: "Service" }, { cle: "inconnu" }] }, mandats: { champs: [], disposition: [] } });
  assert.equal(verifier(choisis), "");
  assert.deepEqual(nommerPresents("projets", choisis), ["Volet", "Remise", "Service"]);
  employerListes(choisis);
  assert.deepEqual([estPresent("projets", "etat"), estPresent("projets", "echeance"), estPresent("mandats", "attribution")], [false, true, false]);
  assert.deepEqual(listerChampsNote("mandats", { attribution: ["Son"] }), [], "un champ supprimé n'est plus affiché, même s'il a une valeur");
  assert.equal(nommerAttribution({ profil: { attribution: "Son" } }), "Son", "les projets l'emploient encore");
});

test("sans le champ « État », la commande d'archivage le remplace", () => {
  const sans = completer(SANS_CHAMP);
  const cas = [[{}, false], [{ archive: true }, true], [{ etat: "Terminé" }, true], [{ etat: "Terminé", archive: false }, false], [{ etat: "En cours" }, false]];
  for (const cible of ["projets", "mandats"]) for (const [suivi, attendu] of cas) assert.equal(estArchiveSuivi(cible, suivi, sans), attendu);
  assert.deepEqual([lireSuivi("---\narchive: false\n---\n").archive, lireSuivi("---\narchive: true\n---\n").archive, lireSuivi("---\ntype: projet\n---\n").archive], [false, true, undefined]);
});

test("les états d'un formulaire remplacent les états affichés, et un état retiré conserve son sens", () => {
  const [commencer, cours, attente, termine] = PROJETS.etats;
  const saisir = (etat, nom = etat.nom) => ({ nom, effet: etat.effet, etat });
  const premiers = composerEtats(PROJETS.etats, [saisir(cours, "Actif"), saisir(commencer), { nom: "Suspendu", effet: "attente" }, saisir(termine)]);
  assert.deepEqual(premiers, [{ nom: "Actif", effet: "en cours", anciens: ["En cours"] }, commencer, { nom: "Suspendu", effet: "attente" }, termine, { ...attente, retire: true }, { nom: "Annulé", effet: "archive", retire: true }]);
  const [actif, ...autres] = premiers.filter(({ retire }) => !retire);
  // Un nom retiré, puis repris, revient avec ses anciens noms.
  const sansActif = composerEtats(premiers, autres.map((etat) => saisir(etat)));
  assert.equal(sansActif.find(({ nom }) => nom === "Actif").retire, true);
  const retrouve = composerEtats(sansActif, [...autres.map((etat) => saisir(etat)), { nom: "actif", effet: "en cours" }]);
  assert.deepEqual(retrouve.filter(({ nom }) => nom.toLowerCase() === "actif"), [{ ...actif, nom: "actif", anciens: ["En cours", "Actif"] }]);
  assert.equal(verifier(avecEtats(retrouve)), "");
});

test("un ancien nom, un état retiré et un état livré conservent leur sens", (t) => {
  t.after(() => employerListes());
  employerListes({ projets: { ...avecChamps(VOLET).projets, etats: [...renommer("En attente", "En veille").filter(({ nom }) => nom !== "Annulé"), { nom: "Suspendu", effet: "attente", retire: true }] } });
  assert.deepEqual(["En attente", "en veille", "Suspendu", "Annulé", "Autre", "", undefined].map((nom) => trouverEtat("projets", nom)?.effet), ["attente", "attente", "attente", "archive", undefined, undefined, undefined]);
  assert.deepEqual(listerEtats("projets").map(({ nom }) => nom), ["À commencer", "En cours", "En veille", "Terminé"]);
  assert.equal(trouverPremierEtat("projets"), "À commencer");
  assert.deepEqual(["Enseignement", "formation", "Autre"].map((valeur) => nommerValeur(VOLET, valeur)), ["Formation", "Formation", "Autre"]);
  assert.deepEqual([estModifiee("projets", "champs"), estModifiee("projets", "priorites"), estModifiee("mandats", "champs")], [true, false, false]);
  employerListes({ projets: { champs: PROJETS.champs.map((champ) => ({ ...champ, masque: champ.cle === "client" })) } });
  assert.deepEqual(reunirChamps("projets").map(({ cle }) => cle), ["demandeur", "commentaire"]);
});

test("la propriété d'un champ vient de son nom, sans en remplacer une autre", () => {
  assert.deepEqual([creerCle("Personne-ressource", []), creerCle("Œuvre  liée", []), creerCle("Volet", ["volet"]), creerCle("État", []), creerCle("日本", [])], ["personne_ressource", "oeuvre_liee", "volet_2", "etat_2", "champ"]);
});

test("le suivi contient les champs demandés, et la recherche emploie leur nom", () => {
  const note = "---\nvolet: Édition\nlies: [Musée, \"[[Fiche|Alice Martin]]\"]\nautre: 1\nclient: Musée\n---\n";
  const suivi = lireSuivi(note, ["volet", "lies", "absent"]);
  assert.deepEqual(suivi.champs, { volet: ["Édition"], lies: ["Musée", "Alice Martin"] });
  assert.equal(lireSuivi(note).champs, undefined);
  assert.deepEqual(lireTextesProprietes(suivi, [{ ...VOLET, nom: "Domaine" }]).map(({ libelle, texte }) => `${libelle} : ${texte}`), ["Client : Musée", "Domaine : Édition"]);
});

const PORT = 4417;
const ADRESSE = `ws://127.0.0.1:${PORT}`;
test("le serveur accepte les réglages du propriétaire et des administrateurs, et refuse une demande dépassée", async (t) => {
  const donnees = mkdtempSync(join(tmpdir(), "portulan-"));
  t.after(() => rmSync(donnees, { recursive: true }));
  const personne = (id, nom) => ({ nom, empreinte: calculerEmpreinte(`jeton-${id}`) });
  const ecrire = (nom, contenu) => remplacerFichier(join(donnees, "registres", nom), JSON.stringify(contenu));
  ecrire("acces.json", { personnes: { alice: personne("alice", "Alice Martin"), benoit: personne("benoit", "Benoît Roy"), chloe: personne("chloe", "Chloé Gagnon") }, projets: {} });
  ecrire("equipe.json", { nom: "Archives orales", proprietaire: "alice", administrateurs: ["benoit"], retires: [], visibilite: { journal: "invisible" } });
  const serveur = spawn(process.execPath, [join(import.meta.dirname, "..", "src", "server", "serveur.js")], { env: { ...process.env, PORT, DONNEES: donnees } });
  let journal = "";
  serveur.stdout.on("data", (texte) => { journal += texte; });
  t.after(async () => { serveur.kill(); await once(serveur, "exit"); });
  while (!journal.includes("Serveur prêt")) await attendre(20);

  const lire = async (id) => (await demanderProjets(ADRESSE, `jeton-${id}`)).equipe.reglages;
  assert.deepEqual(await lire("chloe"), {});
  const premiers = avecChamps(VOLET);
  assert.match(await modifierReglages(ADRESSE, "jeton-chloe", { avant: {}, reglages: premiers }), /Seuls/);
  assert.equal(await modifierReglages(ADRESSE, "jeton-benoit", { avant: {}, reglages: premiers }) ?? "", "");
  assert.deepEqual(await lire("chloe"), premiers, "tout membre les lit");
  assert.match(await modifierReglages(ADRESSE, "jeton-alice", { avant: {}, reglages: {} }), /Une autre personne/);
  assert.match(await modifierReglages(ADRESSE, "jeton-alice", { avant: premiers, reglages: avecChamps({ ...VOLET, type: "Texte" }) }), /ne peut pas changer/);
  assert.equal(await modifierReglages(ADRESSE, "jeton-alice", { avant: premiers, reglages: { ...premiers, mandats: { etats: LIVREES.mandats.etats } } }) ?? "", "");
  assert.deepEqual(JSON.parse(readFileSync(situerRegistre(donnees, "equipe"), "utf8")).visibilite, { journal: "invisible" }, "les autres clés ne changent pas");
  assert.deepEqual((await demanderRecherche(ADRESSE, "jeton-alice", "édition")).notes, []);

  const texte = "---\ntype: projet\netat: En cours\npriorite: 2\nvolet: Édition\nresponsable: Alice Martin\n---\n";
  assert.equal((await creerProjet(ADRESSE, "jeton-alice", { id: randomUUID(), nom: "Guide", texte })).erreur, undefined);
  assert.deepEqual((await demanderUsages(ADRESSE, "jeton-benoit")).projets, { champs: { etat: 1, priorite: 1, volet: 1 }, valeurs: { volet: { "Édition": 1 } }, etats: { "En cours": 1 }, priorites: { 2: 1 } }, "un administrateur voit le nombre, sans participer au projet");
  assert.equal(await demanderUsages(ADRESSE, "jeton-chloe"), undefined);
});

test("un groupe qui a conservé le nom « Commentaire » affiche « Résumé », sauf s'il a déjà un champ de ce nom", () => {
  const nommer = (...champs) => completer({ idees: { champs } }).idees.champs.map(({ cle, nom }) => [cle, nom]);
  const ancien = { cle: "commentaire", nom: "Commentaire", type: "Texte" };
  assert.deepEqual(nommer(ancien), [["commentaire", "Résumé"]]);
  assert.deepEqual(nommer({ ...ancien, nom: "Remarque" }), [["commentaire", "Remarque"]]);
  assert.deepEqual(nommer({ cle: "resume", nom: "Résumé", type: "Texte" }, ancien), [["resume", "Résumé"], ["commentaire", "Commentaire"]]);
});
