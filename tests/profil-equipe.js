// Vérifie le profil d'une équipe : son exportation, sa lecture, et ce que son importation change.
import { test } from "node:test";
import assert from "node:assert/strict";
import { completer, corrigerReglages, employerListes, listerDisposition, LIVREES, SANS_CHAMP } from "../src/shared/listes-equipe.js";
import { comparerProfil, composerProfil, lireProfil } from "../src/renderer/profil-equipe.js";

const VOLET = { cle: "volet", nom: "Volet", type: "Sélection unique", valeurs: [{ nom: "Formation", anciens: ["Enseignement"] }, { nom: "Édition" }] };
const REGLAGES = corrigerReglages({
  projets: { champs: [...LIVREES.projets.champs.slice(0, 2), VOLET, LIVREES.projets.champs[2]], etats: [...LIVREES.projets.etats.slice(0, 4), { nom: "Annulé", effet: "archive", retire: true }] },
});
const VISIBILITE = { journal: "invisible", projets: "titre", mandats: "titre", contacts: "invisible", idees: "invisible", ressources: "invisible" };
const EQUIPE = { nom: "Archives orales", role: "proprietaire", reglages: REGLAGES, visibilite: VISIBILITE, membres: [{ nom: "Alice Martin" }] };
const comparer = (texte, equipe = EQUIPE, usages) => comparerProfil(lireProfil(texte).profil, equipe, usages);
const dire = (lignes) => lignes.map(({ nom, texte }) => `${nom} : ${texte}`);
const composer = (projets) => `profil: 1\nprojets:\n${projets}`;

test("un profil exporté puis importé ne change rien, et un autre groupe le reçoit en entier", () => {
  const texte = composerProfil(EQUIPE);
  assert.doesNotMatch(texte, /Alice|Annulé|Enseignement/);
  const meme = comparer(texte);
  assert.deepEqual([meme.ajouts, meme.modifications, meme.conserves, meme.niveaux], [[], [], [], []]);
  assert.deepEqual(completer(meme.reglages), completer(REGLAGES));

  const autre = comparer(texte, { nom: "Atelier", role: "proprietaire", reglages: {}, visibilite: { ...VISIBILITE, idees: "note" } });
  assert.deepEqual(dire(autre.ajouts), []);
  assert.deepEqual(dire(autre.modifications), ["Volet : champ, « Texte » devient « Sélection unique », 2 valeurs", "Idées : « Lecture » devient « Aucun »"]);
  assert.deepEqual(dire(autre.conserves), ["Rôle : champ", "Secteur : champ", "Statistiques : champ", "Annulé : état"]);
  assert.deepEqual(autre.reglages.projets.champs.map(({ cle }) => cle), ["attribution", "demandeur", "client", "role", "volet", "secteur", "stats_rcs", "commentaire"]);

  // Un ancien champ reconnu à son nom conserve sa propriété, donc ses valeurs dans les notes.
  const nomme = comparer(composer("  disposition: [statistiques, etat]\n  champs: [{ cle: statistiques, nom: Statistiques, type: Case à cocher }]\n"), { ...EQUIPE, reglages: {} });
  assert.deepEqual(nomme.reglages.projets.champs.filter(({ nom }) => nom === "Statistiques").map(({ cle }) => cle), ["stats_rcs"]);
});

test("l'importation ajoute et modifie, sans rien retirer", () => {
  const usages = { projets: { champs: { client: 12 }, valeurs: { volet: { "Édition": 3 } }, etats: { "En cours": 1 }, priorites: {} }, mandats: { champs: {}, valeurs: {}, etats: {}, priorites: {} } };
  const { reglages, ajouts, modifications, conserves } = comparer(composer(`  champs:
    - { cle: volet, nom: Axe, type: Sélection unique, valeurs: [Conservation, Enseignement] }
    - { cle: demandeur, nom: Demandeur, type: Personne, masque: true }
    - { nom: Année, type: Sélection unique, valeurs: [2027, 012] }
  etats:
    - { nom: À commencer, effet: nouveau }
    - { nom: En veille, effet: attente }
    - { nom: Annulé, effet: archive }
  priorites:
    - { nom: Urgent, description: Maintenant. }
`), EQUIPE, usages);
  assert.deepEqual(dire(ajouts), ["Axe : valeur « Conservation »", "Année : champ, sélection unique, 2 valeurs", "En veille : état, ne devient jamais « En retard »", "Annulé : état, archive le projet"]);
  assert.deepEqual(dire(modifications), ["Volet : champ, devient « Axe »", "Axe : valeur « Formation », devient « Enseignement »", "1 Client : devient « 1 Urgent »"]);
  assert.deepEqual(dire(conserves), ["Axe : valeur « Édition », employée dans 3 projets", "Demandeur : champ, employé dans aucun projet", "Client : champ, employé dans 12 projets", "Commentaire : champ, employé dans aucun projet", "En cours : état, employé dans 1 projet", "En attente : état, employé dans aucun projet", "Terminé : état, employé dans aucun projet",
    ...["2 Interne", "3 Différé", "4 Ultérieur", "5 Réserve", "6 Exploratoire"].map((nom) => `${nom} : priorité, employée dans aucun projet`)]);
  const { champs, etats, priorites } = reglages.projets;
  assert.deepEqual(champs.map(({ cle }) => cle), ["attribution", "demandeur", "client", "volet", "annee", "commentaire"]);
  assert.deepEqual(champs[3].valeurs, [{ nom: "Conservation" }, { nom: "Enseignement", anciens: ["Formation"] }, { nom: "Édition" }]);
  assert.deepEqual(champs[4].valeurs, [{ nom: "2027" }, { nom: "012" }]);
  assert.deepEqual(etats.map(({ nom, retire }) => [nom, retire]), [["À commencer", undefined], ["En cours", undefined], ["En attente", undefined], ["En veille", undefined], ["Terminé", undefined], ["Annulé", undefined]]);
  assert.equal(priorites.length, 6);
});

test("un profil qui nomme tous les éléments donne aussi leur ordre", () => {
  const { reglages, modifications } = comparer(composer(`  etats:
    - { nom: En cours, effet: en cours }
    - { nom: À commencer, effet: nouveau }
    - { nom: En attente, effet: attente }
    - { nom: Terminé, effet: archive }
`));
  assert.deepEqual(dire(modifications), ["États : ordre"]);
  assert.deepEqual(reglages.projets.etats.map(({ nom }) => nom), ["En cours", "À commencer", "En attente", "Terminé", "Annulé"]);
});

test("la description d'une valeur est exportée, importée, et conservée si le fichier n'en contient pas", () => {
  const decrire = (description) => corrigerReglages({ projets: { champs: [...LIVREES.projets.champs, { ...VOLET, valeurs: [{ nom: "Formation", description }, { nom: "Édition" }] }] } });
  const equipe = { ...EQUIPE, reglages: decrire(" Ateliers  et cours. ") };
  const lireValeurs = ({ reglages }) => reglages.projets.champs.find(({ cle }) => cle === "volet").valeurs;
  assert.deepEqual(lireValeurs(equipe), [{ nom: "Formation", description: "Ateliers et cours." }, { nom: "Édition" }]);
  const texte = composerProfil(equipe);
  assert.deepEqual(comparer(texte, equipe).modifications, []);
  const recu = comparer(texte, { ...EQUIPE, reglages: decrire("") });
  assert.deepEqual(dire(recu.modifications), ["Volet : description de la valeur « Formation »"]);
  assert.deepEqual(lireValeurs(recu), lireValeurs(equipe));
  assert.deepEqual(lireValeurs(comparer(composerProfil({ ...EQUIPE, reglages: decrire("") }), equipe)), lireValeurs(equipe));
  assert.match(lireProfil(composer("  champs: [{ nom: Volet, type: Sélection unique, valeurs: [{ description: Seule }] }]")).erreur, /n'est pas un profil/);
});

test("les attributions suivent le profil", () => {
  const champ = { ...VOLET, membres: true, valeurs: [{ nom: "Formation" }, { nom: "Externe", description: "Hors du groupe", projetsSeulement: true }] };
  const reglages = corrigerReglages({ projets: { champs: [...LIVREES.projets.champs, champ] } });
  const texte = composerProfil({ ...EQUIPE, reglages });
  assert.match(texte, /membres: true/);
  assert.match(texte, /projets_seulement: true/);
  const recu = comparer(texte, { ...EQUIPE, reglages: {} });
  assert.deepEqual(dire(recu.ajouts), ["Attribution : 2 valeurs"]);
  const [importes] = recu.reglages.projets.champs;
  assert.deepEqual([importes.membres, importes.valeurs[1].projetsSeulement, importes.valeurs[0].projetsSeulement], [true, true, undefined]);

  // Le champ conserve le nom fourni et la propriété de l'équipe, même si le fichier en a d'autres.
  const change = comparer(composer("  champs:\n    - { cle: axe, nom: Axe, type: Sélection unique, membres: true, valeurs: [{ nom: Formation, projets_seulement: true }, Édition] }\n"), { ...EQUIPE, reglages });
  assert.deepEqual([dire(change.ajouts), dire(change.modifications)], [["Attribution : valeur « Édition »"], ["Attribution : valeur « Formation », est offerte aux projets seulement"]]);
  assert.deepEqual([change.reglages.projets.champs[0].cle, change.reglages.projets.champs[0].nom], ["volet", "Attribution"]);
  const conserve = comparer(composer("  champs:\n    - { cle: volet, nom: Volet, type: Sélection unique, valeurs: [Formation, Externe] }\n"), { ...EQUIPE, reglages });
  assert.deepEqual(conserve.modifications, [], "ce qui est absent du fichier est conservé");
  assert.equal(conserve.reglages.projets.champs.find(({ cle }) => cle === "volet").membres, true);
});

const nommer = (cible, reglages) => listerDisposition(cible, completer(reglages)).map(({ nom }) => nom);
test("un groupe sans champ reçoit ceux du fichier, dans leur ordre et sous leur nom", (t) => {
  t.after(() => employerListes());
  const attribution = { cle: "axe", nom: "Attribution", type: "Sélection unique", membres: true, valeurs: [{ nom: "Formation" }] };
  const reglages = corrigerReglages({
    projets: { champs: [attribution, VOLET], priorites: [{ nom: "Urgent", description: "" }], disposition: [{ cle: "echeance", nom: "Remise" }, { cle: "volet" }, { cle: "priorite" }, { cle: "axe", nom: "Service" }] },
    mandats: { champs: [], disposition: [{ cle: "etat" }, { cle: "axe" }] },
  });
  const texte = composerProfil({ ...EQUIPE, reglages });
  assert.doesNotMatch(texte.split("mandats:")[0], /etats:/, "les états d'un champ supprimé ne sont pas écrits");
  assert.deepEqual([comparer(texte, { ...EQUIPE, reglages })].map(({ ajouts, modifications, conserves }) => [ajouts, modifications, conserves]), [[[], [], []]]);

  employerListes(SANS_CHAMP);
  const recu = comparer(texte, { ...EQUIPE, reglages: SANS_CHAMP });
  assert.deepEqual(dire(recu.ajouts), ["Volet : champ, sélection unique, 2 valeurs", "Remise : champ, date", "Priorité : champ, sélection unique, 1 valeur", "Service : champ, sélection unique, 1 valeur", "État : champ des mandats, sélection unique, 3 valeurs", "Service : champ des mandats, sélection unique"]);
  assert.deepEqual([recu.modifications, recu.conserves], [[], []]);
  assert.deepEqual([nommer("projets", recu.reglages), nommer("mandats", recu.reglages)], [["Remise", "Volet", "Priorité", "Service"], ["État", "Service"]]);
  assert.deepEqual(recu.reglages.projets.priorites, [{ nom: "Urgent", description: "" }]);

  // Un fichier d'une version précédente n'a pas de disposition.
  const ancien = comparer(composer("  champs:\n    - { cle: volet, nom: Volet, type: Sélection unique, valeurs: [Formation] }\n    - { cle: client, nom: Client, type: Personne, masque: true }\n  etats:\n    - { nom: Ouvert, effet: nouveau }\n    - { nom: Fermé, effet: archive }\n"), { ...EQUIPE, reglages: SANS_CHAMP });
  assert.deepEqual([nommer("projets", ancien.reglages), nommer("mandats", ancien.reglages)], [["État", "Échéance", "Volet"], []]);
  assert.deepEqual(ancien.reglages.projets.etats.filter(({ retire }) => !retire).map(({ nom }) => nom), ["Ouvert", "Fermé"]);
});

test("un champ absent du fichier est conservé, et un champ fourni peut y changer de nom", () => {
  const recu = comparer(composer("  disposition: [etat, { cle: echeance, nom: Remise }]\n"));
  assert.deepEqual(dire(recu.modifications), ["Échéance : champ, devient « Remise »"]);
  assert.deepEqual(dire(recu.conserves), ["Attribution : champ", "Priorité : champ"]);
  assert.deepEqual(nommer("projets", recu.reglages), ["Attribution", "État", "Remise", "Priorité", "Demandeur", "Client", "Volet", "Commentaire"]);
});

test("un administrateur n'applique pas la visibilité", () => {
  const { niveaux, modifications } = comparer("profil: 1\nvisibilite: { idees: note }", { ...EQUIPE, role: "administrateur" });
  assert.deepEqual([niveaux, modifications], [[], []]);
});

test("un fichier qui n'est pas un profil valide est refusé", () => {
  const cas = [["", /n'est pas un profil/], ["bonjour", /n'est pas un profil/], ["titre: Un", /n'est pas un profil/], ["profil: 2", /plus récente/], ["profil: 1\nprojets: { champs: volet }", /n'est pas un profil/],
    ["profil: 1\nprojets: [\n", /illisible, ligne \d/], ["profil: 1\nvisibilite: { idees: partout }", /niveau d.accès par défaut de « idees » est inconnu/]];
  for (const [texte, attendu] of cas) assert.match(lireProfil(texte).erreur, attendu);
  assert.match(comparer(composer("  champs: [{ cle: volet, nom: Volet, type: Texte }]")).erreur, /a le type « Sélection unique » dans le groupe, et « Texte » dans le fichier/);
  assert.match(comparer(composer("  champs: [{ cle: etat, nom: Phase, type: Texte }]")).erreur, /métadonnée valide/);
  assert.match(comparer(composer("  champs: [{ nom: Phase, type: Liste }]")).erreur, /inconnu/);
  assert.match(comparer(composer("  etats: [{ nom: Suspendu, effet: pause }]")).erreur, /inconnu/);
});

const CLE = "espace-0a1b2c3d";
const REVISION = { cle: "date_de_revision", nom: "Date de révision", type: "Date" };
const ESPACES = corrigerReglages({ ...REGLAGES, espaces: [{ cle: "journal" }, { cle: CLE, nom: "Procédures" }, { cle: "projets" }, { cle: "idees", nom: "Pistes" }, { cle: "contacts", retire: true }, { cle: "espace-ffffffff", nom: "Ancien", retire: true }], [CLE]: { champs: [REVISION], disposition: [{ cle: REVISION.cle }] } });

test("le profil contient les espaces, leur ordre, leurs champs et leur accès", (t) => {
  t.after(() => employerListes());
  const complet = { ...EQUIPE, reglages: ESPACES, visibilite: { ...VISIBILITE, [CLE]: "note", "espace-ffffffff": "titre" } };
  const texte = composerProfil(complet);
  assert.doesNotMatch(texte, /Ancien|ffffffff/);
  employerListes(ESPACES);
  const meme = comparer(texte, complet);
  assert.deepEqual([meme.ajouts, meme.modifications, meme.suppressions, meme.conserves, meme.niveaux, meme.nouveaux], [[], [], [], [], [], {}]);
  assert.deepEqual(completer(meme.reglages), completer(ESPACES));

  employerListes(REGLAGES);
  const autre = comparer(texte);
  assert.deepEqual(dire(autre.ajouts), ["Procédures : espace", "Date de révision : champ de l'espace « Procédures », date"]);
  assert.deepEqual(dire(autre.modifications), ["Idées : espace, devient « Pistes »", "Espaces : ordre"]);
  assert.deepEqual(dire(autre.suppressions), ["Contacts : espace"]);
  assert.deepEqual(dire(autre.conserves), []);
  assert.deepEqual(autre.nouveaux, { [CLE]: "note" });
  assert.deepEqual(autre.reglages[CLE].champs, [REVISION]);
  assert.deepEqual(autre.reglages.espaces.filter(({ cle }) => [CLE, "contacts"].includes(cle)), [{ cle: CLE, nom: "Procédures" }, { cle: "contacts", retire: true }]);
});

test("un espace du même nom reçoit les champs du fichier, et un fichier sans espaces n'en change aucun", (t) => {
  t.after(() => employerListes());
  const equipe = { ...EQUIPE, reglages: corrigerReglages({ espaces: [{ cle: "journal" }, { cle: "espace-11111111", nom: "procédures" }] }), visibilite: { ...VISIBILITE, "espace-11111111": "invisible" } };
  employerListes(equipe.reglages);
  const { reglages, ajouts, conserves, niveaux, nouveaux } = comparer(composerProfil({ ...EQUIPE, reglages: ESPACES, visibilite: { [CLE]: "note" } }), equipe);
  assert.ok(!reglages.espaces.some(({ cle }) => cle === CLE));
  assert.deepEqual([reglages["espace-11111111"].champs, dire(ajouts).at(-1), nouveaux], [[REVISION], "Date de révision : champ de l'espace « Procédures », date", {}]);
  assert.deepEqual(niveaux, [{ type: "espace-11111111", niveau: "note" }]);
  assert.ok(!dire(conserves).includes("procédures : espace"));
  assert.deepEqual(comparer("profil: 1\n", equipe).reglages.espaces, equipe.reglages.espaces);
  assert.match(lireProfil("profil: 1\nespaces: [autre]\n").erreur, /clé valide/);
  assert.match(lireProfil("profil: 1\nespaces: [[journal]]\n").erreur, /pas un profil/);
});
