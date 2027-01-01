// Processus principal d'Electron : ouvre une fenêtre pour chaque personne et relie ses pages au serveur et aux fichiers .md.
import { DONNEES, JETONS } from "./langue.js"; // en premier : les autres modules lisent leurs textes au chargement
import { dansGroupe } from "./langue-groupes.js";
import { creerActivations } from "./activations-adresse.js";
import { lireLangue, t } from "../shared/langue.js";
import { app, BrowserWindow, clipboard, dialog, ipcMain, Menu, nativeTheme, powerMonitor, safeStorage, screen, shell, utilityProcess, webContents } from "electron";
import { randomBytes, randomUUID } from "node:crypto";
import { existsSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { setTimeout as attendre } from "node:timers/promises";
import outilsMiseAJour from "electron-updater";
import * as Y from "yjs";
import { estMemeAdresse, estPermise } from "../shared/liens.js";
import { chercherNotes } from "../shared/chercher.js";
import { lireRegistre } from "../server/acces.js";
import { remplacerAppareils } from "../server/appareils.js";
import { corrigerNom, verifierNom } from "../server/equipe.js";
import { retenirConversations } from "../server/historique.js";
import { creerCodeCreation } from "../server/invitations.js";
import { corrigerCle, prouver } from "../server/recuperation.js";
import { estChiffree as estArchiveChiffree, extraireDonnees } from "../server/sauvegarde-serveur.js";
import { verifierCourriel } from "../server/profils.js";
import { attendreCertificat, donnerAdresse, lireAccesTailscale, lirePortsRelies, retirerAdresseTailscale } from "../server/tailscale.js";
import { listerMentions } from "../shared/mentions.js";
import { lireDossier } from "../shared/renommage.js";
import { DATE_INVALIDE, estDate } from "../shared/suivi.js";
import { ECRITURE } from "../shared/visibilite.js";
import { ajouterEspaces } from "../shared/choix-synchronisation.js";
import { listerMentionsEspace } from "./classement.js";
import { suivreClassements } from "./classement-equipe.js";
import { ouvrirConversations } from "./conversations.js";
import { ouvrirCopieServeur } from "./copie-serveur.js";
import { ouvrirCopies } from "./copies.js";
import { ouvrirCreations } from "./creations.js";
import { ouvrirActivites } from "./activites.js";
import { estArchive } from "../shared/archives.js";
import { ouvrirDossiers } from "../server/dossiers.js";
import { abregerChemin } from "./chemin-affiche.js";
import { ouvrirEmplacements } from "./emplacements.js";
import { ouvrirErreurs, suivreErreurs } from "./erreurs.js";
import { composerEspaces, CONTACTS, decrireEspace, ESPACE, estAjoute, estArchivable, estCible, estEspaceEquipe, estLocale, estEspaceVisible, estMandatEquipe, estNotePartagee, IDEES, JOURNAL, lireSorte, listerFiches, MANDAT, MANDATS, NON_ASSOCIEES, offreMandats, PROJETS, RESSOURCE, RESSOURCES, retirerPrincipale, reunirLisibles, trouverType } from "../shared/espace.js";
import { ouvrirExportation } from "./exportation-pdf.js";
import { creerFenetre as creerFenetreOnglets, creerOnglet, decrireFenetre, estActive, lirePage, reglerApparence, remplacerOnglets, rouvrirOnglets, suivreBarres } from "./fenetres-onglets.js";
import { ARGUMENT_SESSION, decrireMenu, ouvrirArrierePlan, reglerSessionLinux } from "./arriere-plan.js";
import { creerRetenue } from "./fermeture.js";
import { afficherIcone, reglerEveil, suivreAlimentation } from "./icone-systeme.js";
import { relierFichier } from "./fichier.js";
import { decrireDossiers, situerJournaux, situerRegistre, situerServeur, situerVersion } from "../server/fichiers-internes.js";
import { ouvrirFichiers } from "./fichiers.js";
import { decrireGroupes, ouvrirGroupesAppareil } from "./groupes-appareil.js";
import { PLACES } from "../shared/libelles.js";
import { lireAPropos } from "./logiciels.js";
import { lireListe, ouvrirListe } from "./liste.js";
import { completer as completerListes, listerChampsCherches } from "../shared/listes-equipe.js";
import { ouvrirLocales } from "./locales.js";
import { trouverMandat } from "../shared/mandats-liste.js";
import { mesures } from "./disposition-onglets.js";
import { afficherMenuFilet, afficherMenuOnglet, afficherMenuPage, afficherMenuTexte, choisirRaccourci, installerMenu, installerMenuPremiere, lireRaccourcis, montrerMenu, traiterTouche } from "./menu.js";
import { ouvrirIntegrations } from "./dossiers-synchronises.js";
import { ouvrirICloud } from "./icloud.js";
import { ouvrirOneDrive } from "./onedrive.js";
import { composerMandat, composerNote, composerRessource, inscrireNotes, joindreCorps, listerAdresses, modifierAdresses, modifierPropriete, reporterRessource } from "../shared/modification.js";
import { ecrireNiveau, lireNiveauApplique, lireNiveauNote } from "../shared/niveaux.js";
import { ouvrirNoms } from "./noms.js";
import { estCopie, listerDossiers as listerDossiersOneNote } from "./onenote-copies.js";
import { CHOISIR_FICHIERS, estPartage } from "../shared/onenote-pages.js";
import { ouvrirOnenote } from "./onenote.js";
import { ouvrirObsidian } from "./obsidian.js";
import { CHOISIR_COFFRE } from "../shared/coffre.js";
import { ARRET, REPRISE } from "../shared/verbes.js";
import { ouvrirOngletsConserves } from "./onglets-conserves.js";
import { choisirTitre, estCheminValide, verifierNouveauNom } from "../shared/notes.js";
import { compterNonLues } from "../shared/notifications-liste.js";
import { ADRESSE_REFUSEE as ADRESSE_PUBLIQUE_REFUSEE, corrigerAdresse, creerLien, estAdresseServeur, estLocale as estServeurLocal, LIEN_APPLICATION, lireLien } from "../shared/lien-invitation.js";
import { choisirPort, nommerAdresse, ouvrirServeursLocaux } from "./serveurs-locaux.js";
import { ouvrirMiseAJour } from "./mise-a-jour.js";
import { decrireMiseAJour, decrireServeur, PRETE } from "../shared/nouvelle-version.js";
import { listerPartages, LOCALE, MANDAT_LOCAL, retenirOuverts, SUR_SERVEUR } from "../shared/partages.js";
import { accepterInvitation, associerNote, attribuerValeur, changerAppareils, changerInvitations, classerProjet, commenterNote, creerMandat, creerNote, creerProjet, demanderCommentaires, demanderInvitation, demanderMentions, demanderNote, demanderNotifications, demanderProjets, demanderRecherche, demanderSauvegarde, demanderUsages, demanderSynchronisation, demanderVersion, demanderVersions, effacerNote, estDeplace, repond, reprendreAcces, envoyerVisible, fusionnerNotes, HORS_LIGNE, modifierAcces, modifierCles, modifierEquipe, modifierPhoto, modifierProfil, modifierRecuperation, modifierReglages, modifierRole, modifierVisibilite, modifierVisibiliteProjet, nommerResponsable, partagerNote, demanderDeplacement, quitterGroupe as demanderDepart, supprimerGroupe as demanderSuppression, reglerSynchronisation, renommerNote, restaurerNote, retablirVersion, retirerMembre, suivreAdresses, supprimerNote } from "../shared/projets.js";
import { decrireEtat, trouverEtat } from "./avis-groupe.js";
import { ouvrirAdresses } from "./adresses-serveur.js";
import { ouvrirCles } from "./cles-groupe.js";
import { lireArrivee, ouvrirClesMembres } from "./cles-membres.js";
import { deplacerGroupe, reprendreDeplacement } from "./deplacer-groupe.js";
import { ADRESSE_REFUSEE, listerLiens } from "../shared/ressources-liste.js";
import { nommerOrdinateur, ouvrirSauvegarde } from "./sauvegarde.js";
import { PROJET as SORTE_PROJET } from "../shared/sections.js";
import { ouvrirSynchronisation } from "./synchronisation.js";
import { ouvrirRaccourcis } from "./raccourcis-choisis.js";
import { estAccessible, estParticipant, reglerFormatDate } from "../shared/tableau.js";
import { ouvrirTheme } from "./theme.js";
import { suivreEntetes } from "./suivre-entetes.js";
import { decrireProjets, ouvrirThings } from "./things.js";
import { ouvrirGitHub } from "./github.js";
import { decrireTitre, nommerTitreComplet, nommerType, NOTE as NOTE_SIMPLE, TYPES } from "../shared/types.js";
import { creerVeille } from "./veille.js";
import { ouvrirVisibles } from "./visibles.js";

const ACCUEIL = join(import.meta.dirname, "..", "renderer", "accueil.html");
const PROJET = join(import.meta.dirname, "..", "renderer", "projet.html");
const PONT = join(import.meta.dirname, "..", "preload", "pont.cjs");
const { PORTULAN_DOSSIER } = process.env; // dossier de test, qui remplace le dossier d'utilisateur et celui des données de l'application
const VERSION = lireAPropos().version;
const SUPPRIMEE = t("Cette note a été supprimée");
const REFUS = t("Le titre de cette note n'est pas accepté sur cet appareil");

// Une seule application installée à la fois : une deuxième transmet ses arguments à la première (voir recevoirLien).
if (app.isPackaged && !app.requestSingleInstanceLock()) app.exit();

// Windows associe les fenêtres à l'icône du menu Démarrer par cet identifiant, le même que dans electron-builder.yml.
if (app.isPackaged) app.setAppUserModelId("info.hugobernier.portulan");

// Lit les réglages du fichier .env : jetons et adresse du serveur du premier groupe.
if (existsSync(JETONS)) process.loadEnvFile(JETONS);
const SERVEUR = process.env.ADRESSE_SERVEUR ?? "ws://127.0.0.1:4321";

// Une erreur dans une page est notée aussi : voir creerFenetre.
const JOURNAUX = situerJournaux({ donnees: DONNEES, accueil: homedir(), estTest: Boolean(PORTULAN_DOSSIER) });
const erreurs = ouvrirErreurs({ dossier: JOURNAUX, secrets: [process.env.JETON_ALICE, process.env.JETON_BENOIT] });
suivreErreurs(erreurs);

// Sans ses données, l'application téléchargerait tout de nouveau : elle ne s'ouvre pas.
function lireDonnees(lire) {
  try {
    return lire();
  } catch (erreur) {
    console.error("Données non lues :", erreur);
    dialog.showErrorBox(t("Portulan ne peut pas s'ouvrir"), t`Les données de l'application n'ont pas pu être lues. Vos notes n'ont pas changé. L'erreur est notée dans le dossier « ${JOURNAUX} ».`);
    process.exit(1);
  }
}

// Le dossier des sauvegardes a le nom de l'ordinateur : un groupe ne peut pas le prendre.
const emplacements = lireDonnees(() => ouvrirEmplacements({
  accueil: PORTULAN_DOSSIER ?? homedir(), donnees: DONNEES, reserves: [nommerOrdinateur()],
}));
decrireDossiers(DONNEES);

const theme = ouvrirTheme({
  chemin: situerRegistre(DONNEES, "reglages"),
  appliquer(apparence) {
    nativeTheme.themeSource = apparence.theme;
    reglerFormatDate(apparence.dates);
    reglerApparence(apparence);
    for (const page of webContents.getAllWebContents()) page.send("couleurs", apparence);
  },
});

// Serveur en arrière-plan. L'ouverture avec la session change seulement avec le choix de la personne : elle peut aussi l'avoir refusée dans les réglages du système.
const arrierePlan = lireDonnees(() => ouvrirArrierePlan({
  chemin: situerRegistre(DONNEES, "arriere-plan"),
  appliquer({ actif, eveil }, precedent) {
    if (app.isPackaged && precedent && precedent.actif !== actif) {
      if (process.platform === "linux") reglerSessionLinux(actif, { reglages: app.getPath("appData"), executable: process.execPath });
      else app.setLoginItemSettings({ openAtLogin: actif, args: [ARGUMENT_SESSION] });
    }
    reglerEveil(eveil);
    actualiserIcone();
  },
}));
const listerHeberges = () => PERSONNES.filter((personne) => listerServeurs(personne).length > 0);
function actualiserIcone() {
  const groupes = listerHeberges().map((personne) => ({ cle: personne.cle, nom: nommerGroupe(personne) }));
  const { etape, version } = miseAJour.lire();
  afficherIcone(arrierePlan.lire().actif ? decrireMenu({ groupes, version: etape === PRETE ? version : undefined }) : [], { ouvrir: ouvrirHeberge, quitter: () => app.quit(), redemarrer: installerVersion });
}
// Un serveur ou un groupe a pu changer sur cet appareil.
function suivreServeursLocaux() {
  arrierePlan.suivreServeurs(groupesAppareil.listerLocaux().length);
  actualiserIcone();
}

const raccourcis = ouvrirRaccourcis(situerRegistre(DONNEES, "raccourcis"));

const exporter = ouvrirExportation(situerRegistre(DONNEES, "exportation"));

const ongletsConserves = ouvrirOngletsConserves(situerRegistre(DONNEES, "onglets"));

// Serveurs des groupes créés sur cet appareil : ils s'arrêtent avec l'application, qui peut demeurer ouverte sans fenêtre (voir arriere-plan.js).
const serveursLocaux = ouvrirServeursLocaux({
  lancer: ({ id, port }) => utilityProcess.fork(join(import.meta.dirname, "..", "server", "serveur.js"), [], { env: { ...process.env, PORT: String(port), DONNEES: situerServeur(DONNEES, id) }, serviceName: "Portulan, serveur" }),
  surPret: (id) => PERSONNES.filter((personne) => listerServeurs(personne).includes(id)).forEach(reglerSauvegardeServeur),
});

// La sauvegarde du serveur suit la destination que la personne a choisie pour ses notes.
const listerServeurs = ({ dossier, serveur }) => groupesAppareil.listerHotes(dossier, serveur).map(({ id }) => id);
function reglerSauvegardeServeur(personne) {
  const serveurs = listerServeurs(personne);
  if (serveurs.length === 0) return;
  let dossier;
  try {
    dossier = personne.sauvegarde.preparerServeur();
  } catch (erreur) {
    console.error("Dossier des sauvegardes du serveur non créé :", erreur.message);
  }
  for (const id of serveurs) serveursLocaux.transmettre(id, { type: "sauvegarde", dossier });
}

// Un groupe déplacé conserve sa première adresse dans les registres de l'appareil : seules les demandes emploient l'adresse actuelle.
const adresses = lireDonnees(() => ouvrirAdresses(situerRegistre(DONNEES, "deplacements"), (serveur, actuelle) => {
  for (const personne of PERSONNES.filter((autre) => autre.serveur === serveur)) prevenirPersonne(personne, "adresse", actuelle);
}));
suivreAdresses({ trouver: adresses.trouver, noter: (serveur, actuelle) => adresses.noter(serveur, { actuelle }) });

// Le trousseau du système chiffre les jetons des groupes.
const groupesAppareil = lireDonnees(() => ouvrirGroupesAppareil(situerRegistre(DONNEES, "serveurs"), {
  estOffert: () => safeStorage.isEncryptionAvailable(),
  chiffrer: (texte) => safeStorage.encryptString(texte).toString("base64"),
  dechiffrer: (texte) => safeStorage.decryptString(Buffer.from(texte, "base64")),
  dechiffrerSansBloquer: async (texte) => (await safeStorage.decryptStringAsync(Buffer.from(texte, "base64"))).result,
}));

// Une fenêtre s'ouvre pour chaque jeton présent : un ordinateur ne contient que les siens. Sans jeton, une seule personne emploie l'appareil : elle crée ou joint ses groupes dans l'application.
// dossier : nom de la personne dans les données de l'ordinateur. x : position de sa fenêtre.
const CONFIGURES = [
  { dossier: "alice", nom: "Alice", jeton: process.env.JETON_ALICE, x: 50 },
  { dossier: "benoit", nom: "Benoît", jeton: process.env.JETON_BENOIT, x: 700 },
].filter(({ jeton }) => jeton);
const PROFILS = CONFIGURES.length > 0 ? CONFIGURES : [{ dossier: "personne", nom: "", x: 50 }];

// Vérifie chaque serveur une seule fois, pour toutes les fenêtres. Celles de ses groupes apprennent en même temps qu'il est arrêté, ou de retour.
const veilles = new Map();
function trouverVeille(serveur) {
  if (!veilles.has(serveur)) {
    veilles.set(serveur, creerVeille({
      serveur,
      surChangement(joignable) {
        for (const personne of PERSONNES.filter((autre) => autre.serveur === serveur)) {
          prevenirPersonne(personne, "serveur", joignable);
          prevenirAnnonces(personne);
          if (joignable) dansGroupe(personne, () => reprendreEnvois(personne));
        }
        if (joignable) miseAJour.reprendre();
      },
    }));
  }
  return veilles.get(serveur);
}

// Une personne dans un groupe : ses notes, ses réglages et ses échanges avec le serveur du groupe. Rien n'est commun à deux groupes.
// profil : un élément de PROFILS. estAffichee : vrai si ses fenêtres sont ouvertes. Les autres groupes du profil sont synchronisés en arrière-plan.
// langue : celle du groupe que la personne vient de créer. Ensuite, elle vient de la liste du serveur.
function ouvrirPersonneGroupe(profil, acces) {
  const personne = { ...profil, serveur: acces.serveur, jeton: acces.jeton, langueGroupe: acces.langue };
  return dansGroupe(personne, () => ouvrirGroupe(personne, acces));
}
function ouvrirGroupe(personne, { serveur, jeton, nom }) {
  const { id: cle, textes, bases, groupe, ancienGroupe } = emplacements.ouvrir({ personne: personne.dossier, serveur, estSeule: PROFILS.length === 1, nom });
  const liste = lireListe(bases, serveur);
  personne.langueGroupe ??= liste?.equipe?.langue;
  const dossiers = ouvrirDossiers({ textes, bases, liste });
  const noms = ouvrirNoms(dossiers, bases, serveur);
  const complete = Object.assign(personne, { cle, estAffichee: false, veille: trouverVeille(serveur), dossiers, bases, groupe, ancienGroupe, noms, liste: ouvrirListe(dossiers, bases, serveur), creations: ouvrirCreations(bases, serveur), classements: suivreClassements(), annoncesFermees: { partages: {}, copies: new Set(), textes: new Set(), groupe: false } });
  complete.fichiers = ouvrirFichiers((chemin, surModification) => relierNoteFichier(complete, chemin, surModification));
  complete.entetes = suivreEntetes(() => actualiserProjets(complete));
  const lireAcces = () => complete.liste.lireConservee().equipe?.visibilite;
  complete.locales = ouvrirLocales({ dossiers, bases, jeter: (chemin) => shell.trashItem(chemin), lireVisibilite: lireAcces });
  complete.visibles = ouvrirVisibles({ bases, serveur, locales: complete.locales, lireAcces, envoyer: (demande) => envoyerVisible(serveur, jeton, demande) });
  complete.activites = ouvrirActivites({ bases, surChangement: () => prevenirPersonne(complete, "activites") });
  complete.synchronisation = ouvrirSynchronisation({
    activites: complete.activites, bases, serveur, locales: complete.locales, demandes: demanderSynchronisation(serveur, jeton),
    estOuverte: (id) => complete.fichiers.estOuverte(id),
    renommer: (id, nom) => renommerLocale(complete, { id, nom }),
    supprimer: (id) => supprimerLocale(complete, { id }),
    surChangement(estRecue) {
      prevenirPersonne(complete, "synchronisation");
      if (estRecue) prevenirPages(complete);
    },
  });
  const integrations = complete.integrations = ouvrirIntegrations(bases);
  complete.onedrive = ouvrirOneDrive({ bases, integrations, lireGroupe: () => groupe });
  complete.icloud = ouvrirICloud({ integrations, lireGroupe: () => groupe });
  complete.things = ouvrirThings({ integrations, essai: app.isPackaged ? undefined : process.env.THINGS_ESSAI }); // THINGS_ESSAI : programme qui tient lieu de Things dans un test
  complete.github = ouvrirGitHub({ integrations, essai: app.isPackaged ? undefined : process.env.GITHUB_ESSAI }); // GITHUB_ESSAI : programme qui tient lieu de gh dans un test
  complete.sauvegarde = ouvrirSauvegarde({
    activites: complete.activites, textes, bases, groupe, personne: PROFILS.length > 1 ? personne.dossier : "",
    surChangement: () => prevenirSauvegarde(complete),
  });
  complete.copieServeur = ouvrirCopieServeur({
    bases, situer: complete.sauvegarde.situerServeur, estChiffree: estArchiveChiffree,
    demander: (demande) => demanderSauvegarde(serveur, jeton, demande),
    surChangement: () => prevenirPersonne(complete, "copie-serveur"),
  });
  complete.copies = ouvrirCopies({
    dossiers, bases, serveur, lireAdresse: () => adresses.trouver(serveur), jeton, noms,
    estOuverte: (id) => complete.fichiers.estOuverte(id),
    jeter: (chemin) => shell.trashItem(chemin),
    surChangement: () => prevenirPages(complete),
  });
  complete.onenote = ouvrirOnenote({
    bases, locales: complete.locales, activites: complete.activites,
    deplacer: (id, nom, renommer) => complete.fichiers.deplacer(id, nom, renommer),
    fermer: (id) => prevenirNote(complete.fichiers.retirer(id), id),
    estOuverte: (id) => complete.fichiers.estOuverte(id),
    lireReglages: () => complete.liste.lireConservee()?.equipe?.reglages,
    lireEspaces: () => composerEspaces(complete.liste.lireConservee()?.equipe?.reglages),
    surChangement: () => prevenirPersonne(complete, "importation"),
  });
  complete.obsidian = ouvrirObsidian({
    bases, locales: complete.locales, activites: complete.activites,
    lireNom: () => complete.liste.lireConservee().nom ?? personne.nom,
    lireReglages: () => complete.liste.lireConservee()?.equipe?.reglages,
    lireMembre: () => complete.liste.lireConservee()?.equipe?.membres.find(({ id }) => id === complete.liste.lireConservee().equipe.id),
    listerFiches: () => listerAccessibles(complete).filter((projet) => !estEspaceEquipe(projet) && !estEspaceVisible(projet) && !estNotePartagee(projet)).map(({ id, nom, sorte }) => ({ id, nom, domaine: sorte === MANDAT ? MANDATS : PROJETS })),
    offreMandats: () => offreMandats(complete.liste.lireConservee()),
    creerFiche: (domaine, demande) => (domaine === MANDATS ? creerMandat : creerProjet)(serveur, jeton, demande),
    associer: (id, destination) => placerDansProjet(complete, id, { ...destination, estEnLot: true }),
    nommer: (id) => complete.noms.lireNom(id),
    lire: (note) => ouvrirTexte(complete, note),
    preparerPieces: (note) => preparerDossierOneDrive(complete, note, { estEnLot: true }),
    aOneDrive: () => Boolean(complete.onedrive.lire().dossier),
    actualiser: () => actualiserProjets(complete),
    surChangement: () => prevenirPersonne(complete, "coffre"),
    surProgression: (part) => prevenirPersonne(complete, "progression-coffre", part),
  });
  complete.conversations = ouvrirConversations({
    bases, serveur,
    demandes: { lire: (note) => demanderCommentaires(serveur, jeton, note), commenter: (note, demande) => commenterNote(serveur, jeton, note, demande) },
    decrire() {
      const { nom = personne.nom, equipe } = complete.liste.lireConservee();
      return { nom, nommer: (id) => equipe?.membres.find((membre) => membre.id === id)?.nom ?? null };
    },
    nommerNote(id) {
      const nom = noms.lireNom(id) ?? complete.locales.lireNom(id);
      return nom ? nommerTitreComplet({ nom }) : undefined;
    },
    surChangement(note) {
      prevenirPersonne(complete, "commentaires", note);
      if (complete.conversations.annonces.length > 0) prevenirPages(complete);
    },
  });
  return complete;
}
const PERSONNES = CONFIGURES.map((profil) => lireDonnees(() => ouvrirPersonneGroupe(profil, { serveur: SERVEUR, jeton: profil.jeton }))); // les autres groupes s'ouvrent quand Electron est prêt : le trousseau l'exige

// Note à ouvrir : "projet/note". Exemple : npm run application -- budget/2027
// Sans note, l'application ouvre l'écran d'accueil.
const NOTE = app.isPackaged ? undefined : process.argv[2]; // une application installée reçoit seulement des liens : voir lireArguments

// Personne, mode source et commandes offertes de chaque page. Un onglet est une page. source est indéfini tant que la page n'affiche pas de note.
// Les notes de chaque page sont dans personne.fichiers. Une page en a une ou deux : la note affichée, et la note de projet, dont viennent
// les jalons et les documents. La page désigne une note par son identifiant : elle ne choisit jamais où elle écrit.
const contextes = new Map();
// Répond à une demande d'une page, dans la langue du groupe qu'elle affiche.
const repondre = (canal, action) => ipcMain.handle(canal, (evenement, ...details) => dansGroupe(contextes.get(evenement.sender.id)?.personne, () => action(evenement, ...details)));
const lireConnexion = ({ id }) => [contextes.get(id).personne.serveur, contextes.get(id).personne.jeton]; // du groupe que la page affiche

function reglerSource(page, actif) {
  contextes.get(page.id).source = actif;
  actualiserMenu(page);
}
const actualiserMenu = (page) => estActive(page) && montrerMenu(contextes.get(page.id));
function basculerSource(page) {
  const { source } = contextes.get(page?.id) ?? {};
  if (source === undefined) return;
  reglerSource(page, !source);
  page.send("source", !source);
}

// Pages déjà vues dans un onglet. sens : « precedent » ou « suivant ».
const lireHistorique = ({ navigationHistory }) => ({ precedent: navigationHistory.canGoBack(), suivant: navigationHistory.canGoForward() });
function parcourir(page, sens) {
  if (!page || !lireHistorique(page)[sens]) return;
  if (sens === "precedent") page.navigationHistory.goBack();
  else page.navigationHistory.goForward();
}
// Menu « Aide ». Le dossier s'ouvre sans la page, qui est peut-être celle qui a un problème.
async function ouvrirDossierErreurs() {
  const refus = await ouvrirDossier(erreurs.preparer());
  if (refus) dialog.showErrorBox(t("Dossier des erreurs"), refus);
}
const COMMANDES = { basculerSource, parcourir, ouvrirVide: (fenetre) => ouvrirVide(fenetre), ouvrirErreurs: ouvrirDossierErreurs };

// Vrai si une page affiche la note. Une page qui se charge n'a pas encore ouvert sa note : son adresse la nomme.
function preparerAffichees({ fichiers }) {
  const adresses = [...contextes.keys()].map((id) => webContents.fromId(id)?.getURL() ?? "");
  return (id) => fichiers.estOuverte(id) || adresses.some((adresse) => adresse.includes(id));
}

// Retire les notes du jour demeurées vides qu'aucune page n'affiche (voir locales.js). Une note mentionnée ailleurs, ou liée à un dossier de cet appareil, est conservée.
async function retirerVierges(personne) {
  const { locales, integrations } = personne;
  const estAffichee = preparerAffichees(personne);
  try {
    let nombre = 0;
    for (const id of locales.listerVierges()) {
      if (estAffichee(id) || JSON.stringify(integrations.lire()).includes(id)) continue;
      const { mentions = [] } = await trouverMentions(personne, { projet: ESPACE, id });
      if (mentions.length > 0 || estAffichee(id)) continue;
      locales.retirerVierge(id);
      nombre += 1;
    }
    if (nombre === 0) return;
    suivreVisibles(personne);
    prevenirPages(personne);
  } catch (erreur) {
    console.error("Carnet de bord vide non retiré :", erreur.message); // elle demeure dans la liste
  }
}

// Relie une page à l'application. Une page est celle d'un onglet.
function preparerPage(personne, page) {
  const { id } = page;
  contextes.set(id, { personne });
  page.on("console-message", ({ level, message, sourceId, lineNumber }) => { if (level === "error") erreurs.noter(t("Page :"), `${message.split("\n")[0]} (${basename(sourceId)}, ligne ${lineNumber})`); });
  // Un lien de l'application, avec Cmd, Ctrl, Majuscule ou le bouton du milieu : un onglet, sans quitter la page, ou une fenêtre. Toute autre ouverture est refusée.
  page.setWindowOpenHandler(({ url, disposition }) => {
    if (estPageApplication(url)) ouvrirPage(page, disposition === "new-window" ? "fenetre" : "onglet", (nouvelle) => nouvelle.loadURL(url), { auFond: disposition === "background-tab" });
    return { action: "deny" };
  });
  page.on("context-menu", (_, clic) => {
    const contexte = contextes.get(id);
    afficherMenuTexte(page, clic, contexte);
    contexte.endroit = undefined; // annoncé pour ce clic seulement
  });
  page.on("before-input-event", (evenement, touche) => { if (!contextes.get(id).saisieRaccourci) traiterTouche(evenement, touche, BrowserWindow.fromWebContents(page)); });
  page.on("did-navigate", () => {
    if (personne.fichiers.detacher(id)) suivreVisibles(personne); // une note qui n'est plus affichée peut passer sur le serveur
    retirerVierges(personne);
    contextes.get(id).commandes = [];
    contextes.get(id).saisieRaccourci = false;
    reglerSource(page, undefined);
  });
  page.once("destroyed", () => {
    const aDetache = personne.fichiers.detacher(id);
    contextes.delete(id);
    if (aDetache) suivreVisibles(personne);
    retirerVierges(personne);
  });
}
const DOSSIER_PAGES = pathToFileURL(join(import.meta.dirname, "..", "renderer", "/")).href;
const estPageApplication = (url) => url.startsWith(DOSSIER_PAGES) && /^[a-z-]+\.html$/.test(new URL(url).pathname.split("/").at(-1)) && !url.includes("#");
// Une page de l'application ne mène qu'à une autre : un site externe n'est jamais affiché dans une fenêtre, où il aurait accès au pont.
// Vaut pour toute fenêtre, première ouverture comprise. Une adresse externe s'ouvre dans le navigateur, par ouvrirAdresse.
app.on("web-contents-created", (_, page) => page.on("will-navigate", (evenement) => {
  if (!evenement.url.startsWith(DOSSIER_PAGES)) evenement.preventDefault();
}));

// Caméra, position, notifications : les pages n'emploient aucune de ces fonctions, qu'Electron accorde si rien ne les refuse.
app.on("session-created", (session) => session.setPermissionRequestHandler((_, permission, repondreDemande) => repondreDemande(false)));

// Ailleurs que sur macOS, Electron télécharge un dictionnaire d'un serveur de Google pour chaque langue du correcteur, même si une page le désactive.
if (process.platform !== "darwin") app.on("session-created", (session) => session.setSpellCheckerLanguages([]));

// Crée une fenêtre, sans onglet.
const creerFenetre = (personne, position = { x: personne.x, y: 100, width: 1280, height: 740 }) => creerFenetreOnglets({ ...decrireReglages(personne), position });
const decrireReglages = (personne) => ({
  nom: PROFILS.length > 1 ? personne.nom : "",
  personne,
  ouvrirAutre: (place) => creerFenetre(personne, place),
  retenir: (fenetre) => estDerniere(fenetre) && (arrierePlan.lire().actif ? annoncerServeurActif(fenetre) : retenirFermeture()),
  // Sur macOS, l'orthographe est vérifiée par le système. Ailleurs, aucun dictionnaire n'est téléchargé.
  preferences: { preload: PONT, spellcheck: process.platform === "darwin" },
  preparer: (page) => preparerPage(personne, page),
  surAffichage: (page) => montrerMenu(contextes.get(page.id)),
  surChangement: (immediat) => (immediat && !quitte ? noterOnglets : prevoirNote)(personne),
});

// Conserve les onglets ouverts, peu après un changement. Quand l'application se ferme, les fenêtres disparaissent une à une : l'état d'avant est conservé.
let quitte = false;
const lireAdressePage = (url) => (estPageApplication(url) ? url.slice(DOSSIER_PAGES.length) : undefined);
function listerFenetres(personne) {
  const pages = [...contextes].filter(([, contexte]) => contexte.personne === personne).map(([id]) => webContents.fromId(id)).filter(Boolean);
  return [...new Set(pages.map((page) => BrowserWindow.fromWebContents(page)))].filter(Boolean);
}
function noterOnglets(personne) {
  if (!personne.estAffichee) return;
  clearTimeout(personne.minuterieOnglets);
  personne.minuterieOnglets = undefined;
  ongletsConserves.noter(personne.cle, listerFenetres(personne).map((fenetre) => decrireFenetre(fenetre, lireAdressePage)).filter((decrite) => decrite?.moities.every(({ onglets }) => onglets.length > 0)));
}
function prevoirNote(personne) {
  if (!quitte) personne.minuterieOnglets ??= setTimeout(noterOnglets, 500, personne);
}

// Rouvre une fenêtre conservée. Un écran débranché ne la cache pas : elle prend alors la place de départ.
function rouvrirFenetre(personne, { cadre, active, moities }) {
  const estVisible = cadre && screen.getAllDisplays().some(({ workArea: { x, y, width, height } }) => cadre.x + cadre.width > x + 100 && cadre.x < x + width - 100 && cadre.y >= y - 10 && cadre.y < y + height - 100);
  const fenetre = creerFenetre(personne, estVisible ? cadre : undefined);
  rouvrirOnglets(fenetre, { active, moities }, (adresse) => DOSSIER_PAGES + adresse);
}
// Rouvre les fenêtres du dernier démarrage.
function rouvrir(personne) {
  const conservees = ongletsConserves.lire(personne.cle);
  conservees.forEach((conservee) => rouvrirFenetre(personne, conservee));
  return conservees.length > 0;
}

// Affiche un autre groupe de la même personne, avec les onglets qu'il avait. La fenêtre employée demeure à sa place, et les autres sont remplacées par celles du groupe.
function afficherGroupe(sender, cle) {
  const { personne: actuel } = contextes.get(sender.id);
  const suivant = PERSONNES.find((autre) => autre.cle === cle && autre.dossier === actuel.dossier);
  const fenetre = BrowserWindow.fromWebContents(sender);
  if (!suivant || suivant === actuel || !actuel.estAffichee || !fenetre) return;
  noterOnglets(actuel);
  const autres = listerFenetres(actuel).filter((autre) => autre !== fenetre);
  actuel.estAffichee = false;
  suivant.estAffichee = true;
  groupesAppareil.afficher(suivant.dossier, suivant.serveur);
  const [premiere = { active: 0, moities: [{ onglets: [{ adresse: basename(ACCUEIL), titre: "" }], affiche: 0 }] }, ...suite] = ongletsConserves.lire(suivant.cle);
  remplacerOnglets(fenetre, decrireReglages(suivant), premiere, (adresse) => DOSSIER_PAGES + adresse);
  suite.forEach((conservee) => rouvrirFenetre(suivant, conservee));
  autres.forEach((autre) => autre.close());
  fenetre.focus();
  prevenirGroupes(suivant);
}

// Dernier nom connu du groupe, même si la personne n'y a plus accès. Sans liste reçue, celui de son dossier.
const nommerGroupe = ({ liste, groupe }) => liste.lireConservee().equipe?.nom ?? liste.lireAncien()?.nom ?? groupe;
// Groupes de la personne, pour le menu du nom du groupe (voir barre.js).
const lireGroupes = ({ dossier }) => decrireGroupes(PERSONNES.filter((autre) => autre.dossier === dossier).map((personne) => {
  const { cle, serveur, liste, estAffichee, estRefusee } = personne;
  const { notifications } = liste.lireConservee();
  return { cle, nom: nommerGroupe(personne), serveur: adresses.trouver(serveur), estAffiche: estAffichee, ...(estRefusee && { estRefuse: true }), aLire: compterNonLues(notifications) > 0 };
}));
// Le nom ou les notifications d'un groupe ont pu changer : la fenêtre du groupe affiché le montre.
function prevenirGroupes({ dossier }) {
  suivreServeursLocaux();
  const affichee = PERSONNES.find((autre) => autre.dossier === dossier && autre.estAffichee);
  if (!affichee) return;
  prevenirPersonne(affichee, "groupes");
  prevenirAnnonces(affichee);
}

// Invitation que désigne un lien : { groupe, auteur, nom, chiffre }, ou { erreur }.
async function lireInvitation(personne, lien) {
  const adresse = lireLien(lien);
  if (!adresse) return { erreur: t("Ce lien n'est pas celui d'une invitation.") };
  if (estJoint(personne, adresse.serveur)) return { erreur: t("Ce groupe est déjà sur cet appareil.") };
  const { estExpiree, estCreation, ...invitation } = await demanderInvitation(adresse.serveur, adresse.code);
  if (estCreation) return { erreur: t("Ce lien est celui d'un nouveau serveur. Choisissez «\u00a0Créer un groupe\u00a0».") };
  if (estExpiree && invitation.estAppareil) return { erreur: t("Le lien a expiré. Ajoutez de nouveau l'appareil.") };
  return estExpiree ? { erreur: t`L'invitation a expiré.${invitation.auteur ? t` ${invitation.auteur} peut la renouveler.` : ""}` } : invitation;
}
const trouverJoint = ({ dossier }, serveur) => PERSONNES.find((autre) => autre.dossier === dossier && [autre.serveur, adresses.trouver(autre.serveur)].includes(serveur));
// Un groupe dont le serveur refuse l'accès peut être joint de nouveau.
const estJoint = (personne, serveur) => Boolean(trouverJoint(personne, serveur)) && !trouverJoint(personne, serveur).estRefusee;

// Joint un groupe, puis l'affiche. Retourne un message si c'est impossible.
async function joindreGroupe(sender, { lien, nom }) {
  const { personne } = contextes.get(sender.id);
  const adresse = lireLien(lien);
  const invitation = await lireInvitation(personne, lien);
  if (invitation.erreur && !jetonsProposes.has(adresse?.code)) return invitation.erreur;
  if (!invitation.erreur) arriveesProposees.set(adresse.code, lireArrivee(adresse.secret, invitation.chiffre));
  const { jeton, refus } = await adherer(adresse, invitation.estAppareil ? nommerOrdinateur() : nom);
  if (!refus) ajouterGroupe(sender, { serveur: adresse.serveur, jeton, nom: invitation.groupe, arrivee: arriveesProposees.get(adresse.code) });
  return refus;
}

// Demande au serveur d'accepter la personne. Retourne { jeton }, ou { refus }.
const jetonsProposes = new Map(); // code → jeton : si la réponse du serveur se perd, le même jeton est proposé de nouveau
const arriveesProposees = new Map(); // code → clés que le lien a données : le serveur ne les donne plus après l'adhésion
async function adherer({ serveur, code }, nom) {
  if (!jetonsProposes.has(code)) jetonsProposes.set(code, randomBytes(32).toString("hex"));
  const jeton = jetonsProposes.get(code);
  const refus = await accepterInvitation(serveur, { code, nom, jeton });
  return refus ? { refus } : { jeton };
}

// « Ouvrir Portulan », dans la page Web de l'invitation. Le lien est offert dans « Rejoindre un groupe » : rien n'est joint sans l'accord de la personne.
let lienRecu;
let lienDonne; // le dernier lien, tel que le système l'a donné : la première fenêtre le reprend après un changement de langue
function recevoirLien(texte) {
  const adresse = texte.startsWith(LIEN_APPLICATION) && lireLien(texte);
  if (!adresse) return;
  lienRecu = creerLien(adresse);
  lienDonne = texte;
  const fenetre = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  ouvrirFenetre();
  if (!fenetre) return; // la première page le demandera
  (lirePage(fenetre) ?? fenetre.webContents).send("lien-recu");
}
const lireArguments = (textes) => textes.filter((texte) => texte.startsWith(LIEN_APPLICATION)).forEach(recevoirLien);
app.on("open-url", (evenement, lien) => {
  evenement.preventDefault();
  recevoirLien(lien);
}); // macOS
// Windows et Linux ouvrent l'application une deuxième fois : la première reçoit le lien, ou montre sa fenêtre.
app.on("second-instance", (_, textes) => {
  if (textes.includes(ARGUMENT_SESSION)) return;
  ouvrirFenetre();
  lireArguments(textes);
});

// Conserve l'accès à un groupe, puis l'affiche dans la fenêtre de sender. local : voir groupes-appareil.js.
// cle : facultative, clé que la personne vient d'écrire pour récupérer le groupe. arrivee : facultative, voir lireArrivee (cles-membres.js).
function ajouterGroupe(sender, { serveur: adresse, jeton, nom, langue, local, cle, arrivee }) {
  const { personne, estPremiere } = contextes.get(sender.id);
  if (estJoint(personne, adresse)) return; // une demande répétée
  const ancienne = trouverJoint(personne, adresse); // son accès a été retiré ou est expiré : le nouveau la remplace
  const serveur = ancienne?.serveur ?? adresse;
  const etaitAffichee = ancienne?.estAffichee;
  if (ancienne) oublierPersonne(ancienne);
  if (etaitAffichee) ancienne.estAffichee = true; // ses fenêtres passent au nouvel accès (voir afficherGroupe)
  groupesAppareil.ajouter(personne.dossier, { serveur, jeton, local });
  if (cle) groupesAppareil.noterCle(personne.dossier, serveur, cle);
  if (arrivee) clesMembres.accueillir({ dossier: personne.dossier, serveur }, arrivee);
  const nouvelle = lireDonnees(() => ouvrirPersonneGroupe(PROFILS.find(({ dossier }) => dossier === personne.dossier), { serveur, jeton, nom, langue }));
  PERSONNES.push(nouvelle);
  dansGroupe(nouvelle, () => suivrePersonne(nouvelle));
  if (estPremiere) quitterPremiere(sender, nouvelle);
  else afficherGroupe(sender, nouvelle.cle);
}

// Quitte le groupe affiché. Retourne un message si c'est impossible.
// estInaccessible : la personne sait que le serveur ne répond pas. Le groupe est alors retiré de cet appareil seulement.
async function quitterGroupe(sender, estInaccessible) {
  const { personne } = contextes.get(sender.id);
  if (groupesAppareil.estHote(personne.dossier, personne.serveur, adresses.trouver(personne.serveur))) return t("Le serveur du groupe est sur cet appareil.");
  const refus = await demanderDepart(personne.serveur, personne.jeton);
  if (refus && !(refus === HORS_LIGNE && estInaccessible)) return refus;
  for (const id of personne.noms.lister()) personne.fichiers.retirer(id); // une note affichée dans un autre onglet est retirée aussi
  if (refus) await personne.copies.synchroniser([], listerConnus(personne), true);
  else await actualiserProjets(personne); // le serveur refuse maintenant l'accès : les copies des notes partagées sont retirées
  retirerGroupe(sender, personne);
}

// Supprime le groupe affiché. nom : celui que son propriétaire a tapé pour confirmer. Retourne un message si c'est impossible.
// Sur cet appareil, il en est le seul membre, et les données du serveur vont dans la corbeille du système. Un serveur dédié les efface.
async function supprimerGroupe(sender, nom) {
  const { personne } = contextes.get(sender.id);
  const hotes = groupesAppareil.listerHotes(personne.dossier, personne.serveur);
  if (hotes.some(({ adresse }) => adresse === adresses.trouver(personne.serveur))) {
    const { equipe } = await demanderProjets(personne.serveur, personne.jeton);
    if (equipe?.membres.length !== 1 || equipe.role !== "proprietaire" || nom !== equipe.nom) return t("Ce groupe ne peut pas être supprimé à partir de cet appareil.");
  } else {
    personne.estEnSuppression = true; // le dossier des notes demeure sur cet appareil : une liste reçue entre-temps ne le vide pas
    const refus = await demanderSuppression(personne.serveur, personne.jeton, nom);
    if (refus) {
      personne.estEnSuppression = false;
      return refus;
    }
  }
  await Promise.all(hotes.map(({ id }) => serveursLocaux.arreter(id)));
  try {
    for (const { id } of hotes) if (existsSync(situerServeur(DONNEES, id))) await shell.trashItem(situerServeur(DONNEES, id));
  } catch (erreur) {
    console.error("Groupe non supprimé :", erreur);
    await Promise.all(hotes.filter(({ id }) => existsSync(situerServeur(DONNEES, id))).map(demarrerLocal));
    return t("Le groupe n'est pas supprimé : la corbeille de cet appareil n'est pas disponible.");
  }
  await Promise.all(hotes.map(couperAdresse));
  emplacements.oublier(personne.dossier, personne.serveur);
  adresses.oublier(personne.serveur);
  retirerGroupe(sender, personne);
}

// Retire un groupe de cet appareil, puis affiche le premier des autres, ou la première ouverture s'il n'en reste aucun. Le dossier des notes demeure.
function retirerGroupe(sender, personne) {
  const [suivante] = lireGroupes(personne).filter(({ cle }) => cle !== personne.cle);
  if (suivante) afficherGroupe(sender, suivante.cle);
  const fenetres = listerFenetres(personne);
  if (!suivante) ouvrirPremiere(PROFILS.find(({ dossier }) => dossier === personne.dossier)); // avant la fermeture des autres : sans fenêtre, l'application s'arrête
  oublierPersonne(personne);
  groupesAppareil.retirer(personne.dossier, personne.serveur);
  suivreServeursLocaux();
  if (!suivante) fenetres.forEach((fenetre) => fenetre.close());
  else prevenirGroupes(personne);
}
function oublierPersonne(personne) {
  noterOnglets(personne);
  ongletsConserves.noter(personne.cle, []);
  personne.estAffichee = false;
  personne.minuteries.forEach(clearInterval);
  personne.entetes.arreter();
  PERSONNES.splice(PERSONNES.indexOf(personne), 1);
  if (PERSONNES.some(({ serveur }) => serveur === personne.serveur)) return;
  personne.veille.arreter();
  veilles.delete(personne.serveur);
}

// Première ouverture : aucun groupe n'est encore sur l'appareil. La fenêtre n'a ni onglet ni commande de note, et contextes y donne le profil, sans groupe.
function ouvrirPremiere(profil) {
  installerMenuPremiere(ouvrirDossierErreurs);
  const fenetre = new BrowserWindow({ width: 860, height: 720, title: "Portulan", show: false, autoHideMenuBar: true, webPreferences: { preload: PONT, zoomFactor: mesures.agrandissement } });
  const page = fenetre.webContents;
  const { id } = page;
  contextes.set(id, { personne: profil, estPremiere: true });
  page.setWindowOpenHandler(() => ({ action: "deny" }));
  page.once("destroyed", () => contextes.delete(id));
  fenetre.once("ready-to-show", () => fenetre.show()); // la page a alors les couleurs du thème
  page.loadFile(join(import.meta.dirname, "..", "renderer", "premiere-ouverture.html"));
}
function quitterPremiere(sender, personne) {
  const fenetre = BrowserWindow.fromWebContents(sender);
  theme.choisir({ langue: lireLangue() }); // celle de cette fenêtre demeure, même si la personne n'a rien choisi
  groupesAppareil.afficher(personne.dossier, personne.serveur);
  installerMenu(COMMANDES, raccourcis);
  personne.estAffichee = true;
  dansGroupe(personne, () => ouvrirPersonne(personne));
  fenetre?.close(); // après l'ouverture de l'autre : sans fenêtre, l'application s'arrête
}

// Crée un groupe, dont la personne est propriétaire, puis l'affiche. lien : celui que le serveur dédié a donné, ou undefined pour un serveur sur cet appareil. Retourne un message si c'est impossible.
async function creerGroupe(sender, { groupe, nom, courriel, langue, lien }) {
  const erreur = verifierNom(corrigerNom(groupe)) || verifierCourriel(courriel);
  if (erreur) return erreur;
  if (lien === undefined) return creerGroupeLocal(sender, { groupe, nom, courriel, langue });
  const adresse = lireLien(lien);
  if (!adresse) return t("Ce lien n'est pas celui d'un serveur.");
  if (estJoint(contextes.get(sender.id).personne, adresse.serveur)) return t("Ce serveur a déjà un groupe sur cet appareil.");
  if (!jetonsProposes.has(adresse.code)) {
    const { erreur: refus, estExpiree, estCreation } = await demanderInvitation(adresse.serveur, adresse.code);
    if (refus) return refus;
    if (!estCreation) return t("Ce lien est une invitation. Choisissez «\u00a0Rejoindre un groupe\u00a0».");
    if (estExpiree) return t("Ce lien a expiré. Demandez un nouveau lien au serveur.");
  }
  return fonderGroupe(sender, { ...adresse, groupe, nom, courriel, langue });
}

const demarrerLocal = ({ id, adresse }) => serveursLocaux.demarrer({ id, port: Number(new URL(adresse).port) });
const choisirPortGroupe = async () => choisirPort([...(await lirePortsRelies()).map(nommerAdresse), ...groupesAppareil.listerLocaux().map(({ adresse }) => adresse), ...PERSONNES.map(({ serveur }) => serveur), ...adresses.lister()]);
// Le serveur ne reçoit que les parties publiques de la clé, une fois qu'elle est conservée ici (voir cles-groupe.js).
const cles = ouvrirCles(groupesAppareil, ({ serveur, jeton }, publiques) => modifierRecuperation(serveur, jeton, publiques));
const clesMembres = ouvrirClesMembres(groupesAppareil, ({ serveur, jeton }, demande) => modifierCles(serveur, jeton, demande));
const lireIdentifiant = ({ liste }) => liste.lireConservee()?.equipe?.id;
const lireSignature = ({ liste }) => liste.lireConservee()?.equipe?.recuperation?.signature; // undefined pour un membre, ou si la liste n'est pas encore reçue
// Clé à montrer. Le serveur la reçoit seulement quand la personne confirme qu'elle l'a notée. Retourne { cle }, ou { erreur }.
function proposerCle(sender) {
  const { personne } = contextes.get(sender.id);
  try {
    const cle = cles.proposer(personne, lireSignature(personne));
    clesPresentees.add(personne.serveur);
    return { cle };
  } catch (erreur) {
    console.error("Clé de récupération non conservée :", erreur);
    return { erreur: t("La clé n'a pas pu être créée. L'erreur est notée dans « Activité ».") };
  }
}
async function confirmerCle(sender, cle) {
  const { personne } = contextes.get(sender.id);
  const refus = await cles.confirmer(personne, cle);
  if (!refus) await actualiserProjets(personne);
  return refus;
}
const clesPresentees = new Set(); // groupes dont la clé a déjà été montrée depuis le lancement
function prendreCleAConserver(sender) {
  const { personne } = contextes.get(sender.id);
  if (clesPresentees.has(personne.serveur)) return undefined;
  const cle = cles.lireAConserver(personne, lireSignature(personne));
  if (!cle) return undefined;
  clesPresentees.add(personne.serveur);
  return { cle, groupe: nommerGroupe(personne) };
}

// Sauvegarde que la personne choisit dans une fenêtre du système. La page ne peut pas en désigner une autre.
const archivesChoisies = new Map(); // identifiant de la page → chemin
async function choisirArchive(sender) {
  const { filePaths: [chemin] } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(sender), { title: t("Sauvegarde du groupe"), buttonLabel: t("Choisir"), properties: ["openFile"], filters: [{ name: t("Sauvegarde"), extensions: ["zip"] }] });
  if (!chemin) return undefined;
  archivesChoisies.set(sender.id, chemin);
  try {
    return { nom: basename(chemin), estChiffree: estArchiveChiffree(chemin) };
  } catch (erreur) {
    console.error("Sauvegarde illisible :", erreur.message);
    archivesChoisies.delete(sender.id);
    return { nom: basename(chemin), erreur: t("Ce fichier n'est pas la sauvegarde d'un groupe.") };
  }
}

// Redonne un groupe à son propriétaire, dont les anciens appareils perdent l'accès. adresse : celle d'un serveur dédié, ou undefined pour la sauvegarde choisie. Retourne un message si c'est impossible.
async function recupererGroupe(sender, { adresse, cle: texte }) {
  const cle = texte ? corrigerCle(texte) : undefined;
  if (cle === null) return t("Une clé de récupération compte 32 lettres et chiffres.");
  return adresse === undefined ? retablirSauvegarde(sender, cle) : reprendreServeur(sender, adresse, cle);
}
async function reprendreServeur(sender, texte, cle) {
  const serveur = corrigerAdresse(texte) ?? (estAdresseServeur(texte) ? new URL(texte).origin : null);
  if (!serveur) return ADRESSE_PUBLIQUE_REFUSEE;
  if (!cle) return t("La clé de récupération est vide.");
  if (estJoint(contextes.get(sender.id).personne, serveur)) return t("Ce groupe est déjà sur cet appareil.");
  const { defi, erreur } = await reprendreAcces(serveur, { action: "defi" });
  if (erreur) return erreur;
  if (!jetonsProposes.has(serveur)) jetonsProposes.set(serveur, randomBytes(32).toString("hex"));
  const demande = { defi, hote: new URL(serveur).host, jeton: jetonsProposes.get(serveur) };
  const { groupe, erreur: refus } = await reprendreAcces(serveur, { ...demande, action: "prouver", nom: nommerOrdinateur(), preuve: prouver(cle, demande) });
  if (refus) return refus;
  ajouterGroupe(sender, { serveur, jeton: demande.jeton, nom: groupe, cle });
}
// Le groupe revient sur cet appareil, avec un nouveau serveur. Son adresse publique est conservée : quand elle mène ici, les membres retrouvent le groupe.
async function retablirSauvegarde(sender, cle) {
  const archive = archivesChoisies.get(sender.id);
  if (!archive) return t("Choisissez une sauvegarde.");
  const id = randomUUID();
  const donnees = situerServeur(DONNEES, id);
  const jeton = randomBytes(32).toString("hex");
  let refus;
  try {
    extraireDonnees(archive, donnees, cle);
    const { nom, proprietaire, langue } = lireRegistre(donnees).equipe;
    if (!proprietaire) throw new Error(t("Ce groupe n'a pas de propriétaire."));
    remplacerAppareils(donnees, proprietaire, { nom: nommerOrdinateur(), jeton });
    const port = await choisirPortGroupe();
    if (await serveursLocaux.demarrer({ id, port })) {
      archivesChoisies.delete(sender.id);
      ajouterGroupe(sender, { serveur: nommerAdresse(port), jeton, nom, langue, local: id, cle });
      return undefined;
    }
    refus = t("Le serveur n'a pas pu démarrer sur cet appareil.");
  } catch (erreur) {
    console.error("Groupe non récupéré :", erreur);
    refus = erreur.code ? t("Le groupe n'a pas pu être récupéré. L'erreur est notée dans « Activité ».") : erreur.message;
  }
  await serveursLocaux.arreter(id);
  rmSync(donnees, { recursive: true, force: true }); // la sauvegarde choisie demeure intacte
  return refus;
}

async function creerGroupeLocal(sender, { groupe, nom, courriel, langue }) {
  const id = randomUUID();
  const donnees = situerServeur(DONNEES, id);
  let refus;
  try {
    const port = await choisirPortGroupe();
    const code = creerCodeCreation(donnees);
    refus = await serveursLocaux.demarrer({ id, port }) ? await fonderGroupe(sender, { serveur: nommerAdresse(port), code, groupe, nom, courriel, langue, local: id }) : t("Le serveur n'a pas pu démarrer sur cet appareil.");
  } catch (erreur) {
    console.error("Groupe non créé :", erreur);
    refus = t("Le groupe n'a pas pu être créé. L'erreur est notée dans « Activité ».");
  }
  if (!refus) return undefined;
  await serveursLocaux.arreter(id);
  rmSync(donnees, { recursive: true, force: true }); // le groupe n'existe pas encore : ce dossier ne contient aucune note
  return refus;
}

// Déplace le serveur du groupe affiché. lien : celui que le serveur dédié a donné, ou undefined pour revenir sur cet appareil. Retourne un message si c'est impossible.
async function deplacerServeur(sender, lien) {
  const { personne } = contextes.get(sender.id);
  if (lien === undefined) return deplacerIci(personne);
  const adresse = lireLien(lien);
  if (!adresse) return t("Ce lien n'est pas celui d'un serveur.");
  const { erreur, estExpiree, estCreation } = await demanderInvitation(adresse.serveur, adresse.code);
  if (erreur) return erreur;
  if (!estCreation) return t("Ce lien est une invitation, non celui d'un nouveau serveur.");
  if (estExpiree) return t("Ce lien a expiré. Demandez un nouveau lien au serveur.");
  return deplacerVers(personne, adresse, false);
}
// Vrai si ce serveur est celui que le groupe emploie : il contient alors ses données.
const estAdresseDe = ({ dossier, serveur }, id) => groupesAppareil.listerHotes(dossier, serveur).some((hote) => hote.id === id && hote.adresse === adresses.trouver(serveur));
async function deplacerIci(personne) {
  const id = randomUUID();
  let refus;
  try {
    const hote = { id, adresse: nommerAdresse(await choisirPortGroupe()), groupe: personne.serveur };
    const code = creerCodeCreation(situerServeur(DONNEES, id));
    if (await demarrerLocal(hote)) {
      groupesAppareil.ajouterHote(personne.dossier, hote); // avant la copie : un arrêt pendant celle-ci ne laisse pas le groupe sans serveur
      refus = await deplacerVers(personne, { serveur: hote.adresse, code }, true);
      if (!refus) return undefined;
    } else refus = t("Le serveur n'a pas pu démarrer sur cet appareil.");
  } catch (erreur) {
    console.error("Serveur non déplacé :", erreur);
    refus = t("Le serveur n'a pas pu être déplacé. L'erreur est notée dans « Activité ».");
  }
  if (!adresses.lire(personne.serveur).enCours && !estAdresseDe(personne, id)) await retirerServeurLocal(personne.dossier, id);
  return refus;
}
const deplacementsActifs = new Set(); // premières adresses des groupes que l'application déplace en ce moment
async function deplacerVers(personne, nouveau, estLocale) {
  const { serveur, jeton } = personne;
  if (deplacementsActifs.has(serveur)) return t("Le serveur est déjà en déplacement.");
  const precedente = adresses.trouver(serveur);
  deplacementsActifs.add(serveur);
  try {
    adresses.commencer(serveur, { actuelle: nouveau.serveur, precedente, estLocale });
    const { refus, estIncertain } = await deplacerGroupe({ ancien: { serveur: precedente, jeton }, nouveau });
    if (refus) {
      if (!estIncertain) adresses.annuler(serveur); // sinon, suivreDeplacement l'annule quand l'ancien serveur répond
      return refus;
    }
    adresses.terminer(serveur);
    await retirerAdresse(personne);
  } finally {
    deplacementsActifs.delete(serveur);
  }
  await actualiserProjets(personne);
  return undefined;
}
// L'adresse publique choisie avant le déplacement mène à l'ancien serveur : la donner aux membres les y ramènerait.
async function retirerAdresse({ serveur, jeton }) {
  const refus = await modifierEquipe(serveur, jeton, { adresse: "" });
  if (refus) console.error("Ancienne adresse publique non retirée :", refus);
}
// Termine ou annule un déplacement que l'arrêt de l'application a interrompu.
async function suivreDeplacement({ dossier, serveur, jeton }) {
  const { enCours } = adresses.lire(serveur);
  if (!enCours || deplacementsActifs.has(serveur)) return;
  const estTermine = await reprendreDeplacement({ ancien: { serveur: enCours.precedente, jeton }, nouveau: { serveur: enCours.actuelle } });
  if (estTermine) {
    adresses.terminer(serveur);
    await retirerAdresse({ serveur, jeton });
  }
  if (estTermine !== false) return;
  adresses.annuler(serveur);
  const hote = groupesAppareil.listerHotes(dossier, serveur).find(({ adresse }) => adresse === enCours.actuelle);
  if (hote) await retirerServeurLocal(dossier, hote.id);
}
// Le serveur de cet appareil n'existe plus : l'adresse de Tailscale ne mène plus à son port. Le groupe est supprimé même si Tailscale ne répond pas.
async function couperAdresse({ adresse }) {
  if (!(await lirePortsRelies()).includes(Number(new URL(adresse).port))) return;
  await retirerAdresseTailscale(Number(new URL(adresse).port)).catch((erreur) => console.error("Adresse de Tailscale non retirée :", erreur));
}
// Le serveur ne contient qu'une copie : le groupe est encore sur l'autre.
async function retirerServeurLocal(dossier, id) {
  groupesAppareil.retirerHote(dossier, id);
  await serveursLocaux.arreter(id);
  rmSync(situerServeur(DONNEES, id), { recursive: true, force: true });
  suivreServeursLocaux();
}
// L'ancien serveur donne la nouvelle adresse aux appareils des membres. Celle d'un serveur sur cet appareil est l'adresse publique que choisit le propriétaire.
async function annoncerDeplacement({ serveur, jeton }, { equipe }) {
  if (deplacementsActifs.has(serveur)) return; // l'adresse publique n'est pas encore à jour
  const { aPrevenir = [], estLocale, actuelle } = adresses.lire(serveur);
  const adresse = estLocale ? equipe.adresse : actuelle;
  if (!adresse) return;
  for (const ancien of aPrevenir) {
    const { erreur } = await demanderDeplacement(ancien, jeton, { action: "annoncer", adresse });
    if (!erreur) adresses.noter(serveur, { aPrevenir: adresses.lire(serveur).aPrevenir.filter((autre) => autre !== ancien) });
  }
}

// Première personne d'un groupe : elle en est la propriétaire, et lui donne son nom.
async function fonderGroupe(sender, { serveur, code, groupe, nom, courriel, langue, local }) {
  const { jeton, refus } = await adherer({ serveur, code }, nom);
  if (refus) return refus;
  const refusLangue = await modifierEquipe(serveur, jeton, { langue }); // avant la première note
  if (refusLangue) console.error("Groupe créé en français, langue non conservée :", refusLangue);
  const echecs = [await modifierEquipe(serveur, jeton, { nom: groupe }), await modifierProfil(serveur, jeton, { fonction: "", unite: "", organisation: "", courriel, presentation: "" })];
  for (const echec of echecs) if (echec) console.error("Groupe créé, nom ou courriel non conservé :", echec); // tous deux se modifient ensuite dans l'application
  const { personne } = contextes.get(sender.id);
  const fonde = { dossier: personne.dossier, serveur: trouverJoint(personne, serveur)?.serveur ?? serveur, jeton };
  groupesAppareil.ajouter(fonde.dossier, { ...fonde, local }); // avant la clé : si l'application s'arrête ici, le groupe et sa clé reviennent au prochain lancement
  try {
    const refus = await cles.fonder(fonde);
    if (refus) console.error("Clé de récupération non inscrite :", refus); // la page du groupe la montre, puis le serveur la reçoit quand la personne confirme
  } catch (erreur) {
    console.error("Groupe créé sans clé de récupération :", erreur); // elle se crée ensuite dans « Réglages »
  }
  ajouterGroupe(sender, { serveur, jeton, nom: corrigerNom(groupe), langue: refusLangue ? "fr" : langue, local });
}

// Change une invitation du groupe affiché. Retourne { lien }, {} ou { erreur }.
async function changerInvitation(sender, demande) {
  const { personne } = contextes.get(sender.id);
  const envoyer = (valeurs) => changerInvitations(personne.serveur, personne.jeton, valeurs);
  const moi = lireIdentifiant(personne);
  const relire = ({ chiffre }) => clesMembres.relire(personne, moi, chiffre);
  if (demande.action === "lire") {
    const { code, erreur, chiffre } = await envoyer(demande);
    return code ? { lien: creerLien({ serveur: lireAdresse(sender), code, secret: relire({ chiffre }) }) } : { erreur };
  }
  // Un nouveau rôle est signé pour le même lien, qui est peut-être déjà transmis.
  const connu = demande.action === "attribuer" ? relire(await envoyer({ action: "lire", id: demande.id })) : undefined;
  const { secret, chiffre } = demande.action === "retirer" || (demande.action === "attribuer" && !connu) ? {} : clesMembres.inviter(personne, moi, { role: demande.role, secret: connu });
  const { code, erreur } = await envoyer({ ...demande, chiffre });
  return code ? { lien: creerLien({ serveur: lireAdresse(sender), code, secret }) } : { erreur };
}
// Comme pour une invitation. estLocal : le lien ne fonctionne que sur cet appareil.
async function changerAppareil(sender, demande) {
  const { personne } = contextes.get(sender.id);
  const preparations = { ajouter: () => clesMembres.ajouterAppareil(personne), "ajouter-membre": () => clesMembres.inviter(personne, lireIdentifiant(personne), { membre: demande.id }) };
  const { secret, chiffre } = preparations[demande.action]?.() ?? {};
  const { code, ...reponse } = await changerAppareils(personne.serveur, personne.jeton, { ...demande, chiffre });
  const adresse = lireAdresse(sender);
  return code ? { lien: creerLien({ serveur: adresse, code, secret }), estLocal: estServeurLocal(adresse) } : reponse;
}
// Adresse que contiennent les liens : celle que le propriétaire a choisie, ou celle qu'emploie cet appareil.
const lireAdresse = (sender) => {
  const { serveur, liste } = contextes.get(sender.id).personne;
  return liste.lireConservee()?.equipe?.adresse || adresses.trouver(serveur);
};

// Modifie le nom du groupe, ou l'adresse publique de son serveur. Une adresse est conservée seulement si un serveur de Portulan y répond. Retourne un message si c'est impossible.
async function changerEquipe(sender, demande) {
  const [serveur, jeton] = lireConnexion(sender);
  if (!demande.adresse) return modifierEquipe(serveur, jeton, demande);
  const adresse = corrigerAdresse(demande.adresse);
  if (!adresse) return ADRESSE_PUBLIQUE_REFUSEE;
  if (!await repond(adresse)) return t("Aucun serveur Portulan ne répond à cette adresse.");
  return modifierEquipe(serveur, jeton, { adresse });
}

// --- Adresse que Tailscale donne au serveur de cet appareil (voir tailscale.js) ---

// Port du serveur, si la personne est la propriétaire du groupe et que son serveur est sur cet appareil. undefined sinon.
function lirePortProprietaire(sender) {
  const { dossier, serveur, liste } = contextes.get(sender.id).personne;
  const actuelle = adresses.trouver(serveur);
  return liste.lireConservee()?.equipe?.role === "proprietaire" && groupesAppareil.estHote(dossier, serveur, actuelle) ? Number(new URL(actuelle).port) : undefined;
}
const REFUS_ADRESSE = t("Le propriétaire choisit cette adresse sur l'appareil qui héberge le serveur.");
function expliquerTailscale(erreur) {
  console.error("Adresse de Tailscale non modifiée :", erreur);
  return /access denied/i.test(erreur.message) ? t("Tailscale refuse ce changement. Dans un terminal, tapez « sudo tailscale set --operator=$USER », puis réessayez.") : erreur.message;
}
const activations = creerActivations({ lire: lireAccesTailscale, donner: donnerAdresse, retirer: retirerAdresseTailscale, certifier: attendreCertificat, repond, activer: (page) => shell.openExternal(page), expliquer: expliquerTailscale });
// Une page fermée ou remplacée ne peut plus annuler : l'adresse ne demeure pas ouverte sans l'accord de la personne.
const pagesSuivies = new Set();
function suivrePage(sender) {
  const { id } = sender;
  if (pagesSuivies.has(id)) return;
  pagesSuivies.add(id);
  sender.on("did-navigate", () => activations.annuler(id));
  sender.once("destroyed", () => { pagesSuivies.delete(id); activations.annuler(id); });
}
function activerAdresse(sender, estPublique) {
  const port = lirePortProprietaire(sender);
  if (!port) return REFUS_ADRESSE;
  const [serveur, jeton] = lireConnexion(sender);
  suivrePage(sender);
  return activations.activer(sender.id, port, estPublique, (adresse) => modifierEquipe(serveur, jeton, { adresse }));
}
async function desactiverAdresse(sender) {
  const port = lirePortProprietaire(sender);
  if (!port) return REFUS_ADRESSE;
  const [serveur, jeton] = lireConnexion(sender);
  try {
    if ((await lirePortsRelies()).includes(port)) await retirerAdresseTailscale(port); // une autre adresse n'a aucun lien avec Tailscale
  } catch (erreur) {
    return expliquerTailscale(erreur);
  }
  return modifierEquipe(serveur, jeton, { adresse: "" });
}

// Ouvre une page à une autre place que sender. place : « onglet », « droite » ou « fenetre ». charger(page) : affiche son contenu.
// Une nouvelle fenêtre est un peu plus bas que la première et de la même taille.
function ouvrirPage(sender, place, charger, { auFond = false } = {}) {
  const fenetre = BrowserWindow.fromWebContents(sender);
  if (!fenetre) return;
  if (place !== "fenetre") {
    charger(creerOnglet(fenetre, { aDroite: place === "droite", auFond }));
    return;
  }
  const { x, y, width, height } = fenetre.getNormalBounds();
  charger(creerOnglet(creerFenetre(contextes.get(sender.id).personne, { x: x + 32, y: y + 32, width, height })));
}
// Un nouvel onglet montre la liste des projets, comme l'application à son ouverture.
const ouvrirVide = (fenetre) => fenetre && lirePage(fenetre) && creerOnglet(fenetre).loadFile(ACCUEIL);

// Vrai si la note est ouverte dans une fenêtre de cette personne.
const estOuverte = ({ fichiers }, id) => fichiers.estOuverte(id);

// Un avis ou une annonce est à afficher : l'accueil et la page d'un projet redemandent leur liste.
function prevenirPersonne(personne, evenement, ...details) {
  for (const [id, contexte] of contextes) if (contexte.personne === personne) webContents.fromId(id)?.send(evenement, ...details);
}
function prevenirPages(personne) {
  prevenirPersonne(personne, "copies");
  prevenirAnnonces(personne);
}

// État du groupe à annoncer : { etat, texte }, ou undefined. Voir avis-groupe.js.
function lireAvisGroupe(personne) {
  const { dossier, serveur, liste, veille, retrait } = personne;
  const { equipe } = liste.lireConservee();
  const etat = trouverEtat({
    refus: retrait, equipe, estHote: groupesAppareil.estHote(dossier, serveur, adresses.trouver(serveur)),
    joignable: veille.lire(), estDeplace: estDeplace(serveur), reception: liste.lireReception(), maintenant: new Date(),
  });
  return etat && { etat: etat.etat, texte: decrireEtat(etat, nommerGroupe(personne)) };
}
// Avis de toute l'application, sauf ceux que la personne a fermés depuis le démarrage : { groupe, autres, partages, copies, miseAJour, serveur }. autres : les autres groupes dont elle est retirée. Voir annonces.js.
// versionServeur : reçue avec la liste des projets, et jamais conservée. Un serveur mis à jour ne doit pas être annoncé comme ancien au démarrage.
const estProprietaire = ({ liste }) => liste.lireConservee().equipe?.role === "proprietaire"; // un texte ne parle pas du propriétaire à celui qui l'est
function lireAnnonces(personne) {
  const { annoncesFermees: { partages, copies, textes }, liste, locales, versionServeur } = personne;
  const etat = miseAJour.lire();
  const serveur = decrireServeur(versionServeur, VERSION, liste.lireConservee().equipe?.role);
  const autres = PERSONNES.filter((autre) => autre !== personne && autre.dossier === personne.dossier && autre.retrait && !autre.annoncesFermees.groupe);
  return {
    groupe: lireAvisGroupe(personne),
    autres: autres.map((autre) => ({ cle: autre.cle, texte: lireAvisGroupe(autre).texte })),
    partages: retenirOuverts(listerPartages(liste.lire(), locales.lister()), partages),
    estProprietaire: estProprietaire(personne),
    copies: completer(personne, liste.lire()).annonces.filter((texte) => !copies.has(texte)),
    miseAJour: textes.has(decrireMiseAJour(etat)) ? {} : etat,
    serveur: textes.has(serveur) ? "" : serveur,
  };
}
// Toutes les pages de la personne affichent les mêmes avis.
function prevenirAnnonces(personne) {
  const { annoncesFermees: { partages }, liste } = personne;
  for (const type of Object.keys(partages)) if (liste.lireConservee().equipe?.visibilite?.[type] !== partages[type]) delete partages[type]; // un accès retiré puis redonné est annoncé de nouveau
  const annonces = lireAnnonces(personne);
  const empreinte = JSON.stringify(annonces);
  if (empreinte === personne.annoncesEnvoyees) return;
  personne.annoncesEnvoyees = empreinte;
  prevenirPersonne(personne, "annonces", annonces);
}

// Nouvelle version de l'application (voir mise-a-jour.js). electron-builder ajoute app-update.yml, qui dit où sont les versions, à une application qui sera publiée.
const miseAJour = ouvrirMiseAJour({
  outil: existsSync(join(process.resourcesPath, "app-update.yml")) ? outilsMiseAJour.autoUpdater : undefined,
  surChangement(etat) {
    for (const personne of PERSONNES) {
      prevenirPersonne(personne, "mise-a-jour", etat); // la fenêtre « À propos »
      prevenirAnnonces(personne);
    }
    actualiserIcone();
  },
});

// Problème de la sauvegarde, par exemple un dossier introuvable, annoncé dans toutes les fenêtres de la personne.
function prevenirSauvegarde(personne) {
  for (const [id, contexte] of contextes) if (contexte.personne === personne) webContents.fromId(id)?.send("avis-sauvegarde", personne.sauvegarde.lireAvis());
}

// Liste des projets à afficher, avec les avis des copies et les notes que le serveur n'a pas encore créées.
// groupe : son dernier nom connu. Le menu du groupe demeure offert à une personne qui n'a plus accès au groupe : elle peut en afficher un autre.
function completer(personne, liste) {
  const { creations, copies, classements, conversations } = personne;
  const complete = classements.completer(creations.completer(copies.completer(liste)));
  return { ...complete, groupe: nommerGroupe(personne), annonces: [...complete.annonces, ...conversations.annonces] };
}

const lireAccessibles = (personne) => reunirLisibles(completer(personne, personne.liste.lire()));
// Les mêmes, sans lire les fichiers .md : pour les noms, les identifiants et les sortes seulement (voir lireConservee, liste.js). À employer dans une opération répétée pour chaque note.
const listerAccessibles = (personne) => reunirLisibles(completer(personne, personne.liste.lireConservee()));

// Crée une note. Sans serveur, elle est créée sur cet ordinateur, avec le même identifiant : une demande déjà reçue par le
// serveur, dont la réponse s'est perdue, ne crée pas une deuxième note. Retourne { id, nom }, ou { erreur }.
// numero : vrai pour un titre choisi par l'application. S'il est pris entre-temps, il reçoit un numéro. proprietes : voir creations.js.
async function ajouterNote(personne, { projet, nom, id = randomUUID(), numero, proprietes }) {
  const note = { projet, id, nom, ...(numero && { numero }) };
  const reponse = personne.veille.lire() === false ? { erreur: HORS_LIGNE } : await creerNote(personne.serveur, personne.jeton, note);
  if (reponse.erreur !== HORS_LIGNE) return reponse;
  const erreur = personne.creations.ajouter(note.id, { ...note, proprietes }, completer(personne, personne.liste.lire()));
  if (erreur) return { erreur };
  const { nom: attribue } = personne.creations.lire(note.id);
  preparerCopie(personne, note.id, `${projet}/${attribue}`);
  return { id: note.id, nom: attribue };
}
// Crée les fichiers d'une nouvelle note, vide sur le serveur ou pas encore envoyée.
function preparerCopie(personne, id, chemin) {
  personne.noms.suivre(id, chemin);
  const lien = relierNoteFichier(personne, chemin, () => {});
  const vide = Y.encodeStateAsUpdate(new Y.Doc());
  const { etat } = lien.ouvrir(true, vide); // le texte d'un fichier qui avait déjà ce nom devient celui de la note
  if (!etat) lien.ecrire("", vide);
  lien.fermer();
}

// Écrit le premier texte d'une nouvelle note dans son fichier. Il est envoyé avec les copies, ou à l'ouverture de la note. Hors ligne, il part à la prochaine connexion.
function deposerTexte(personne, id, chemin, texte) {
  if (!existsSync(trouverBase(personne, chemin))) preparerCopie(personne, id, chemin);
  if (!personne.copies.lire(id)) personne.dossiers.ecrire(chemin, texte);
}

// Crée une note de l'équipe, au nom de la personne, qui en est responsable. Retourne { projet, id }, ou { erreur }.
async function creerNoteEquipe(personne, { titre, type, date, entete }) {
  if (!estDate(date)) return { erreur: DATE_INVALIDE };
  if (!estTexte(titre) || !Object.hasOwn(TYPES, type)) return { erreur: t("Demande incomplète") };
  const { nom: responsable, espaceEquipe: espace } = completer(personne, personne.liste.lire());
  if (!espace) return { erreur: t("La note n'est pas créée : le serveur doit être mis à jour.") };
  const demande = titre.normalize("NFC");
  const refus = verifierNouveauNom(demande, []);
  if (refus) return { erreur: refus };
  const nom = choisirTitre(demande, date, espace.notes.map((note) => note.nom));
  const proprietes = { type: TYPES[type] ?? "", date, responsables: [responsable] };
  const creee = await ajouterNote(personne, { projet: espace.id, nom, numero: true, proprietes });
  if (creee.erreur) return { erreur: creee.erreur };
  deposerTexte(personne, creee.id, `${espace.id}/${creee.nom}`, composerNote({ type: TYPES[type], date, responsable, entete }));
  await actualiserProjets(personne); // la nouvelle note est alors dans la liste
  return { projet: espace.id, id: creee.id };
}

// --- Notes hors projet. Elles ne passent pas par le serveur. ---

// attente : identifiant d'une page de OneNote à préparer, que la page affiche. Elle est alors dans l'espace comme une note de son domaine.
function lireEspace({ nom, locales }, attente) {
  const page = estTexte(attente) ? locales.lireAttente(attente) : undefined;
  return decrireEspace(nom, [...locales.lister(), ...(page ? [{ ...page, estEnAttente: true }] : [])]);
}

// Une note hors projet a un nouveau nom, ou a été fusionnée ou supprimée : les pages qui l'affichent la demandent de nouveau.
function prevenirNote(pages, id) {
  for (const page of pages) webContents.fromId(page)?.send("renommee", id);
}
function renommerLocale(personne, { id, nom }) {
  const { locales, fichiers } = personne;
  const refus = locales.renommer(id, nom, (chemin, renommer) => fichiers.deplacer(id, chemin, renommer));
  if (!refus) suivreDossiers(personne);
  suivreVisibles(personne);
  prevenirNote(fichiers.listerPages(id), id);
  return refus;
}
async function fusionnerLocales(personne, { id, cible }) {
  // Le dernier texte écrit dans une fenêtre n'est pas encore dans le fichier : la note à retirer doit être fermée.
  if (estOuverte(personne, id)) return t("La note à ajouter est ouverte ailleurs. Fermez l'autre onglet ou l'autre fenêtre, puis fusionnez les notes.");
  suivreVisibles(personne);
  return personne.locales.fusionner(id, cible);
}

// Supprime une note, même ouverte. page : celle qui le demande, et qui affiche ensuite autre chose. Si l'ordinateur refuse, toutes les pages reprennent la note.
async function supprimerLocale(personne, { id, liens }, page) {
  const { locales, fichiers } = personne;
  const pages = fichiers.retirer(id);
  const refus = await locales.supprimer(id, liens);
  suivreVisibles(personne);
  prevenirNote(refus ? pages : pages.filter((autre) => autre !== page), id);
  return refus;
}

// Supprime une note de projet ou, si entier est vrai, le projet ou le mandat. notes : celles qui sont supprimées avec lui, ou toutes si la liste est absente. liens : vrai pour retirer les liens vers elle. Le serveur modifie les notes de l'équipe, et l'ordinateur, les notes hors projet.
async function supprimerPartagee(personne, { projet, id, liens = false, entier = false, notes }) {
  const titre = entier && reunirLisibles(personne.liste.lire()).find((autre) => autre.id === projet)?.nom;
  const chemin = entier ? titre && `${projet}/${titre}` : personne.noms.lireNom(id);
  const refus = await supprimerNote(personne.serveur, personne.jeton, { projet, id, liens, entier, notes });
  if (refus) return refus;
  if (liens && chemin) personne.locales.retirerMentions(projet, chemin.slice(projet.length + 1));
  await actualiserProjets(personne); // son fichier quitte l'ordinateur : une nouvelle note peut reprendre le même titre
  return "";
}

// Place une note simple de l'équipe parmi ses ressources, ou la remet dans la liste de ses notes. Seule sa propriété « type » change. Retourne un message, ou une chaîne vide.
function classerNoteEquipe(personne, { id, estRessource }) {
  const { espaceEquipe: espace } = completer(personne, personne.liste.lire());
  const note = espace && retirerPrincipale(espace).notes.find((autre) => autre.id === id);
  if (!note) return t("Cette note n'existe plus");
  if ((note.type === RESSOURCE) === estRessource) return "";
  if (estRessource && nommerType(note.nom, note.type) !== NOTE_SIMPLE) return t("Seule une note de type « Note » peut devenir une ressource"); // une rencontre reste dans le Journal des membres
  const { texte: actuel, ecrire, erreur } = preparerNote(personne, { projet: espace.id, note: id });
  if (erreur) return erreur;
  const texte = modifierPropriete(actuel, "type", estRessource ? RESSOURCE : null);
  if (texte === null) return t("Corrigez les métadonnées de cette note en mode source");
  ecrire(texte);
  personne.classements.noter(note, estRessource ? RESSOURCE : "");
  if (!estOuverte(personne, id)) actualiserProjets(personne); // la copie part au serveur
  prevenirPages(personne);
  return "";
}

// Archive un contact, une ressource, une idée, un projet ou un mandat, ou les remet dans les listes. estFerme : voir changerArchive (menu-note.js). La date de modification ne change pas sur l'ordinateur : la personne n'a rien écrit. Retourne un message, ou une chaîne vide.
function archiverNote(personne, { projet, note, archive, estFerme }) {
  const espace = estLocale(projet) ? lireEspace(personne) : lireAccessibles(personne).find((autre) => autre.id === projet && !estEspaceEquipe(autre));
  const trouvee = espace?.notes.find(({ id }) => id === note);
  const estFiche = trouvee && (estLocale(projet) ? lireSorte(trouvee.nom) === MANDATS : !estNotePartagee(espace) && trouvee.nom === espace.nom); // note d'un projet ou d'un mandat
  if (!trouvee || !(estFiche || (estLocale(projet) || estNotePartagee(espace)) && (estArchivable(trouvee.nom) || lireSorte(trouvee.nom) === IDEES))) return t("Cette note n'existe plus");
  const { texte: actuel, ecrire, erreur } = preparerNote(personne, { projet, note });
  if (erreur) return erreur;
  const texte = modifierPropriete(actuel, "archive", archive ? true : estFerme === true ? false : null);
  if (texte === null) return t("Corrigez les métadonnées de cette note en mode source");
  if (texte === actuel) return "";
  ecrire(texte, { conserverDate: true });
  personne.dossiers.suivre(undefined, personne.fichiers.suspendre); // le fichier va dans « Archives », ou en revient, sans attendre la prochaine liste
  suivreDossiers(personne);
  if (!estLocale(projet) && !estOuverte(personne, note)) actualiserProjets(personne); // la copie part au serveur
  prevenirPages(personne);
  return "";
}

// Restaure une note supprimée ou, si entier est vrai, un projet ou un mandat. Toutes les fenêtres de la personne l'affichent de nouveau. Retourne { id, nom }, sans id pour un projet, ou { erreur }.
async function restaurer(personne, { projet, id, entier = false }) {
  const reponse = estLocale(projet) ? personne.locales.restaurer(id) : await restaurerNote(personne.serveur, personne.jeton, { projet, id, entier });
  if (reponse.erreur) return reponse;
  if (estLocale(projet)) suivreVisibles(personne); // une note restaurée a le niveau de visibilité qu'elle avait
  else await actualiserProjets(personne);
  prevenirPages(personne);
  return reponse;
}

// Versions et commentaires d'une note que l'appareil conserve : ceux d'une note hors projet, ou ceux qui précèdent le partage d'une note. Retourne l'identifiant sous lequel ils sont, ou undefined.
function trouverConservees({ locales, liste }, { projet, id }) {
  if (estLocale(projet)) return id;
  if (locales.versions.lister(id).length > 0 || locales.commentaires.lire(id).date) return id;
  const espace = liste.lireConservee().projets.find((autre) => autre.id === projet);
  return espace?.notes.find((note) => note.id === id)?.nom === espace?.nom ? locales.trouverMandatPartage(projet) : undefined;
}

// Historique d'une note, avec la forme de la réponse du serveur : { versions }, de la plus récente à la plus ancienne, ou { erreur }. Les versions antérieures au partage suivent celles du serveur : seul l'auteur les a.
async function listerVersionsNote(personne, { projet, id }) {
  const { locales, liste, serveur, jeton } = personne;
  if (estLocale(projet)) locales.relever(id);
  const reponse = estLocale(projet) ? { versions: [] } : await demanderVersions(serveur, jeton, { projet, id });
  const conservee = trouverConservees(personne, { projet, id });
  if (reponse.erreur || !conservee) return reponse;
  const auteur = liste.lireConservee().nom ?? personne.nom;
  const anterieures = locales.versions.lister(conservee).reverse().map((version) => {
    const { debut, fin, personnes, depart = false } = locales.versions.lire(conservee, version);
    return { version, debut, fin, depart, personnes: personnes.map(() => auteur) };
  });
  const suivantes = anterieures.length > 0 ? reponse.versions.filter(({ depart, copie }) => !depart && !copie) : reponse.versions; // la première du serveur répète la dernière d'avant le partage, et une copie répète celle que les membres lisaient
  return { versions: [...suivantes, ...anterieures] };
}

// Exclusions des conversations que l'appareil conserve (voir historique.js du serveur). recues : celles du serveur, pour une note partagée.
// Si une version antérieure au partage a été restaurée, celles du serveur commencent avant le partage et sont complètes. Autrement, elles s'ajoutent à celles de l'appareil.
function reunirExclusions({ locales }, conservee, recues = []) {
  const derniere = locales.versions.lister(conservee).at(-1);
  const partage = derniere ? locales.versions.lire(conservee, derniere).debut : "";
  return recues.some(({ debut }) => debut <= partage) ? recues : [...locales.versions.lireExclusions(conservee), ...recues];
}
// Exclusions de la page d'une version que l'appareil conserve. La version qui suit la dernière est la première du serveur, si la note est partagée.
async function situerExclusions(personne, { projet, id }, conservee, version) {
  const { locales, serveur, jeton } = personne;
  if (estLocale(projet) || version !== locales.versions.lister(conservee).at(-1)) return locales.versions.lireExclusionsVersion(conservee, version);
  const { versions = [] } = await demanderVersions(serveur, jeton, { projet, id });
  return locales.versions.lireExclusionsVersion(conservee, version, versions.findLast(({ copie }) => !copie)?.debut);
}
// Conversations d'une version que l'appareil conserve : les siennes, et celles que le serveur a reçues des autres membres. undefined : un serveur plus ancien n'associe pas les commentaires d'une note partagée à ses versions.
async function lireConversationsVersion(personne, note, conservee, exclusions) {
  const { locales, liste, serveur, jeton } = personne;
  const { conversations = [], exclusions: recues } = !estLocale(note.projet) || trouverSuivie(personne, note) ? await demanderCommentaires(serveur, jeton, { ...note, toutes: true }) : {};
  if (!estLocale(note.projet) && !recues) return undefined;
  return retenirConversations(ajouterConservees(personne, note, conversations, locales.commentaires.montrer(conservee, liste.lireConservee().nom ?? personne.nom)), exclusions);
}

// Page d'une version : { texte, precedent, retabli, conversations, sortants }, ou { erreur }. Voir demanderVersion.
// sortants : nombre de commentaires qu'une restauration retirerait de la note. Un serveur plus ancien n'associe pas les commentaires aux versions : conversations est alors absent.
async function lirePageVersion(personne, demande) {
  const lue = await lireVersionNote(personne, demande);
  if (lue.erreur || !lue.conversations) return lue;
  const { conversations: actuelles = [] } = await demanderCommentairesNote(personne, { projet: demande.projet, id: demande.id });
  const demeurent = new Set(lue.conversations.map(({ id }) => id));
  const sortants = actuelles.filter(({ id }) => !demeurent.has(id)).flatMap(({ commentaires }) => commentaires.filter(({ supprime }) => !supprime)).length;
  return { ...lue, sortants };
}
async function lireVersionNote(personne, { projet, id, version }) {
  const { locales, liste, serveur, jeton } = personne;
  const conservee = trouverConservees(personne, { projet, id });
  const versions = conservee ? locales.versions.lister(conservee) : [];
  const rang = versions.indexOf(version);
  if (rang === -1) {
    if (estLocale(projet)) return { erreur: t("Cette version n'existe pas") };
    const recue = await demanderVersion(serveur, jeton, { projet, id, version });
    if (!conservee || !recue.conversations) return recue;
    const siennes = locales.commentaires.montrer(conservee, liste.lireConservee().nom ?? personne.nom);
    return { ...recue, conversations: ajouterConservees(personne, { projet, id }, recue.conversations, retenirConversations(siennes, reunirExclusions(personne, conservee, recue.exclusions))) };
  }
  const lue = locales.versions.lire(conservee, version);
  const precedent = rang > 0 ? locales.versions.lire(conservee, versions[rang - 1]).texte : null;
  const exclusions = await situerExclusions(personne, { projet, id }, conservee, version);
  const conversations = await lireConversationsVersion(personne, { projet, id }, conservee, exclusions);
  if (estLocale(projet)) return { texte: lue.texte, precedent, conversations, exclusions, retabli: locales.actualiserVersion(id, lue) };
  const nom = liste.lireConservee().projets.find((autre) => autre.id === projet)?.notes.find((note) => note.id === id)?.nom ?? "";
  return { texte: lue.texte, precedent, conversations, exclusions, ...(liste.trouverDroit(projet, id) === "modification" && { retabli: locales.actualiserVersion(conservee, lue, `${projet}/${lireDossier(nom)}`) }) };
}

// Remplace le texte d'une note par celui d'une version. Retourne un message, ou une chaîne vide.
async function retablirVersionNote(personne, { projet, id, version }) {
  const { locales, serveur, jeton } = personne;
  const conservee = trouverConservees(personne, { projet, id });
  if (!estLocale(projet) && !(conservee && locales.versions.lister(conservee).includes(version))) return retablirVersion(serveur, jeton, { projet, id, version });
  const { retabli, conversations, exclusions, erreur } = await lireVersionNote(personne, { projet, id, version });
  if (erreur) return erreur;
  if (!estLocale(projet) && conversations) return retablirVersion(serveur, jeton, { projet, id, texte: retabli, exclusions }); // les commentaires des autres membres quittent aussi la note
  const note = preparerNote(personne, { projet, note: id });
  if (note.erreur) return note.erreur;
  if (retabli !== note.texte) note.ecrire(retabli, { exclusions });
  if (estLocale(projet)) suivreVisibles(personne);
  else if (!estOuverte(personne, id)) actualiserProjets(personne); // la copie part au serveur
  prevenirPages(personne);
  if (estLocale(projet)) prevenirPersonne(personne, "commentaires", id);
  return "";
}

// Ce que le serveur conserve d'une note hors projet : { id, estLisible, commentaires }, ou undefined. estLisible : tous les membres en lisent le texte et la commentent.
const trouverSuivie = ({ liste }, { projet, id }) => (estLocale(projet) ? liste.lireConservee().suivies?.find((suivie) => suivie.id === id) : undefined);

// Conversations de la note : celles du serveur et celles que l'appareil conserve, sauf celles qu'une restauration a retirées.
// Pour une note hors projet, l'appareil a l'historique complet : ses exclusions valent aussi pour les conversations du serveur.
function joindreConservees(personne, note, conversations) {
  const { locales, liste } = personne;
  const conservee = trouverConservees(personne, note);
  if (!conservee) return conversations;
  const exclusions = reunirExclusions(personne, conservee, estLocale(note.projet) ? [] : personne.conversations.lireExclusions(note.id));
  const siennes = retenirConversations(locales.commentaires.montrer(conservee, liste.lireConservee().nom ?? personne.nom), exclusions);
  return ajouterConservees(personne, note, estLocale(note.projet) ? retenirConversations(conversations, exclusions) : conversations, siennes);
}
// estPrivee : antérieure au partage de la note, les autres personnes ne la voient pas. estEnvoyee : sur le serveur, pour une note hors projet.
function ajouterConservees(personne, note, conversations, siennes) {
  const estLocaleSeulement = estLocale(note.projet) && !trouverSuivie(personne, note)?.estLisible;
  return [...(estLocaleSeulement ? siennes : siennes.map((conversation) => ({ ...conversation, estPrivee: true }))), ...(estLocale(note.projet) ? conversations.map((conversation) => ({ ...conversation, estEnvoyee: true })) : conversations)];
}
// Commentaires d'une note pour sa page : { conversations, horsLigne }, ou { erreur }.
async function demanderCommentairesNote(personne, note) {
  let reponse = { conversations: [] };
  if (!estLocale(note.projet) || trouverSuivie(personne, note)) reponse = await personne.conversations.demander(note);
  if (reponse.erreur && estLocale(note.projet)) reponse = { conversations: [] }; // la liste reçue date : ceux de l'appareil restent affichés
  return reponse.erreur ? reponse : { ...reponse, conversations: joindreConservees(personne, note, reponse.conversations) };
}
// Une réponse à une conversation que l'appareil conserve y demeure. Un nouveau commentaire sur une note que les membres lisent va au serveur.
async function commenterNoteAffichee(personne, { projet, id, demande }) {
  const { conversations, locales } = personne;
  const conservee = trouverConservees(personne, { projet, id });
  const connues = conservee ? locales.commentaires.lire(conservee).conversations : [];
  const estConservee = connues.some((conversation) => [demande.id, demande.conversation].includes(conversation.id) || conversation.commentaires.some((commentaire) => commentaire.id === demande.id));
  const suivie = trouverSuivie(personne, { projet, id });
  const estEnvoyee = suivie !== undefined && (demande.action === "ajouter" && !demande.conversation ? suivie.estLisible : true);
  if ((!estLocale(projet) || estEnvoyee) && !estConservee) {
    const reponse = await conversations.commenter({ projet, id, demande });
    return reponse.erreur ? reponse : { ...reponse, conversations: joindreConservees(personne, { projet, id }, reponse.conversations) };
  }
  if (estLocale(projet) && !locales.lireNom(id)) return { erreur: t("Cette note n'existe plus") };
  const { erreur } = locales.commentaires.commenter(conservee, demande, "");
  if (erreur) return { erreur };
  if (estLocale(projet)) suivreVisibles(personne); // ses autres appareils les reçoivent
  return { conversations: joindreConservees(personne, { projet, id }, estLocale(projet) && !suivie ? [] : conversations.lire(id)) };
}

// Supprime définitivement une note déjà supprimée ou, si entier est vrai, un projet ou un mandat. Retourne un message en cas d'échec.
async function effacer(personne, { projet, id, entier = false }) {
  const refus = estLocale(projet) ? personne.locales.effacer(id) : await effacerNote(personne.serveur, personne.jeton, { projet, id, entier });
  if (refus) return refus;
  const partagee = entier ? personne.locales.trouverMandatPartage(projet) : id;
  if (partagee) personne.locales.versions.effacer(partagee); // celles d'avant le partage
  if (estLocale(projet)) suivreVisibles(personne); // ses autres ordinateurs l'apprennent
  else await actualiserProjets(personne);
  prevenirPages(personne);
}

// Crée un mandat dans l'équipe. Un serveur plus ancien ne conserve pas les mandats : la note est alors hors projet. Retourne { projet, id }, où id est absent pour un mandat de l'équipe, ou { erreur }.
// id : facultatif, pour qu'une demande reprise ne crée pas un deuxième mandat. corps et motsCles : facultatifs, ceux d'une page de OneNote.
async function ajouterMandat({ serveur, jeton, liste, locales }, { id: demande = randomUUID(), nom, date, responsable, attribution, etat, corps, motsCles }) {
  if (!estDate(date)) return { erreur: DATE_INVALIDE };
  if (offreMandats(liste.lireConservee())) return creerMandat(serveur, jeton, { id: demande, nom, texte: joindreCorps(composerMandat({ date, etat, attribution }), { corps, motsCles }), responsable });
  const { id, erreur } = locales.creerMandat({ nom, date, etat });
  return erreur ? { erreur } : { projet: ESPACE, id };
}

// Inscrit dans des notes personnelles l'accès que le propriétaire de l'équipe a choisi pour leur type. Retourne un message, ou une chaîne vide.
function inscrireAcces({ locales }, { type, niveau, notes }) {
  const refusees = [];
  for (const { id, nom, type: genre } of locales.lister().filter((note) => notes.includes(note.id) && trouverType(lireSorte(note.nom)) === type)) {
    const texte = modifierPropriete(locales.lireTexte(id), "visibilite", ecrireNiveau(type, niveau));
    if (texte === null) refusees.push(t`« ${nommerTitreComplet({ nom, type: genre })} »`);
    else locales.ecrireTexte(id, texte, { conserverDate: true });
  }
  return refusees.length > 0 ? t`Corrigez les métadonnées de ${refusees.join(", ")} en mode source` : "";
}

// Confirme le partage des notes que l'avis nomme. demandes : [{ type, niveau, notes }], où niveau est l'accès affiché à la personne et notes, des identifiants. page : celle qui fait la demande.
// La fenêtre dit aussi que le serveur conservera les notes de ces domaines : ils sont alors synchronisés au complet.
// Un refus n'arrête pas les autres notes. Retourne le premier message, ou une chaîne vide.
async function confirmerPartages(personne, page, demandes) {
  const partages = listerPartages(personne.liste.lire(), personne.locales.lister());
  const refus = [];
  const confirmes = [];
  for (const { type, niveau, notes } of demandes) {
    const partage = partages.find((autre) => autre.type === type);
    if (!partage) continue; // déjà confirmé dans une autre fenêtre
    if (partage.niveau !== niveau) {
      refus.push(t`${estProprietaire(personne) ? t("Vous avez") : t("Le propriétaire a")} changé l'accès entre-temps. Fermez cette fenêtre, puis réessayez.`);
      continue;
    }
    const lister = (source) => partage.notes.filter((note) => note.source === source && notes.includes(note.id)).map(({ id }) => id);
    refus.push(inscrireAcces(personne, { type, niveau, notes: lister(LOCALE) }));
    for (const projet of lister(SUR_SERVEUR)) refus.push(await modifierVisibiliteProjet(personne.serveur, personne.jeton, { projet, niveau }));
    refus.push(await partagerMandats(personne, page, lister(MANDAT_LOCAL)));
    confirmes.push(type);
  }
  const { choix } = personne.liste.lireConservee().synchronisation ?? {};
  const synchronise = choix === undefined ? undefined : ajouterEspaces(choix, confirmes); // un serveur plus ancien n'a pas de choix
  if (synchronise) refus.push(await reglerSynchronisation(personne.serveur, personne.jeton, { choix: synchronise, precedent: choix }));
  suivreVisibles(personne);
  await actualiserProjets(personne);
  prevenirPages(personne);
  return refus.find(Boolean) ?? "";
}

// Partage une note personnelle avec des membres de l'équipe : { id, participants }, où participants associe un membre à son droit. Le serveur la conserve ensuite, sous le même identifiant, et l'ordinateur en a une copie, comme pour un projet.
// page : celle qui fait la demande, et qui ouvre ensuite la note partagée. Un envoi interrompu peut être repris. Retourne { projet, id }, ou { erreur }.
async function partagerPersonnelle(personne, page, { id, participants }) {
  const { fichiers } = personne;
  if (fichiers.listerPages(id).some((autre) => autre !== page)) return { erreur: t("Cette note est ouverte ailleurs. Fermez l'autre onglet ou l'autre fenêtre, puis partagez la note.") };
  const partage = await placerSurServeur(personne, id, participants);
  if (partage.erreur) return partage;
  await actualiserProjets(personne);
  prevenirPages(personne);
  return partage;
}
async function placerSurServeur({ serveur, jeton, locales, fichiers }, id, participants) {
  const nom = locales.lireNom(id);
  if (!nom) return { erreur: t("Cette note n'est plus sur cet appareil") };
  const dossier = lireDossier(nom);
  const type = trouverType(lireSorte(nom));
  const { visibilite } = locales.lister().find((note) => note.id === id);
  const lu = locales.lirePartage(id, `note/${lireSorte(nom)}`);
  const texte = modifierPropriete(lu, "visibilite", null) ?? lu; // son espace contient maintenant cet accès : un participant ne peut pas le modifier
  const { projet, nom: titre, erreur } = await partagerNote(serveur, jeton, { id, type, nom: nom.slice(dossier.length), texte, niveau: lireNiveauNote(type, visibilite), participants });
  if (erreur) return { erreur };
  fichiers.retirer(id);
  const refus = await locales.partager(id, { projet, titre, note: id });
  return refus ? { erreur: refus } : { projet, id };
}
// Place sur le serveur les notes dont tous les membres modifient le contenu : le propriétaire a choisi cet accès, et leur auteur l'a accepté.
// Une note affichée attend que sa page se ferme : la personne y écrit. D'ici là, les membres en lisent une copie. Un échec est repris à la prochaine demande.
async function ouvrirAuxMembres(personne) {
  if (personne.ouvreAuxMembres) return;
  personne.ouvreAuxMembres = true;
  try {
    const { liste, locales } = personne;
    let nombre = 0;
    for (const { id, nom, visibilite } of locales.lister()) {
      const type = trouverType(lireSorte(nom));
      if (!type || lireNiveauApplique(type, visibilite, liste.lireConservee().equipe?.visibilite) !== ECRITURE || locales.estVierge(id) || preparerAffichees(personne)(id)) continue;
      const { erreur } = await placerSurServeur(personne, id, {});
      if (erreur) console.error(`Note ${id} non placée sur le serveur :`, erreur);
      if (erreur === HORS_LIGNE) break;
      if (!erreur) nombre += 1;
    }
    if (nombre === 0) return;
    await actualiserProjets(personne);
    prevenirPages(personne);
  } finally {
    personne.ouvreAuxMembres = false;
  }
}

// Envoie à l'équipe des mandats de cet ordinateur, désignés par leur identifiant. page : celle qui fait la demande. La personne en devient responsable. Un titre qu'elle a déjà dans l'équipe reçoit un numéro.
// Un envoi interrompu peut être repris : un mandat déjà envoyé n'est plus sur l'ordinateur. Retourne un message, ou une chaîne vide.
async function partagerMandats(personne, page, mandats) {
  const { serveur, jeton, locales, fichiers } = personne;
  for (const id of mandats) {
    const chemin = locales.lireNom(id);
    if (!chemin) continue;
    const nom = chemin.slice(lireDossier(chemin).length);
    if (fichiers.listerPages(id).some((autre) => autre !== page)) return t`La note « ${nom} » est ouverte ailleurs. Fermez l'autre onglet ou l'autre fenêtre, puis partagez les notes.`;
    const { projet, nom: titre, erreur } = await creerMandat(serveur, jeton, { id, nom, texte: locales.lirePartage(id), numero: true });
    if (erreur) return t`« ${nom} » : ${erreur}`;
    const pages = fichiers.retirer(id);
    const refus = await locales.partager(id, { projet, titre });
    prevenirNote(pages, id); // la page qui affiche le mandat ouvre celui du serveur
    if (refus) return t`« ${nom} » : ${refus}`;
  }
  return "";
}

// Classe un projet dans des mandats. choisis : tous les mandats choisis, pour ceux de cet ordinateur. ajouts et retraits : ce qui change dans ceux de l'équipe.
async function classer({ serveur, jeton, locales }, { projet, nom, choisis, ajouts, retraits }) {
  const refus = ajouts.length + retraits.length > 0 ? await classerProjet(serveur, jeton, { projet, ajouts, retraits }) : undefined;
  return refus ?? locales.classer(nom, choisis);
}

// Relie la page à une note hors projet. Elle s'ouvre toujours, avec ou sans serveur.
function relierLocale(sender, { personne: { locales, fichiers } }, id) {
  const partage = locales.trouverPartage(id);
  if (partage) return { remplacante: partage.note, projet: partage.projet }; // une note envoyée à l'équipe
  const actuelle = locales.suivreFusions(id);
  if (actuelle !== id) return { remplacante: actuelle };
  const remise = locales.remettreVierge(id); // note du jour vide, retirée depuis : la page précédente, ou un onglet rouvert
  if (remise && remise !== id) return { remplacante: remise };
  const nom = locales.lireNom(id);
  if (!nom && locales.estSupprimee(id)) return { erreur: SUPPRIMEE, supprimee: true };
  if (!nom) return { erreur: t("Cette note n'est plus sur cet appareil") };
  const chemin = `${ESPACE}/${nom}`;
  if (!fichiers.estReliee(id, sender.id, chemin)) {
    fichiers.relier(id, chemin, sender.id, (resultat) => {
      if (!sender.isDestroyed()) sender.send("modification", id, resultat);
    });
    reglerSource(sender, false);
  }
  return { id, nom: locales.lireAttente(id)?.nom ?? nom, droit: "modification", locale: true };
}

// Suit le nouveau nom d'une note du serveur. Les liens des notes hors projet vers cette note le suivent aussi.
function suivreNom({ noms, locales, liste }, id, chemin) {
  const ancien = noms.lireNom(id);
  const estProjet = ancien !== undefined && ancien !== chemin && liste.estNoteProjet(ancien);
  noms.suivre(id, chemin);
  if (ancien === undefined || ancien === chemin) return;
  if (ancien.split("/")[0] !== chemin.split("/")[0]) { // elle a changé de projet
    locales.suivreDeplacement(ancien, chemin);
    return;
  }
  const [projet, avant, apres] = [chemin.split("/")[0], ...[ancien, chemin].map((nom) => nom.slice(nom.indexOf("/") + 1))];
  const { nom: personne, mandats = [], autresMandats = [] } = liste.lire();
  if (estProjet && mandats.some((mandat) => mandat.id === projet)) {
    // Une note de la personne nomme un mandat sans dire lequel, si deux mandats ont ce titre : elle suit seulement celui qu'elle désigne.
    const sources = [...mandats, ...autresMandats].map((mandat) => (mandat.id === projet ? { ...mandat, nom: avant } : mandat));
    if (trouverMandat(sources, avant, personne).id === projet) locales.renommerMandat(avant, apres);
  }
  else if (estProjet) locales.renommerProjet(avant, apres);
  locales.corriger(projet, avant, apres);
}

// Demande au serveur les notes créées sans lui. Si un nom a été pris entre-temps, la note reçoit un numéro.
function envoyerCreations(personne) {
  return personne.envoi ??= envoyer(personne).finally(() => { personne.envoi = undefined; });
}
// Au retour du serveur : les notes d'abord, puis leurs commentaires.
async function reprendreEnvois(personne) {
  await envoyerCreations(personne);
  await personne.conversations.reprendre();
}
const refusees = new Set(); // notes refusées pendant qu'une page les affiche
async function envoyer(personne) {
  if (personne.veille.lire() === false) return;
  const { creations, copies, serveur, jeton } = personne;
  const enAttente = creations.lister();
  for (const { id, projet, nom, description } of enAttente) {
    const reponse = await creerNote(serveur, jeton, { projet, id, nom, description, numero: true });
    if (reponse.erreur === HORS_LIGNE) return;
    if (reponse.refus) {
      refusees.add(id);
      if (estOuverte(personne, id)) continue; // mise de côté à la prochaine demande, quand la page sera fermée
      copies.abandonner(id);
    } else if (reponse.erreur) {
      console.error(`Note « ${nom} » non créée :`, reponse.erreur);
      continue;
    }
    creations.retirer(id);
    if (!reponse.refus) refusees.delete(id);
    if (reponse.nom && !estOuverte(personne, id)) suivreNom(personne, id, `${projet}/${reponse.nom}`);
  }
  if (creations.lister().length < enAttente.length) prevenirPages(personne);
}

// Projets, mandats et espaces de la dernière liste reçue, d'après leur identifiant : { nom, sorte }. Un projet retiré à la personne est dans « autres ».
function listerConnus({ liste }) {
  const { projets = [], autres = [], mandats = [], autresMandats = [], espaceEquipe, notesPartagees = [], espacesVisibles = [] } = liste.lire();
  return new Map([...projets, ...autres, ...mandats, ...autresMandats, ...(espaceEquipe ? [espaceEquipe] : []), ...notesPartagees, ...espacesVisibles].map(({ id, nom, sorte }) => [id, { nom, sorte }]));
}
// Demande la liste des projets au serveur, puis copie les notes qui ont changé, sans attendre la fin de la copie.
const DELAI_COPIES = 5 * 60_000; // entre deux vérifications, pendant que l'application est ouverte
async function actualiserProjets(personne) {
  const { copies, liste, serveur, jeton } = personne;
  await suivreDeplacement(personne);
  await reprendreEnvois(personne);
  const recue = await demanderProjets(serveur, jeton, nommerOrdinateur());
  const reponse = personne.estEnSuppression ? { erreur: HORS_LIGNE } : recue;
  if (reponse.erreur !== HORS_LIGNE) {
    personne.estRefusee = reponse.refus === true;
    personne.retrait = reponse.retire || (reponse.expire && "expire") || undefined; // voir trouverEtat (avis-groupe.js)
    if (!personne.retrait) personne.annoncesFermees.groupe = false;
  }
  if (personne.veille.lire() !== (reponse.erreur !== HORS_LIGNE)) personne.veille.verifier(); // la bannière suit cette réponse sans attendre
  if (reponse.projets) personne.versionServeur = reponse.version ?? null;
  const accessibles = reunirLisibles(reponse);
  if (reponse.equipe) personne.langueGroupe = reponse.equipe.langue; // avant les dossiers, dont elle donne les noms
  if (reponse.equipe) clesMembres.suivre(personne, reponse.equipe).catch((erreur) => console.error("Clés des membres non vérifiées :", erreur));
  personne.dossiers.suivre(reponse, personne.fichiers.suspendre);
  suivreNoms(personne, accessibles);
  const connus = listerConnus(personne);
  for (const { id, nom, sorte, empreintes } of reponse.projetsRetires ?? []) connus.set(id, { nom, sorte, estSupprime: true, empreintes });
  if (reponse.projets || reponse.retire) copies.synchroniser(accessibles, connus, reponse.retire); // une personne retirée de l'équipe n'a plus aucun projet
  if (reponse.equipe) annoncerDeplacement(personne, reponse).catch((erreur) => console.error("Nouvelle adresse non annoncée :", erreur));
  if (reponse.notifications) personne.conversations.synchroniser([...accessibles, { id: ESPACE, notes: reponse.suivies ?? [] }]).catch((erreur) => console.error("Commentaires non copiés :", erreur.message)); // un serveur plus ancien n'a pas de commentaires
  if (reponse.synchronisation?.choix) personne.synchronisation.suivre(reponse.synchronisation.revision);
  const { notifications } = liste.lireConservee();
  const suivie = liste.suivre(reponse);
  if (reponse.envoyees) personne.visibles.suivre(reponse.envoyees, reponse.suivies); // d'après l'accès que cette liste donne. Un serveur plus ancien ne conserve pas ces notes
  ouvrirAuxMembres(personne); // une note qui était affichée à la dernière fermeture de Portulan
  if (JSON.stringify(suivie.notifications) !== JSON.stringify(notifications)) prevenirPersonne(personne, "notifications");
  prevenirGroupes(personne);
  prevenirAnnonces(personne);
  suivreDossiers(personne);
  personne.things.suivre(listerProjetsThings(personne)); // sans attendre : macOS peut demander une autorisation à la personne
  return { nom: personne.nom, ...completer(personne, suivie) };
}

// Une notification arrive sans qu'une note soit ouverte. La demande est légère : seule la liste des notifications est transmise.
const DELAI_NOTIFICATIONS = 30_000;
function noterNotifications(personne, { notifications, erreur }) {
  if (notifications && personne.liste.noterNotifications(notifications)) {
    prevenirPersonne(personne, "notifications");
    for (const note of new Set(notifications.filter(({ projet }) => estLocale(projet)).map(({ note }) => note))) prevenirPersonne(personne, "commentaires", note); // la page d'une note de l'appareil n'a pas de connexion avec le serveur
    prevenirGroupes(personne);
  }
  return erreur ?? "";
}
async function actualiserNotifications(personne) {
  if (personne.veille.lire() === false || !personne.liste.lireConservee().notifications) return;
  const reponse = await demanderNotifications(personne.serveur, personne.jeton);
  if (reponse.refus) await actualiserProjets(personne); // la personne vient d'être retirée du groupe : elle l'apprend sans attendre la prochaine liste
  else noterNotifications(personne, reponse);
}

// Une note personnelle a changé : ses copies sur le serveur, pour les autres membres et pour les autres ordinateurs de la personne, la suivent. Le délai réunit les lettres écrites en peu de temps.
const DELAI_VISIBLES = 500;
function suivreVisibles(personne) {
  clearTimeout(personne.attenteVisibles);
  personne.attenteVisibles = setTimeout(() => {
    prevenirAnnonces(personne); // une note à partager a pu être renommée ou supprimée
    const { envoyees, suivies, synchronisation } = personne.liste.lireConservee();
    if (personne.veille.lire() === false) return;
    if (envoyees) personne.visibles.suivre(undefined, suivies);
    ouvrirAuxMembres(personne);
    if (synchronisation?.choix) personne.synchronisation.suivre();
  }, DELAI_VISIBLES);
}

// Renomme les fichiers des notes que le serveur a renommées depuis la dernière ouverture.
// Une note ouverte est laissée à sa page, qui surveille son fichier.
const suivreNoms = (personne, projets) => personne.noms.grouper(() => {
  for (const { id: projet, notes } of projets) {
    for (const { id, nom } of notes) {
      const chemin = `${projet}/${nom}`;
      const autre = personne.noms.trouverAutre(id, chemin);
      if (!estCheminValide(chemin) || estOuverte(personne, id) || (autre && estOuverte(personne, autre))) continue;
      try {
        suivreNom(personne, id, chemin);
      } catch (erreur) {
        console.error("Fichier non renommé :", erreur.message); // nouvelle tentative à l'ouverture de la note
      }
    }
  }
});

// Trouve une note par son nom, « projet/note ». Une note déjà copiée se trouve sans serveur.
// Retourne { projet, id, estProjet }, ou { erreur }. Une personne qui a le droit « modification » crée la note si elle n'existe pas.
async function trouverNote({ noms, serveur, jeton, liste, locales }, chemin) {
  if (!estCheminValide(chemin)) return { erreur: REFUS };
  const separation = chemin.indexOf("/");
  const projet = chemin.slice(0, separation);
  if (estLocale(projet)) {
    const nom = chemin.slice(separation + 1);
    const id = locales.trouver(nom);
    return id ? { projet, id, estProjet: false } : { erreur: locales.estNomSupprime(nom) ? SUPPRIMEE : t("Cette note n'existe pas") };
  }
  const { id, erreur } = noms.trouverCopie(chemin) ?? await demanderNote(serveur, jeton, { projet, nom: chemin.slice(separation + 1) });
  if (erreur === HORS_LIGNE) return { erreur: t("Cette note n'est pas disponible hors ligne") };
  return erreur ? { erreur } : { projet, id, estProjet: liste.estNoteProjet(chemin) };
}

// Mentions d'une note : { projet, id }. Sans serveur, elles viennent des copies, dans les projets de la dernière liste reçue.
// Les notes hors projet s'y ajoutent : le serveur ne les connaît pas.
async function trouverMentions(personne, demande) {
  const { copies, locales } = personne;
  const { projet, id } = demande;
  const espace = lireEspace(personne);
  if (estLocale(projet)) {
    const cible = { projet, id, nom: locales.lireNom(id) };
    if (!cible.nom) return {};
    const { projetsCopies, lireTexte } = lireCopies(copies, lireAccessibles(personne));
    return { mentions: [...listerMentionsEspace(espace, cible, undefined, locales.lireTexte), ...listerMentions(projetsCopies, cible, lireTexte)] };
  }
  const reponse = await trouverMentionsProjets(personne, demande);
  const trouve = lireAccessibles(personne).find((autre) => autre.id === projet);
  const note = trouve?.notes.find((autre) => autre.id === id);
  if (!reponse.mentions || !note) return reponse;
  const nomProjet = note.nom === trouve.nom && !estMandatEquipe(trouve) ? trouve.nom : undefined;
  return { mentions: [...reponse.mentions, ...listerMentionsEspace(espace, { projet, id, nom: note.nom }, nomProjet, locales.lireTexte)] };
}
async function trouverMentionsProjets(personne, { projet, id }) {
  const { serveur, jeton, copies } = personne;
  const reponse = personne.veille.lire() === false ? { erreur: HORS_LIGNE } : await demanderMentions(serveur, jeton, { projet, id });
  if (reponse.erreur !== HORS_LIGNE) return reponse;
  const projets = lireAccessibles(personne);
  const note = projets.find((autre) => autre.id === projet)?.notes.find((autre) => autre.id === id);
  if (!note) return reponse;
  const { projetsCopies, lireTexte } = lireCopies(copies, projets);
  return { mentions: listerMentions(projetsCopies, { projet, ...note }, lireTexte) };
}

// Textes conservés sur l'ordinateur. Une note jamais copiée est absente de projetsCopies.
function lireCopies(copies, projets) {
  const textes = new Map(projets.flatMap(({ notes }) => notes.map(({ id }) => [id, copies.lire(id)])));
  return {
    projetsCopies: projets.map((projet) => ({ ...projet, notes: projet.notes.filter(({ id }) => textes.get(id) !== null) })),
    lireTexte: (id) => textes.get(id),
  };
}

// Cherche dans les notes. Sans serveur, ou avec un serveur plus ancien, la recherche lit les copies : enCopies est alors vrai.
async function rechercher(personne, recherche) {
  const { serveur, jeton, liste, copies } = personne;
  const reponse = personne.veille.lire() === false ? { erreur: HORS_LIGNE } : await demanderRecherche(serveur, jeton, recherche);
  if (!reponse.erreur) return reponse;
  const { projetsCopies, lireTexte } = lireCopies(copies, lireAccessibles(personne));
  const reglages = completerListes(liste.lireConservee()?.equipe?.reglages);
  const mandats = new Set(projetsCopies.filter(estMandatEquipe).map(({ id }) => id));
  const listerChampsProjet = (projet) => listerChampsCherches(estCible(projet) ? projet : mandats.has(projet) ? "mandats" : "projets", reglages);
  return { notes: chercherNotes(projetsCopies, recherche, lireTexte, listerChampsProjet), enCopies: true };
}

const trouverBase = ({ bases }, chemin) => situerVersion(bases, chemin); // version commune
const relierNoteFichier = (personne, chemin, surModification) => relierFichier(personne.dossiers.acceder(chemin), trouverBase(personne, chemin), surModification);

// Liens de la section « Ressources » de chaque note : ils sont lus dans les fichiers de l'ordinateur, sans demande au serveur.
const lireRessources = (personne) => listerLiens(lireAccessibles(personne), personne.locales.lister(), personne.copies.lire, personne.locales.lireTexte);

// Note à exporter, telle qu'elle est sur l'ordinateur (voir exportation.js). Une page l'y enregistre une demi-seconde après la dernière lettre.
function lireNoteExportee(personne, { projet, note, proprietes }) {
  const espace = estLocale(projet) ? lireEspace(personne) : lireAccessibles(personne).find(({ id }) => id === projet);
  const trouvee = espace?.notes.find(({ id }) => id === note);
  if (!trouvee) return { erreur: t("Cette note n'existe plus") };
  const texte = estLocale(projet) ? personne.locales.lireTexte(note) : personne.copies.lire(note);
  if (texte === null) return { erreur: t("Cette note n'est pas encore sur cet appareil. Ouvrez-la, puis exportez-la.") };
  const estPrincipale = trouvee.nom === espace.nom; // note d'un projet ou d'un mandat de l'équipe : ses participants sont ceux du serveur
  const sorte = estPrincipale ? (estMandatEquipe(espace) ? MANDATS : SORTE_PROJET)
    : estEspaceEquipe(espace) ? (trouvee.type === RESSOURCE ? RESSOURCES : JOURNAL) : lireSorte(trouvee.nom);
  return {
    titre: nommerTitreComplet(trouvee), fin: decrireTitre(trouvee).fin, texte, sorte, avecProprietes: proprietes, reglages: personne.liste.lireConservee()?.equipe?.reglages, langueGroupe: personne.langueGroupe, aujourdhui: new Date().toLocaleDateString("sv-SE"), dates: theme.lire().dates,
    responsable: estPrincipale ? espace.responsable : trouvee.responsable, ...(estPrincipale && { participants: espace.membres.map(({ nom }) => nom) }),
  };
}
async function exporterNote(sender, demande) {
  const { personne } = contextes.get(sender.id);
  const lire = () => lireNoteExportee(personne, demande);
  const { titre, erreur } = lire();
  return erreur ?? exporter(BrowserWindow.fromWebContents(sender), titre, lire);
}

// Texte d'une note, avec la fonction qui l'écrit, sans lire les autres notes du projet : { texte, ecrire }, ou { erreur }.
function ouvrirTexte(personne, { projet, note }) {
  const { liste, noms, copies, locales } = personne;
  if (estLocale(projet)) {
    if (note !== NON_ASSOCIEES && !locales.lireNom(note)) return { erreur: t("Cette note n'existe plus") };
    return { texte: locales.lireTexte(note), ecrire: (texte, options) => locales.ecrireTexte(note, texte, options) };
  }
  const nommer = () => {
    const trouve = lireAccessibles(personne).find(({ id }) => id === projet);
    return trouve ? t`« ${trouve.nom} »` : t("Cette note");
  };
  if (liste.trouverDroit(projet, note) !== "modification") return { erreur: t`${nommer()} est en lecture seule` };
  const chemin = noms.lireNom(note);
  const texte = chemin?.startsWith(`${projet}/`) && existsSync(trouverBase(personne, chemin)) ? copies.lire(note) : null; // sans version commune, le texte modifié deviendrait une copie datée
  if (texte === null) return { erreur: t`${nommer()} n'est pas encore sur cet appareil. Ouvrez cette note, puis enregistrez la ressource.` };
  return { texte, ecrire: (nouveau) => personne.dossiers.ecrire(chemin, nouveau) };
}

// Prépare la modification d'une note à partir d'une autre page. Retourne { texte, ecrire(texte) }, ou { erreur }. Pour un projet, completer(texte) écrit ses notes dans la section « Ressources ».
// Une page qui affiche la note reçoit une modification externe, et une note fermée est envoyée au serveur avec les copies. Hors ligne, elle part à la prochaine connexion.
function preparerNote(personne, { projet, note }) {
  const ouverte = ouvrirTexte(personne, { projet, note });
  if (estLocale(projet) || ouverte.erreur) return ouverte;
  // Une ressource ajoutée va avant les notes du projet que la page affiche sans les lire dans la section. L'espace de l'équipe n'a pas cette section dans une page.
  const completer = (actuel) => {
    const trouve = lireAccessibles(personne).find(({ id }) => id === projet);
    return trouve && !estEspaceEquipe(trouve) && !estNotePartagee(trouve) ? inscrireNotes(actuel, trouve.notes, trouve.nom) : actuel;
  };
  return { ...ouverte, completer };
}

// Notes qui peuvent avoir un dossier dans un autre logiciel, comme OneDrive : { cle, domaine, nom, contenues }, où domaine et nom sont ceux des dossiers de l'ordinateur (voir situerDocuments, dossiers.js).
// Un projet ou un mandat du groupe a un seul dossier, celui de sa note principale. contenues : notes où l'adresse du dossier peut être écrite, [{ projet, note }].
// Les notes qu'un autre membre a rendues visibles sont exclues : elles se lisent seulement.
function listerDossiers(personne) {
  const { dossiers, locales } = personne;
  if (!dossiers.lireDossier) return []; // la reprise des dossiers a échoué : nouvel essai au prochain lancement
  const decrire = (projet) => ({ id, nom }) => ({ cle: `${projet}/${id}`, ...dossiers.situerDocuments(`${projet}/${nom}`), contenues: [{ projet, note: id }] });
  const partagees = listerAccessibles(personne).filter((projet) => !estEspaceVisible(projet)).flatMap((projet) => {
    if (estEspaceEquipe(projet)) return retirerPrincipale(projet).notes.map(decrire(projet.id));
    if (estNotePartagee(projet)) return projet.notes.map(decrire(projet.id));
    const dossier = dossiers.lireDossier(projet.id); // « Projets/Archives/Guide », absent jusqu'à la prochaine liste
    return dossier ? [{ cle: projet.id, domaine: dirname(dossier), nom: basename(dossier), contenues: projet.notes.map(({ id }) => ({ projet: projet.id, note: id })) }] : [];
  });
  return [...partagees, ...locales.lister().map(decrire(ESPACE))];
}
// Un titre ou un état a pu changer, sur cet ordinateur ou ailleurs : le dossier de la note le suit. Le dossier du groupe suit celui des notes de l'ordinateur (voir emplacements.js).
function suivreDossiers(personne) {
  const { onedrive, icloud, locales, dossiers } = personne;
  if (!dossiers.lireDossier) return; // voir listerDossiers
  const trouverCle = (cle) => {
    const partage = cle.startsWith(`${ESPACE}/`) && locales.trouverPartage(cle.slice(ESPACE.length + 1));
    return partage ? [partage.projet, partage.note].filter(Boolean).join("/") : undefined;
  };
  onedrive.suivrePartages(trouverCle);
  icloud.suivrePartages(trouverCle);
  const preparer = ({ contenues }) => {
    const preparees = contenues.map((note) => preparerNote(personne, note));
    return preparees.some(({ erreur }) => erreur) ? undefined : preparees; // une note en lecture seule, ou pas encore copiée
  };
  const notes = listerDossiers(personne);
  onedrive.suivreGroupe(notes, preparer);
  onedrive.suivreNotes(notes, preparer);
  onedrive.completer(notes, ({ contenues: [note] }, adresse) => {
    const preparee = note ? preparerNote(personne, note) : { erreur: t("Cette note n'est pas encore dans la liste") };
    const connues = preparee.erreur ? [] : listerAdresses(preparee.texte);
    const texte = preparee.erreur ? null : connues.includes(adresse) ? preparee.texte : modifierAdresses(preparee.texte, [...connues, adresse]);
    if (texte === null) return false;
    if (texte !== preparee.texte) preparee.ecrire(texte);
    return true;
  });
  icloud.suivreGroupe();
  icloud.suivreNotes(notes); // son lien n'est pas dans la note : rien à y corriger
}
// Projets du groupe, avec leurs mandats actifs : ceux où la personne participe, puis ceux de cet ordinateur (voir things.js).
function listerProjetsThings(personne) {
  const { projets = [], mandats = [], equipe } = personne.liste.lire();
  const listes = completerListes(equipe?.reglages);
  const sources = [
    ...mandats.filter((mandat) => estAccessible(mandat) && estParticipant(mandat)).map(({ nom, suivi }) => ({ titre: nom, suivi })),
    ...personne.locales.lister().filter(({ nom }) => lireSorte(nom) === MANDATS).map((note) => ({ titre: note.nom.split("/").at(-1), suivi: note })),
  ].filter(({ suivi }) => suivi && !estArchive(MANDATS, suivi, listes)).sort((a, b) => a.titre.localeCompare(b.titre, lireLangue()));
  return decrireProjets(projets, sources.map(({ titre, suivi }) => ({ titre, projets: suivi.projets ?? [] })), listes);
}

// Crée les intégrations d'une note qui vient d'être ajoutée. note : { projet, id }, où id est absent pour un projet ou un mandat du groupe. services : parmi « onedrive », « icloud », « things » et « github ».
// La note demeure, même si une intégration échoue. Retourne un message, ou une chaîne vide.
async function creerIntegrations(personne, { projet, id }, services) {
  const cle = id ? `${projet}/${id}` : projet;
  if (!estLocale(projet)) await actualiserProjets(personne); // la liste contient alors la note, et sa copie commence
  const dossiers = listerDossiers(personne);
  const { nom } = personne.liste.lire().projets?.find((autre) => autre.id === projet) ?? {};
  const creations = {
    onedrive: () => personne.onedrive.creer(cle, dossiers),
    icloud: () => ({ erreur: personne.icloud.creer(cle, dossiers) }),
    things: async () => ({ erreur: await personne.things.creer(listerProjetsThings(personne).find((autre) => autre.cle === cle)) }),
    github: () => personne.github.creer(nom && { cle, nom }),
  };
  const titres = { onedrive: "OneDrive", icloud: "iCloud Drive", things: "Things", github: "GitHub" };
  const reponses = await Promise.all(services.filter((service) => Object.hasOwn(creations, service)).map(async (service) => ({ service, ...await creations[service]() })));
  const refus = reponses.filter(({ erreur, avis }) => erreur || avis).map(({ service, erreur, avis }) => t`${titres[service]}\u00a0: ${erreur || avis}`);
  const adresses = reponses.map(({ adresse }) => adresse).filter(Boolean);
  if (adresses.length > 0) {
    const erreur = await inscrireEmplacements(personne, { projet, note: id ?? dossiers.find((autre) => autre.cle === cle)?.contenues[0]?.note }, adresses);
    if (erreur) refus.push(t`${erreur} Vous pouvez ajouter ${adresses.length > 1 ? t("ces adresses") : t("cette adresse")} dans «\u00a0Emplacements\u00a0»\u00a0: ${adresses.join(", ")}`);
  }
  return refus.map((texte) => texte.replace(/\.?$/, ".")).join(" ");
}
// Crée dans OneDrive le dossier d'une note importée, s'il n'existe pas, et écrit son adresse dans la note. Un projet ou un mandat a un seul dossier, pour toutes ses notes. Retourne { chemin, adresse }, où adresse est absente si la personne ne l'a pas inscrite, ou { erreur }.
async function preparerDossierOneDrive(personne, { projet, note }, options) {
  const dossiers = listerDossiers(personne);
  const estFiche = dossiers.some(({ cle }) => cle === projet);
  const cle = estFiche ? projet : `${projet}/${note}`;
  const { adresse, erreur: refus } = personne.onedrive.creer(cle, dossiers);
  if (refus) return { erreur: refus };
  if (adresse) {
    const fiche = estFiche ? listerAccessibles(personne).find(({ id }) => id === projet) : undefined;
    const principale = fiche?.notes.find(({ nom }) => nom === fiche.nom)?.id;
    const erreur = await inscrireEmplacements(personne, { projet, note: principale ?? note }, [adresse], options);
    if (erreur) return { erreur };
  }
  return { chemin: adresse ? personne.onedrive.trouverLocal(adresse) : personne.onedrive.trouverDossier(cle), adresse };
}
// Écrit des adresses dans la section « Emplacements » d'une note. Celle du serveur est d'abord copiée sur l'appareil. estEnLot : d'autres notes suivent, et celui qui appelle actualise la liste une seule fois, à la fin. Retourne un message, ou une chaîne vide.
const [DELAI_COPIE, PAUSE_COPIE] = [10_000, 100];
async function inscrireEmplacements(personne, note, adresses, { estEnLot = false } = {}) {
  const limite = Date.now() + DELAI_COPIE;
  let preparee = preparerNote(personne, note);
  while (preparee.erreur && Date.now() < limite) {
    await attendre(PAUSE_COPIE);
    preparee = preparerNote(personne, note);
  }
  const texte = preparee.erreur ? null : modifierAdresses(preparee.texte, [...new Set([...listerAdresses(preparee.texte), ...adresses])]);
  if (texte === null) return t("Le lien n'a pas pu être écrit dans la note.");
  preparee.ecrire(texte);
  if (!estLocale(note.projet) && !estEnLot) await actualiserProjets(personne); // la copie part au serveur
  return "";
}

// La liste reçue ensuite contient le nouveau titre : le dossier de la note le suit sans attendre.
async function renommerPartagee(personne, demande) {
  const refus = await renommerNote(personne.serveur, personne.jeton, demande);
  if (!refus) await actualiserProjets(personne);
  return refus;
}

const estTexte = (valeur) => typeof valeur === "string";
const estRessource = ({ titre, adresse } = {}) => estTexte(titre) && estTexte(adresse) && Boolean(titre.trim()) && !/\n/.test(titre + adresse);
const NOTE_NON_ASSOCIEES = { projet: ESPACE, note: NON_ASSOCIEES };

// Ajoute, modifie ou supprime une ressource, dans toutes les notes qui la contiennent. Retourne un message, ou une chaîne vide.
// ancienne : { titre, adresse }, ou undefined pour un ajout. nouvelle : { titre, adresse, associations }, ou undefined pour une suppression.
// associations : notes qui contiendront la ressource, [{ projet, note }]. Sans association, elle va dans le fichier des ressources non associées.
// Toutes les modifications sont préparées avant la première écriture : un refus laisse toutes les notes intactes.
function enregistrerRessource(personne, ancienne, nouvelle) {
  if (![ancienne, nouvelle].filter(Boolean).every(estRessource) || !(ancienne || nouvelle)) return t("Demande incomplète");
  if (nouvelle && !(Array.isArray(nouvelle.associations) && nouvelle.associations.every(({ projet, note }) => estTexte(projet) && estTexte(note)))) return t("Demande incomplète");
  if (nouvelle && !estPermise(nouvelle.adresse)) return ADRESSE_REFUSEE;
  const trouver = (cherchee) => lireRessources(personne).flatMap(({ projet, note, liens }) =>
    liens.filter(({ adresse }) => estMemeAdresse(adresse, cherchee)).slice(0, 1).map(({ description }) => ({ projet, note, description })));
  const actuelles = ancienne ? trouver(ancienne.adresse) : [];
  if (ancienne && actuelles.length === 0) return t("Cette ressource n'est plus dans la liste");
  if (!nouvelle && actuelles.some(({ note }) => note !== NON_ASSOCIEES)) return t("Cette ressource est associée à une note");
  const choisies = nouvelle?.associations.length === 0 ? [NOTE_NON_ASSOCIEES] : nouvelle?.associations ?? [];
  const estNouvelleAdresse = nouvelle && !(ancienne && estMemeAdresse(ancienne.adresse, nouvelle.adresse));
  const existantes = estNouvelleAdresse ? trouver(nouvelle.adresse) : [];
  if (existantes.length > 0 && (ancienne || choisies.includes(NOTE_NON_ASSOCIEES))) return t("Cette ressource est déjà dans la liste");

  // Une ressource qui reçoit une première note quitte le fichier des ressources non associées.
  const enTrop = existantes.filter(({ note }) => note === NON_ASSOCIEES).map((source) => ({ ...source, retiree: nouvelle }));
  const estMeme = (a) => (b) => a.projet === b.projet && a.note === b.note;
  const description = actuelles.find((source) => source.description)?.description ?? "";
  const modifications = [];
  for (const source of [...actuelles, ...choisies.filter((choisie) => !actuelles.some(estMeme(choisie))), ...enTrop]) {
    const reste = !source.retiree && choisies.some(estMeme(source));
    if (reste && !estNouvelleAdresse && ancienne.titre === nouvelle.titre && actuelles.includes(source)) continue; // rien ne change dans cette note
    const { texte: actuel, completer, ecrire, erreur } = preparerNote(personne, source);
    if (erreur) return erreur;
    const estAjout = reste && !actuelles.includes(source);
    const resultat = reporterRessource(estAjout && completer ? completer(actuel) : actuel, source.retiree ?? ancienne, reste ? { titre: nouvelle.titre, adresse: nouvelle.adresse, description } : undefined);
    if (resultat.erreur) return resultat.erreur;
    if (resultat.texte !== actuel) modifications.push({ source, ecrire: () => ecrire(resultat.texte) });
  }
  for (const { ecrire } of modifications) ecrire();
  if (modifications.some(({ source: { projet, note } }) => !estLocale(projet) && !estOuverte(personne, note))) actualiserProjets(personne);
  prevenirPages(personne);
  return "";
}

// Une ressource vient d'être retirée d'une note. Si aucune autre note ne la contient, elle passe dans le fichier des ressources non associées.
// Une note existe sans cette liste : seule une adresse URL y est conservée.
// note : undefined pour la note principale d'un projet ou de l'espace de l'équipe.
function detacherRessource(personne, { projet, note, titre, adresse, description = "" }) {
  if (![projet, titre, adresse, description].every(estTexte) || !estPermise(adresse)) return;
  // Son fichier n'est peut-être pas encore à jour. La section affichée dans un projet est toujours celle de sa note principale. Une note hors projet ou de l'équipe a la sienne.
  const aSaSection = estLocale(projet) || lireAccessibles(personne).some((autre) => autre.id === projet && (estEspaceEquipe(autre) || estNotePartagee(autre)));
  const estQuittee = (source) => source.projet === projet && (!aSaSection || source.note === note);
  if (lireRessources(personne).some((source) => !estQuittee(source) && source.liens.some((lien) => estMemeAdresse(lien.adresse, adresse)))) return;
  const { texte, ecrire } = preparerNote(personne, NOTE_NON_ASSOCIEES);
  const resultat = reporterRessource(texte, undefined, { titre, adresse, description });
  if (resultat.erreur) return;
  ecrire(resultat.texte);
  prevenirPages(personne);
}

// Place une ressource personnelle dans un projet ou dans l'espace de l'équipe, sous le même identifiant : une demande reprise ne crée pas une deuxième note.
// Son texte est écrit dans le fichier de la nouvelle note, puis envoyé avec les copies. Hors ligne, il part à la prochaine connexion. Retourne un message, ou une chaîne vide.
async function placerDansProjet(personne, id, { projet, titre, estEnLot }) {
  const { locales, fichiers } = personne;
  const lu = locales.lirePartage(id, projet, { estEnLot });
  const texte = modifierPropriete(lu, "visibilite", null) ?? lu; // elle a maintenant l'accès du projet
  const { erreur } = await ajouterNote(personne, { projet, nom: titre, id });
  if (erreur) return erreur;
  fichiers.retirer(id); // la page de la note, si elle est ouverte, mène ensuite à la nouvelle place
  const chemin = `${projet}/${titre}`;
  deposerTexte(personne, id, chemin, texte);
  return locales.partager(id, { projet, titre, note: id, estEnLot });
}

// Ajoute ou modifie une ressource qui est une note. id : celui d'une ressource personnelle, ou undefined pour un ajout.
// projet : facultatif, celui qui reçoit la note. Sans projet, la note est dans « Hors projets/Ressources ». notes : notes hors projet qui contiennent un lien vers elle.
// seulsLiens : la note est déjà dans un projet, un mandat ou l'équipe, ou elle est partagée : seules les notes hors projet changent, sauf si une ressource partagée est placée dans projet. page : celle qui fait la demande.
// entete : pour un ajout, ses autres propriétés (voir composerNote).
// Retourne { projet, id }, ou { erreur }.
async function enregistrerNoteRessource(personne, { id, titre, projet, notes, seulsLiens, entete }, page) {
  const { locales, noms, fichiers } = personne;
  if (seulsLiens) {
    const chemin = noms.lireNom(id);
    if (!chemin || !estTexte(titre) || !Array.isArray(notes)) return { erreur: t("Cette note n'existe plus") };
    const { erreur: refus } = locales.preparerAssociation({ chemin, titre }, notes);
    if (refus) return { erreur: refus };
    if (projet) {
      const reponse = await associerNote(personne.serveur, personne.jeton, { projet: chemin.split("/")[0], id, cible: projet, titre });
      if (reponse.erreur) return { erreur: reponse.erreur };
      suivreNom(personne, id, `${projet}/${reponse.nom}`);
      await actualiserProjets(personne);
    }
    const { erreur, ecrire } = locales.preparerAssociation({ chemin: noms.lireNom(id), titre }, notes);
    if (erreur) return { erreur };
    ecrire();
    suivreVisibles(personne);
    prevenirPages(personne);
    return { projet: projet ?? chemin.split("/")[0], id };
  }
  const ancien = id === undefined ? undefined : locales.lireNom(id);
  if (!estTexte(titre) || !Array.isArray(notes) || !(projet === undefined || estTexte(projet))) return { erreur: t("Demande incomplète") };
  if (id !== undefined && (!ancien || lireSorte(ancien) !== RESSOURCES)) return { erreur: t("Cette note n'existe plus") };
  if (ancien && projet && fichiers.listerPages(id).some((autre) => autre !== page)) return { erreur: t("Cette note est ouverte ailleurs. Fermez l'autre onglet ou l'autre fenêtre, puis enregistrez la ressource.") };
  const demande = titre.normalize("NFC");
  const nouveau = projet ? `${projet}/${demande}` : `${ESPACE}/${RESSOURCES}/${demande}`;
  // Un refus d'une note à relier laisse toutes les notes intactes.
  const { erreur: refus } = locales.preparerAssociation({ chemin: ancien ? `${ESPACE}/${ancien}` : nouveau, titre: demande }, notes);
  if (refus) return { erreur: refus };

  const jour = new Date().toLocaleDateString("sv-SE");
  const estPourEquipe = lireAccessibles(personne).some((autre) => autre.id === projet && estEspaceEquipe(autre));
  const enregistree = ancien ? { id, erreur: (projet ? await placerDansProjet(personne, id, { projet, titre: demande }) : renommerLocale(personne, { id, nom: demande })) || undefined }
    : projet ? await ajouterNote(personne, { projet, nom: demande, ...(estPourEquipe && { proprietes: { type: RESSOURCE } }) }) : locales.creerRessource({ titre: demande, date: jour, entete });
  if (enregistree.erreur) return { erreur: enregistree.erreur };
  if (!ancien && projet) deposerTexte(personne, enregistree.id, nouveau, composerRessource(jour, estPourEquipe ? personne.liste.lireConservee().nom : undefined, entete)); // dans l'espace de l'équipe, son type la distingue d'une rencontre ou d'une autre note
  const { erreur, ecrire } = locales.preparerAssociation({ chemin: nouveau, titre: demande }, notes);
  if (erreur) return { erreur };
  ecrire();
  if (projet) await actualiserProjets(personne); // la nouvelle note est alors dans la liste
  suivreVisibles(personne);
  prevenirPages(personne);
  return { projet: projet ?? ESPACE, id: enregistree.id };
}

// Relie la page à une note : trouve son identifiant, crée le lien avec le fichier .md et retourne de quoi se connecter.
// demande : { projet, nom } ou { projet, id }, et affichee si la page affiche le texte de la note.
// Une note déjà copiée s'affiche immédiatement, selon le dernier droit connu.
// Sinon, le serveur donne l'identifiant et le nom de la note, et la page attend le texte.
// La page fait la même demande quand une note du projet est renommée.
// aCreer : le serveur ne connaît pas encore cette note, créée hors ligne. La page l'affiche, sans se connecter.
// Retourne { remplacante }, l'identifiant d'une autre note, si la note a été fusionnée. null : la note de projet. Si la note a changé de projet, retourne le même identifiant, avec projet.
// Retourne { erreur } en cas d'échec. attente : une nouvelle tentative est utile. refus : la personne n'a pas accès à la note.
// supprimee : la note a été supprimée.
// Une liste n'obtient jamais le jeton : seule la page d'un projet le demande. Une note hors projet ne le reçoit pas.
async function relierPage({ sender, senderFrame }, { projet, nom, id, affichee }) {
  const { personne } = contextes.get(sender.id);
  const { serveur, jeton, noms, liste, copies, creations, fichiers } = personne;
  if (!new URL(senderFrame.url).pathname.endsWith("/projet.html")) return { erreur: t("Accès refusé") };
  if (estLocale(projet)) return relierLocale(sender, contextes.get(sender.id), id);

  const { url } = senderFrame;
  if (creations.lire(id)) await envoyerCreations(personne);
  if (refusees.has(id)) return { erreur: t("Accès refusé"), refus: true };
  const aCreer = creations.lire(id) !== undefined; // le serveur ne connaît pas encore cette note
  const cherche = id === undefined ? `${projet}/${nom}` : noms.lireNom(id);
  const trouvee = cherche?.startsWith(`${projet}/`) ? noms.trouverCopie(cherche) : undefined;
  const copie = trouvee && (aCreer || !fichiers.estReliee(trouvee.id, sender.id)) ? { id: trouvee.id, nom: trouvee.nom.slice(projet.length + 1) } : undefined;
  const reponse = copie ?? await demanderNote(serveur, jeton, id === undefined ? { projet, nom } : { projet, id });
  if (sender.isDestroyed() || sender.getURL() !== url) return { erreur: "" }; // la fenêtre affiche une autre page
  if (reponse.erreur === HORS_LIGNE) {
    personne.veille.verifier();
    return { erreur: t("Cette note s'ouvrira dès que le serveur sera disponible."), attente: true };
  }
  if (reponse.erreur) return { erreur: reponse.erreur, refus: reponse.refus, supprimee: reponse.supprimee };
  if (reponse.projet !== undefined && reponse.projet !== projet) return { remplacante: reponse.id, projet: reponse.projet }; // la note a changé de projet
  if (id !== undefined && reponse.id !== id) return { remplacante: liste.estNoteProjet(`${projet}/${reponse.nom}`) ? null : reponse.id };

  // Ce nom devient un fichier : il est vérifié, même s'il vient du serveur.
  const chemin = `${projet}/${reponse.nom}`;
  if (!estCheminValide(chemin)) return { erreur: REFUS };
  const description = { serveur: adresses.trouver(serveur), id: reponse.id, nom: reponse.nom, document: `${projet}/${reponse.id}`, jeton, droit: copie && liste.trouverDroit(projet, reponse.id), aCreer };
  if (fichiers.estReliee(reponse.id, sender.id, chemin)) return description; // rien n'a changé
  try {
    const autre = noms.trouverAutre(reponse.id, chemin);
    if (autre && estOuverte(personne, autre)) throw new Error(t("une page ouverte emploie encore ce nom"));
    suivreNom(personne, reponse.id, chemin);
  } catch (erreur) {
    console.error("Fichier non renommé :", erreur.message);
    return { erreur: t("Le fichier de cette note n'est pas encore renommé"), attente: true };
  }
  fichiers.relier(reponse.id, chemin, sender.id, (resultat) => {
    if (!sender.isDestroyed()) sender.send("modification", reponse.id, resultat);
  });
  liste.noterVisite(projet);
  if (!affichee) return description;
  reglerSource(sender, false);
  return { ...description, avis: copies.prendreAvis(reponse.id) };
}

// Ouvre une adresse dans le logiciel prévu. Seules les adresses permises sont ouvertes. personne : facultative, pour ouvrir plutôt un document de son OneDrive dans son application.
async function ouvrirAdresse(adresse, personne) {
  if (!estPermise(adresse)) return t("Cette URL ne peut pas être ouverte");
  const local = personne?.onedrive.trouverLocal(adresse);
  if (local && !(await shell.openPath(local))) return undefined; // openPath retourne un message en cas d'échec : l'adresse s'ouvre alors sur le Web
  try {
    await shell.openExternal(adresse);
  } catch {
    return t("Aucun logiciel n'ouvre cette URL sur cet appareil");
  }
}

// Liste conservée sur l'ordinateur, affichée avant la réponse du serveur.
repondre("liste", (evenement) => {
  const { personne } = contextes.get(evenement.sender.id);
  return { nom: personne.nom, ...completer(personne, personne.liste.lire()) };
});
repondre("groupes", ({ sender }) => lireGroupes(contextes.get(sender.id).personne));
repondre("lire-invitation", async ({ sender }, lien) => {
  const { chiffre, ...invitation } = await lireInvitation(contextes.get(sender.id).personne, lien);
  return invitation;
});
repondre("joindre-groupe", ({ sender }, demande) => joindreGroupe(sender, demande));
repondre("creer-groupe", ({ sender }, demande) => creerGroupe(sender, demande));
repondre("choisir-archive", ({ sender }) => choisirArchive(sender));
repondre("recuperer-groupe", ({ sender }, demande) => recupererGroupe(sender, demande));
repondre("lire-cle", ({ sender }) => {
  const { personne } = contextes.get(sender.id);
  return cles.lire(personne, lireSignature(personne));
});
repondre("creer-cle", ({ sender }) => proposerCle(sender));
repondre("prendre-cle-a-conserver", ({ sender }) => prendreCleAConserver(sender));
repondre("confirmer-cle", ({ sender }, cle) => confirmerCle(sender, cle));
repondre("deplacer-serveur", ({ sender }, lien) => deplacerServeur(sender, lien));
repondre("notes-non-envoyees", ({ sender }) => contextes.get(sender.id).personne.copies.listerNonEnvoyees());
repondre("quitter-groupe", ({ sender }, estInaccessible) => quitterGroupe(sender, estInaccessible));
repondre("supprimer-groupe", ({ sender }, nom) => supprimerGroupe(sender, nom));
repondre("retirer-groupe", ({ sender }) => {
  const { personne } = contextes.get(sender.id);
  if (personne.estRefusee) retirerGroupe(sender, personne);
});
repondre("prendre-lien-recu", () => {
  const lien = lienRecu;
  lienRecu = undefined;
  return lien;
});
repondre("changer-appareils", ({ sender }, demande) => changerAppareil(sender, demande));
repondre("changer-invitation", ({ sender }, demande) => changerInvitation(sender, demande));
// Retourne { local, port, adresse, arrierePlan }. local : l'application démarre le serveur du groupe sur cet appareil. adresse : celle qu'emploie cet appareil, ou une chaîne vide si aucun autre appareil ne peut la joindre. arrierePlan : { actif, eveil }, ou undefined si le choix n'est pas offert.
repondre("lire-hote", ({ sender }) => {
  const { dossier, serveur } = contextes.get(sender.id).personne;
  const actuelle = adresses.trouver(serveur);
  const local = groupesAppareil.estHote(dossier, serveur, actuelle);
  const estOffert = local || arrierePlan.lire().actif; // après un déplacement, l'ancien serveur demeure ici : le choix fait avant peut encore être retiré
  return { local, port: new URL(actuelle).port, adresse: estServeurLocal(actuelle) ? "" : actuelle, ...(estOffert && { arrierePlan: arrierePlan.lire() }) };
});
// État de Tailscale, pour le propriétaire, sur l'appareil qui héberge le serveur : voir lireAccesTailscale. undefined ailleurs.
repondre("lire-tailscale", async ({ sender }) => {
  const port = lirePortProprietaire(sender);
  if (!port) return undefined;
  return lireAccesTailscale(port).catch((erreur) => { console.error("État de Tailscale non lu :", erreur); return { etat: "deconnecte" }; });
});
repondre("activer-adresse", ({ sender }, estPublique) => activerAdresse(sender, estPublique === true));
repondre("annuler-adresse", ({ sender }) => activations.annuler(sender.id));
repondre("desactiver-adresse", ({ sender }) => desactiverAdresse(sender));
// Réglage du système qui chiffre le disque. Apple ne documente aucune adresse pour FileVault : ses réglages s'ouvrent à leur première page.
repondre("ouvrir-reglages-chiffrement", async () => {
  const REFUS_REGLAGES = t("Les réglages du système n'ont pas pu être ouverts.");
  if (process.platform === "darwin") return await shell.openPath("/System/Applications/System Settings.app") ? REFUS_REGLAGES : "";
  try {
    await shell.openExternal("ms-settings:deviceencryption");
    return "";
  } catch {
    return REFUS_REGLAGES;
  }
});
repondre("choisir-arriere-plan", (_, choix) => arrierePlan.choisir(choix));
ipcMain.on("afficher-groupe", ({ sender }, cle) => afficherGroupe(sender, cle));
repondre("projets", (evenement) => actualiserProjets(contextes.get(evenement.sender.id).personne));
// Une page qui s'ouvre conserve l'état de la précédente en attendant cette vérification : la note quittée a pu perdre sa connexion avant la veille.
repondre("serveur", async ({ sender }) => {
  const { veille } = contextes.get(sender.id).personne;
  await veille.verifier();
  return veille.lire();
});
ipcMain.on("verifier", ({ sender }) => contextes.get(sender.id).personne.veille.verifier());
repondre("renommer", ({ sender }, demande) => {
  const { personne } = contextes.get(sender.id);
  return estLocale(demande.projet) ? renommerLocale(personne, demande) : renommerPartagee(personne, demande);
});
repondre("fusionner", ({ sender }, demande) => {
  const { personne } = contextes.get(sender.id);
  return estLocale(demande.projet) ? fusionnerLocales(personne, demande) : fusionnerNotes(personne.serveur, personne.jeton, demande);
});
repondre("supprimer", ({ sender }, demande) => {
  const { personne } = contextes.get(sender.id);
  return estLocale(demande.projet) ? supprimerLocale(personne, demande, sender.id) : supprimerPartagee(personne, demande);
});
repondre("exporter-note", ({ sender }, demande) => exporterNote(sender, demande));
repondre("supprimees", ({ sender }) => contextes.get(sender.id).personne.locales.listerSupprimees());
repondre("restaurer", ({ sender }, demande) => restaurer(contextes.get(sender.id).personne, demande));
repondre("effacer", ({ sender }, demande) => effacer(contextes.get(sender.id).personne, demande));
// Crée une note personnelle. Elle peut être visible dès sa création, selon le réglage de l'équipe.
function creerLocale({ sender }, creer) {
  const { personne } = contextes.get(sender.id);
  suivreVisibles(personne);
  return creer(personne.locales);
}
// Note du jour : { projet, id }. Une note du jour que la personne partage est sur le serveur : elle ne doit pas être créée une deuxième fois.
function ouvrirJour(evenement, date) {
  const { nom, notesPartagees = [] } = contextes.get(evenement.sender.id).personne.liste.lire();
  const partagee = notesPartagees.find(({ responsable, notes }) => responsable === nom && notes.some((note) => note.nom === `${JOURNAL}/${date}`));
  return partagee ? { projet: partagee.id, id: partagee.notes[0].id } : { projet: ESPACE, id: creerLocale(evenement, (locales) => locales.ouvrirJour(date)) };
}
// Notes hors projet : l'espace et ses notes, la création, le nom d'une personne, le classement d'un projet dans des mandats, la note du jour et la recherche.
repondre("espace", ({ sender }, attente) => lireEspace(contextes.get(sender.id).personne, attente));
repondre("creer-locale", (evenement, demande) => creerLocale(evenement, (locales) => locales.creer(demande)));
repondre("creer-mandat", ({ sender }, demande) => ajouterMandat(contextes.get(sender.id).personne, demande));
repondre("confirmer-partages", ({ sender }, demandes) => confirmerPartages(contextes.get(sender.id).personne, sender.id, demandes));
repondre("annonces", ({ sender }) => lireAnnonces(contextes.get(sender.id).personne));
// { partages: [{ type, niveau }] }, { copie }, { groupe } ou { texte }, selon l'avis que la personne ferme.
ipcMain.on("fermer-annonce", ({ sender }, { partages = [], copie, groupe, texte }) => {
  const { personne } = contextes.get(sender.id);
  for (const { type, niveau } of partages) personne.annoncesFermees.partages[type] = niveau;
  if (copie) personne.annoncesFermees.copies.add(copie);
  if (texte) personne.annoncesFermees.textes.add(texte); // mise à jour ou serveur : l'étape suivante a un autre texte, donc un nouvel avis
  const autre = PERSONNES.find(({ dossier, cle }) => dossier === personne.dossier && cle === groupe);
  if (autre) autre.annoncesFermees.groupe = true;
  prevenirAnnonces(personne);
});
repondre("partager-note", ({ sender }, demande) => partagerPersonnelle(contextes.get(sender.id).personne, sender.id, demande));
repondre("creer-contact", (evenement, demande) => {
  const connus = listerFiches(reunirLisibles(contextes.get(evenement.sender.id).personne.liste.lire())).map(({ nom }) => nom.slice(CONTACTS.length + 1)); // une personne n'a pas une deuxième fiche
  return creerLocale(evenement, (locales) => locales.creerContact({ ...demande, connus }));
});
repondre("creer-idee", (evenement, demande) => creerLocale(evenement, (locales) => locales.creerIdee(demande, completerListes(contextes.get(evenement.sender.id).personne.liste.lireConservee()?.equipe?.reglages))));
// Le nom de l'espace est celui que le serveur a envoyé : la note n'est pas créée dans un espace que le groupe n'offre plus.
repondre("creer-note-espace", (evenement, { cle, ...demande }) => {
  const espace = composerEspaces(contextes.get(evenement.sender.id).personne.liste.lireConservee().equipe?.reglages).find((autre) => autre.cle === cle && !autre.retire);
  return espace ? creerLocale(evenement, (locales) => locales.creerNote({ ...demande, espace })) : { erreur: t("Le groupe n'offre plus cet espace") };
});
repondre("ressources", ({ sender }) => lireRessources(contextes.get(sender.id).personne));
repondre("detacher-ressource", ({ sender }, demande) => detacherRessource(contextes.get(sender.id).personne, demande));
repondre("enregistrer-note-ressource", ({ sender }, demande) => enregistrerNoteRessource(contextes.get(sender.id).personne, demande, sender.id));
repondre("enregistrer-ressource", ({ sender }, ancienne, nouvelle) => enregistrerRessource(contextes.get(sender.id).personne, ancienne, nouvelle));
// Le prénom et le nom d'une personne donnent le titre de sa fiche : ils changent ensemble.
repondre("renommer-personne", ({ sender }, { projet = ESPACE, id, prenom, nom }) => {
  const { personne } = contextes.get(sender.id);
  if (!estLocale(projet)) return renommerPartagee(personne, { projet, id, nom: `${prenom} ${nom}`, personne: { prenom, nom } });
  return renommerLocale(personne, { id, nom: `${prenom} ${nom}` }) || personne.locales.inscrireNom(id, { prenom, nom });
});
repondre("archiver", ({ sender }, demande) => archiverNote(contextes.get(sender.id).personne, demande));
repondre("classer", ({ sender }, demande) => classer(contextes.get(sender.id).personne, demande));
repondre("jour", (evenement, date) => (estDate(date) ? ouvrirJour(evenement, date) : undefined));
repondre("recherche-locale", ({ sender }, recherche) => {
  const { personne } = contextes.get(sender.id);
  const espace = lireEspace(personne);
  // Le nom du sous-dossier ne fait pas partie de la recherche.
  const notes = espace.notes.map((note) => ({ id: note.id, nom: decrireTitre(note).cherche, sorte: lireSorte(note.nom) }));
  const reglages = completerListes(personne.liste.lireConservee()?.equipe?.reglages);
  return chercherNotes([{ ...espace, notes }], recherche, personne.locales.lireTexte, (cible) => listerChampsCherches(cible, reglages));
});
repondre("raccourcis", () => lireRaccourcis());
// { cle, raccourci } : null retire le raccourci, et une demande sans raccourci rétablit celui de départ. Retourne la raison d'un refus.
repondre("choisir-raccourci", ({ sender }, demande) => {
  const refus = choisirRaccourci(demande);
  if (refus) return refus;
  installerMenu(COMMANDES, raccourcis);
  actualiserMenu(sender);
  for (const id of contextes.keys()) webContents.fromId(id)?.send("raccourcis");
});
ipcMain.on("saisie-raccourci", ({ sender }, enCours) => { contextes.get(sender.id).saisieRaccourci = enCours; }); // les touches vont alors au champ, et non aux commandes
repondre("a-propos", () => ({ ...lireAPropos(), miseAJour: miseAJour.lire() }));
repondre("telecharger-version", () => miseAJour.telecharger());
// Les serveurs de cet appareil écrivent d'abord leurs dernières modifications : l'installateur de Windows ferme de force ce qui est encore ouvert.
async function installerVersion() {
  if (miseAJour.lire().etape !== PRETE) return;
  quitter();
  await serveursLocaux.fermer();
  aRelancer = process.platform === "linux"; // l'outil ouvrirait l'application avec les mêmes arguments, donc sans fenêtre après une ouverture avec la session
  if (miseAJour.redemarrer({ relancer: !aRelancer })) return;
  // Sous Linux, la personne peut refuser de donner son mot de passe. Les serveurs sont déjà fermés : la version actuelle s'ouvre de nouveau.
  miseAJour.reporter();
  aRelancer = true;
  app.quit();
}
ipcMain.on("redemarrer", installerVersion);
repondre("theme", () => theme.lire());
repondre("choisir-apparence", (_, choix) => theme.choisir(choix));
ipcMain.on("couleurs", (evenement) => { evenement.returnValue = theme.lire(); });
ipcMain.on("langue", (evenement) => { evenement.returnValue = lireLangue(); });
ipcMain.on("langue-groupe", (evenement) => { evenement.returnValue = contextes.get(evenement.sender.id)?.personne.langueGroupe ?? "fr"; });
let aRelancer = false;
let lienRepris; // lien à offrir de nouveau après le redémarrage. Les autres sont déjà traités
// La langue choisie vaut au prochain lancement. La personne peut redémarrer Portulan tout de suite. La première fenêtre n'a rien à perdre : Portulan redémarre sans le demander.
repondre("choisir-langue", async ({ sender }, langue) => {
  theme.choisir({ langue });
  if ((theme.lire().langue ?? lireLangue()) === lireLangue()) return;
  if (contextes.get(sender.id)?.estPremiere) {
    lienRepris = lienDonne;
    aRelancer = true;
    app.quit();
    return;
  }
  const { response } = await dialog.showMessageBox(BrowserWindow.fromWebContents(sender), {
    type: "info", title: "Portulan", message: t("Le changement de langue prendra effet au prochain lancement de Portulan."),
    buttons: [t("Redémarrer"), t("Plus tard")], defaultId: 0, cancelId: 1, noLink: true,
  });
  if (response !== 0) return;
  aRelancer = true; // l'application peut demeurer ouverte (voir demanderFermeture)
  app.quit();
});
// Synchronisation, dans « Réglages ». etat : { choix, revision }, ou undefined si le serveur ne connaît pas ce choix. Le serveur le conserve, et il vaut pour tous les ordinateurs de la personne.
// partagees : notes dont la personne est responsable et qui ont des participants. Elles sont déjà sur le serveur. acces : accès de chaque domaine, choisi par le propriétaire de l'équipe.
repondre("synchronisation", ({ sender }) => {
  const { liste, locales, synchronisation } = contextes.get(sender.id).personne;
  const { nom, equipe, notesPartagees = [], synchronisation: etat } = liste.lire();
  return {
    etat: etat?.choix === undefined ? undefined : etat, date: synchronisation.lireDate(), echecs: synchronisation.lireEchecs(), acces: equipe?.visibilite, estProprietaire: equipe?.role === "proprietaire",
    notes: locales.lister().map((note) => ({ id: note.id, nom: note.nom })),
    partagees: notesPartagees.filter(({ responsable }) => responsable === nom).flatMap(({ notes }) => notes.map((note) => ({ id: note.id, nom: note.nom }))),
  };
});
const ouvrirDossier = async (chemin) => (await shell.openPath(chemin) ? t("Le dossier n'a pas pu être ouvert.") : ""); // openPath retourne un message en cas d'échec
repondre("activites", ({ sender }) => contextes.get(sender.id).personne.activites.lire());
repondre("reessayer-synchronisation", ({ sender }) => contextes.get(sender.id).personne.synchronisation.reessayer());
repondre("regler-synchronisation", async ({ sender }, demande) => {
  const { personne } = contextes.get(sender.id);
  const refus = await reglerSynchronisation(personne.serveur, personne.jeton, demande);
  await actualiserProjets(personne); // la synchronisation commence, ou la page affiche le choix d'un autre ordinateur
  return refus;
});

// Importation de OneNote (voir onenote.js). Les autres onglets qui affichent une page déplacée la rouvrent : ses sections dépendent de son domaine.
function deplacerPages(sender, ids, action) {
  const { personne } = contextes.get(sender.id);
  const resultat = action(personne);
  for (const page of new Set(ids.flatMap((id) => personne.fichiers.listerPages(id)))) if (page !== sender.id) webContents.fromId(page)?.reload();
  return resultat;
}
repondre("importation", ({ sender }) => contextes.get(sender.id).personne.onenote.lister());
repondre("attribuer-pages", ({ sender }, ids, choix) => deplacerPages(sender, ids, ({ onenote }) => onenote.attribuer(ids, choix)));
repondre("marquer-pages", ({ sender }, ids, motCle, estAjoute) => contextes.get(sender.id).personne.onenote.marquer(ids, motCle, estAjoute));
repondre("retirer-pages", ({ sender }, ids, estRetiree) => contextes.get(sender.id).personne.onenote.retirer(ids, estRetiree));
repondre("importer-pages", ({ sender }, ids) => deplacerPages(sender, ids, (personne) => {
  const reponse = personne.onenote.importer(ids, (domaine) => estPartage(domaine, offreMandats(personne.liste.lireConservee())));
  suivreVisibles(personne);
  prevenirPages(personne);
  return reponse;
}));
repondre("page-importation", ({ sender }, id) => contextes.get(sender.id).personne.onenote.lirePage(id));
repondre("terminer-importation", async ({ sender }, id, creation) => {
  const { personne } = contextes.get(sender.id);
  const refus = await personne.onenote.terminerPartage(id, creation);
  await actualiserProjets(personne);
  prevenirPages(personne);
  return refus;
});
// Dossier que la personne choisit dans une fenêtre du système. La page ne peut pas en désigner un autre : seuls ceux-ci et ceux que l'application a trouvés sont acceptés.
const dossiersChoisis = new Set();
async function demanderDossier(sender, depart) {
  const { filePaths: [chemin] } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(sender), { title: t("Emplacement"), buttonLabel: t("Choisir"), ...(depart && { defaultPath: depart }), properties: ["openDirectory", "createDirectory"] });
  if (chemin) dossiersChoisis.add(chemin);
  return chemin && { dossier: chemin, titre: basename(chemin) }; // undefined : fenêtre fermée sans choix
}
const DOSSIER_REFUSE = t("Cet emplacement n'est pas disponible");
// Copies de OneNote que la personne choisit dans une fenêtre du système, et qui sont lues une seule fois. Rien n'est lu avant ce choix, ni ensuite.
// macOS offre les fichiers et les dossiers dans une même fenêtre. Ailleurs, sorte dit quoi offrir : « fichiers » ou « dossier ». Sur un Mac, aucun fichier n'est en gris : un fichier d'une autre sorte est refusé ensuite.
// Retourne { nombre, total, erreur } (voir ajouter, onenote.js), ou undefined si la personne ferme la fenêtre.
repondre("choisir-copies", async ({ sender }, sorte) => {
  const { onenote } = contextes.get(sender.id).personne;
  const defaut = listerDossiersOneNote().find((chemin) => existsSync(chemin)); // la fenêtre s'ouvre dans ce dossier
  const reglages = process.platform === "darwin" ? { properties: ["openFile", "openDirectory", "multiSelections"] }
    : sorte === "dossier" ? { properties: ["openDirectory"] } : { properties: ["openFile", "multiSelections"], filters: [{ name: t("Fichiers de OneNote"), extensions: ["one"] }] };
  const { filePaths } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(sender), { title: CHOISIR_FICHIERS, buttonLabel: t("Choisir"), ...(defaut && { defaultPath: defaut }), ...reglages });
  if (filePaths.length === 0) return undefined;
  const chemins = filePaths.filter((chemin) => estCopie(chemin) || statSync(chemin, { throwIfNoEntry: false })?.isDirectory());
  return chemins.length > 0 ? onenote.ajouter(chemins) : { nombre: 0, erreur: t("Seuls les fichiers .one peuvent être importés.") };
});

// Importation d'un coffre d'Obsidian (voir obsidian.js). Retourne un message, une chaîne vide, ou undefined si la personne ferme la fenêtre.
repondre("coffre", ({ sender }) => contextes.get(sender.id).personne.obsidian.lister());
repondre("metadonnees-coffre", ({ sender }) => contextes.get(sender.id).personne.obsidian.listerMetadonnees());
repondre("attribuer-domaine-coffre", ({ sender }, ids, choix) => contextes.get(sender.id).personne.obsidian.attribuerDomaine(ids, choix));
repondre("associer-metadonnees", ({ sender }, choix) => contextes.get(sender.id).personne.obsidian.associerMetadonnees(choix));
repondre("choisir-coffre", async ({ sender }) => {
  const { obsidian } = contextes.get(sender.id).personne;
  const { filePaths: [chemin] } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(sender), { title: CHOISIR_COFFRE, buttonLabel: t("Choisir"), properties: ["openDirectory"] });
  return chemin && obsidian.choisir(chemin);
});
repondre("importer-coffre", async ({ sender }, ids) => {
  const { personne } = contextes.get(sender.id);
  const reponse = await personne.obsidian.importer(ids);
  suivreVisibles(personne);
  prevenirPages(personne);
  return reponse;
});

// Sauvegarde automatique.
repondre("sauvegarde", ({ sender }) => {
  const { emplacement: _, ...etat } = contextes.get(sender.id).personne.sauvegarde.lire();
  return etat;
});
repondre("ouvrir-archives", ({ sender }) => {
  const { emplacement } = contextes.get(sender.id).personne.sauvegarde.lire();
  return emplacement ? ouvrirDossier(emplacement) : "";
});
repondre("avis-sauvegarde", ({ sender }) => contextes.get(sender.id).personne.sauvegarde.lireAvis());
// cible : « copie » pour celle d'un serveur dédié. La fenêtre s'ouvre au dossier actuel.
repondre("choisir-dossier-sauvegarde", async ({ sender }, cible) => {
  const { copieServeur, sauvegarde } = contextes.get(sender.id).personne;
  const choisi = await demanderDossier(sender, (cible === "copie" ? copieServeur : sauvegarde).lire().dossier);
  if (!choisi) return undefined;
  const dossier = sauvegarde.remonter(choisi.dossier);
  dossiersChoisis.add(dossier);
  return { dossier };
});
repondre("choisir-sauvegarde", async ({ sender }, choix) => {
  const { personne } = contextes.get(sender.id);
  const { sauvegarde } = personne;
  if (![ARRET, REPRISE].includes(choix) && !dossiersChoisis.has(choix)) return DOSSIER_REFUSE;
  const refus = await (choix === REPRISE ? sauvegarde.reprendre() : sauvegarde.choisir(choix === ARRET ? null : choix));
  if (!refus) reglerSauvegardeServeur(personne);
  return refus;
});
// Sauvegarde d'un serveur dédié : un nouvel essai, et sa copie (voir copie-serveur.js). dossiers : ceux qui sont offerts.
repondre("reessayer-sauvegarde-serveur", async ({ sender }) => {
  const { personne } = contextes.get(sender.id);
  const { erreur } = await demanderSauvegarde(personne.serveur, personne.jeton, { action: "reessayer" });
  if (!erreur) personne.copieServeur.copier();
  return erreur;
});
const decrireCopieServeur = ({ copieServeur, sauvegarde }) => {
  const etat = copieServeur.lire();
  return { ...etat, ...sauvegarde.decrireServeur(etat.dossier) };
};
repondre("copie-serveur", ({ sender }) => decrireCopieServeur(contextes.get(sender.id).personne));
repondre("ouvrir-copie-serveur", ({ sender }) => {
  const { copieServeur, sauvegarde } = contextes.get(sender.id).personne;
  const { dossier } = copieServeur.lire();
  return dossier ? ouvrirDossier(sauvegarde.situerServeur(dossier)) : "";
});
repondre("reessayer-copie-serveur", ({ sender }) => contextes.get(sender.id).personne.copieServeur.copier());
repondre("choisir-copie-serveur", async ({ sender }, choix) => {
  const { personne } = contextes.get(sender.id);
  if (![ARRET, REPRISE].includes(choix) && !dossiersChoisis.has(choix)) return DOSSIER_REFUSE;
  await personne.copieServeur.choisir(choix === ARRET ? null : choix === REPRISE ? personne.sauvegarde.proposer() : choix); // à l'activation, dans le même dossier que la sauvegarde de l'appareil
  return undefined;
});
// Intégrations : chaque dossier offert a son chemin à afficher. estCree : le dossier choisi existe. Il est parfois créé avec le premier dossier d'une note.
const decrireService = (service) => {
  const { offerts, ...etat } = service.lire();
  return { ...etat, offerts: offerts.map((offert) => ({ ...offert, chemin: abregerChemin(offert.dossier) })), estCree: Boolean(etat.dossier) && existsSync(etat.dossier) };
};
// La page nomme le service, et non le dossier à ouvrir.
repondre("ouvrir-dossier-service", ({ sender }, nom) => {
  if (!["onedrive", "icloud", "github"].includes(nom)) return "";
  const { dossier } = contextes.get(sender.id).personne[nom].lire();
  return dossier ? ouvrirDossier(dossier) : "";
});
// OneDrive (voir onedrive.js). Le dossier que la page envoie est vérifié : il doit être dans celui que OneDrive synchronise.
repondre("onedrive", ({ sender }) => decrireService(contextes.get(sender.id).personne.onedrive));
repondre("activer-onedrive", ({ sender }, demande) => contextes.get(sender.id).personne.onedrive.activer(demande));
repondre("desactiver-onedrive", ({ sender }) => contextes.get(sender.id).personne.onedrive.desactiver());
repondre("creer-dossier-onedrive", ({ sender }, cle) => {
  const { personne } = contextes.get(sender.id);
  return personne.onedrive.creer(cle, listerDossiers(personne));
});
repondre("adresser-dossier-onedrive", ({ sender }, cle) => {
  const { personne } = contextes.get(sender.id);
  return personne.onedrive.adresser(cle, listerDossiers(personne));
});
// Lien que cet appareil seulement connaît : la page n'envoie que la clé de la note.
repondre("retirer-dossier-onedrive", ({ sender }, cle) => contextes.get(sender.id).personne.onedrive.retirer(cle));
repondre("ouvrir-dossier-onedrive", async ({ sender }, cle) => {
  const chemin = contextes.get(sender.id).personne.onedrive.trouverDossier(cle);
  return !chemin || (await shell.openPath(chemin)) ? t("Ce dossier est introuvable dans OneDrive.") : "";
});
// Fenêtre du système où la personne choisit un dossier de ce service. Retourne undefined si elle la ferme sans choix.
async function choisirDossier(sender, service, titre) {
  const { dossier, racine } = service.lire();
  const { filePaths: [chemin] } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(sender), { title: titre, buttonLabel: t("Choisir"), defaultPath: dossier ?? racine, properties: ["openDirectory", "createDirectory"] });
  return chemin && { dossier: chemin, titre: service.nommer(chemin) };
}
repondre("choisir-dossier-onedrive", ({ sender }) => choisirDossier(sender, contextes.get(sender.id).personne.onedrive, t("Dossier OneDrive")));
// Fenêtre du système, déjà ouverte au dossier des réglages de OneDrive : la personne en autorise la lecture. Retourne { estAnnulee, erreur }.
repondre("trouver-adresse-onedrive", async ({ sender }) => {
  const { onedrive } = contextes.get(sender.id).personne;
  const { protege } = onedrive.lire();
  if (!protege) return { erreur: t("L'URL est introuvable sur cet appareil.") };
  const { filePaths: [chemin] } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(sender), {
    title: t("URL de OneDrive"), message: t("Autorisez Portulan à lire ce dossier. Il contient l'URL de votre OneDrive."), buttonLabel: t("Autoriser"),
    defaultPath: protege, properties: ["openDirectory", "showHiddenFiles"],
  });
  return chemin ? { erreur: await onedrive.trouverAdresse(chemin) } : { estAnnulee: true };
});
// iCloud Drive (voir icloud.js). Le lien d'un dossier est propre à cet appareil : la page n'envoie que la clé de la note.
repondre("icloud", ({ sender }) => decrireService(contextes.get(sender.id).personne.icloud));
repondre("activer-icloud", ({ sender }, demande) => contextes.get(sender.id).personne.icloud.activer(demande));
repondre("desactiver-icloud", ({ sender }) => contextes.get(sender.id).personne.icloud.desactiver());
repondre("choisir-dossier-icloud", ({ sender }) => choisirDossier(sender, contextes.get(sender.id).personne.icloud, t("Dossier iCloud Drive")));
repondre("creer-dossier-icloud", ({ sender }, cle) => {
  const { personne } = contextes.get(sender.id);
  return personne.icloud.creer(cle, listerDossiers(personne));
});
repondre("retirer-dossier-icloud", ({ sender }, cle) => contextes.get(sender.id).personne.icloud.retirer(cle));
repondre("ouvrir-dossier-icloud", async ({ sender }, cle) => {
  const chemin = contextes.get(sender.id).personne.icloud.trouverLocal(cle);
  return !chemin || (await shell.openPath(chemin)) ? t("Ce dossier est introuvable dans iCloud Drive.") : "";
});
// Things (voir things.js). La page n'envoie que l'identifiant du projet : elle ne choisit ni l'adresse ouverte ni le texte transmis.
repondre("things", ({ sender }) => contextes.get(sender.id).personne.things.lire());
repondre("activer-things", ({ sender }, estActif) => contextes.get(sender.id).personne.things.activer(estActif === true));
repondre("creer-projet-things", ({ sender }, projet) => {
  const { personne } = contextes.get(sender.id);
  return personne.things.creer(listerProjetsThings(personne).find(({ cle }) => cle === projet));
});
repondre("retirer-projet-things", ({ sender }, projet) => contextes.get(sender.id).personne.things.retirer(projet));
repondre("ouvrir-projet-things", async ({ sender }, projet) => {
  const adresse = contextes.get(sender.id).personne.things.adresser(projet);
  if (!adresse) return t("Ce projet Things est introuvable.");
  try {
    await shell.openExternal(adresse);
    return "";
  } catch {
    return t("Things n'est pas installé sur cet appareil.");
  }
});
repondre("creer-integrations", ({ sender }, note, services) => creerIntegrations(contextes.get(sender.id).personne, note, services));
// GitHub (voir github.js). La page n'envoie que l'identifiant du projet, et un dossier que l'application a trouvé ou que la personne a choisi.
const trouverProjetGitHub = ({ liste }, projet) => (liste.lire().projets ?? []).filter(({ id }) => id === projet).map(({ id, nom }) => ({ cle: id, nom }))[0];
repondre("github", ({ sender }) => decrireService(contextes.get(sender.id).personne.github));
repondre("compte-github", ({ sender }) => contextes.get(sender.id).personne.github.lireCompte());
repondre("activer-github", ({ sender }, demande) => contextes.get(sender.id).personne.github.activer(demande, (dossier) => dossiersChoisis.has(dossier)));
repondre("desactiver-github", ({ sender }) => contextes.get(sender.id).personne.github.desactiver());
repondre("choisir-dossier-github", async ({ sender }) => {
  const choisi = await demanderDossier(sender, contextes.get(sender.id).personne.github.lire().dossier);
  return choisi && { ...choisi, titre: contextes.get(sender.id).personne.github.nommer(choisi.dossier) };
});
repondre("annoncer-github", ({ sender }, projet) => {
  const { personne } = contextes.get(sender.id);
  return personne.github.annoncer(trouverProjetGitHub(personne, projet));
});
repondre("creer-github", ({ sender }, projet, visibilite) => {
  const { personne } = contextes.get(sender.id);
  return personne.github.creer(trouverProjetGitHub(personne, projet), visibilite);
});
repondre("classer-note-equipe", ({ sender }, demande) => classerNoteEquipe(contextes.get(sender.id).personne, demande));
repondre("creer-note-equipe", ({ sender }, demande) => creerNoteEquipe(contextes.get(sender.id).personne, demande));
repondre("creer", ({ sender }, demande) => ajouterNote(contextes.get(sender.id).personne, demande));
repondre("projet", ({ sender }, demande) => creerProjet(...lireConnexion(sender), demande));
repondre("modifier-equipe", ({ sender }, demande) => changerEquipe(sender, demande));
repondre("modifier-role", async ({ sender }, demande) => {
  const { personne } = contextes.get(sender.id);
  const refus = await modifierRole(personne.serveur, personne.jeton, { ...demande, ...clesMembres.signerRole(personne, demande.id, demande.role) });
  if (!refus) await actualiserProjets(personne); // la prochaine décision suit celle-ci
  return refus;
});
// Espaces ajoutés dont cet appareil a des notes, corbeille comprise : une note qui n'est ni partagée ni synchronisée est inconnue du serveur.
const listerOccupes = ({ sender }) => {
  const { locales } = contextes.get(sender.id).personne;
  return [...new Set([...locales.lister(), ...locales.listerSupprimees()].map(({ nom }) => lireSorte(nom)).filter(estAjoute))];
};
repondre("modifier-reglages", (evenement, demande) => modifierReglages(...lireConnexion(evenement.sender), { ...demande, occupes: listerOccupes(evenement) }));
repondre("usages", async (evenement) => {
  const usages = await demanderUsages(...lireConnexion(evenement.sender));
  return usages?.espaces ? { ...usages, espaces: { ...Object.fromEntries(listerOccupes(evenement).map((cle) => [cle, 1])), ...usages.espaces } } : usages;
});
// Profil d'équipe (voir profil-equipe.js) : la personne choisit elle-même le fichier à écrire ou à lire.
const PROFIL = { filters: [{ name: t("Profil de groupe"), extensions: ["yaml", "yml"] }] };
repondre("exporter-profil", async ({ sender }, { nom, texte }) => {
  const { filePath } = await dialog.showSaveDialog(BrowserWindow.fromWebContents(sender), { ...PROFIL, defaultPath: join(app.getPath("documents"), `Profil - ${nom.replace(/[\\/:*?"<>|]/g, "-")}.yaml`) });
  if (!filePath) return undefined;
  try {
    writeFileSync(filePath, texte);
  } catch (erreur) {
    console.error("Profil non exporté :", erreur.message);
    return t("Le profil n'est pas exporté : ce dossier refuse l'écriture.");
  }
});
repondre("choisir-profil", async ({ sender }) => {
  const { filePaths: [chemin] } = await dialog.showOpenDialog(BrowserWindow.fromWebContents(sender), { ...PROFIL, properties: ["openFile"] });
  if (!chemin) return undefined;
  const nom = basename(chemin);
  try {
    return statSync(chemin).size > 1_000_000 ? { nom, erreur: t("Ce fichier est trop volumineux pour un profil de groupe.") } : { nom, texte: readFileSync(chemin, "utf8") };
  } catch (erreur) {
    console.error("Profil illisible :", erreur.message);
    return { nom, erreur: t("Le fichier est illisible.") };
  }
});
repondre("modifier-visibilite", ({ sender }, demande) => modifierVisibilite(...lireConnexion(sender), demande));
repondre("modifier-profil", ({ sender }, profil) => modifierProfil(...lireConnexion(sender), profil));
repondre("attribuer-valeur", ({ sender }, demande) => attribuerValeur(...lireConnexion(sender), demande));
repondre("modifier-photo", ({ sender }, demande) => modifierPhoto(...lireConnexion(sender), demande));
repondre("retirer-membre", ({ sender }, id) => retirerMembre(...lireConnexion(sender), { id }));
repondre("modifier-acces", ({ sender }, demande) => modifierAcces(...lireConnexion(sender), demande));
repondre("nommer-responsable", ({ sender }, demande) => nommerResponsable(...lireConnexion(sender), demande));
repondre("connexion", relierPage);
repondre("note", ({ sender }, chemin) => trouverNote(contextes.get(sender.id).personne, chemin));
repondre("mentions", ({ sender }, note) => trouverMentions(contextes.get(sender.id).personne, note));
repondre("commentaires", ({ sender }, note) => demanderCommentairesNote(contextes.get(sender.id).personne, note));
repondre("commentaires-copies", ({ sender }, note) => {
  const { personne } = contextes.get(sender.id);
  return joindreConservees(personne, note, estLocale(note.projet) && !trouverSuivie(personne, note) ? [] : personne.conversations.lire(note.id));
});
repondre("commenter", async ({ sender }, demande) => {
  const { personne } = contextes.get(sender.id);
  const reponse = await commenterNoteAffichee(personne, demande);
  if (!reponse.erreur) prevenirPersonne(personne, "commentaires", demande.id); // les autres fenêtres de la note, aussi sans serveur
  return reponse;
});
repondre("notifications", ({ sender }) => contextes.get(sender.id).personne.liste.lireConservee().notifications);
repondre("regler-notifications", async ({ sender }, demande) => {
  const { personne } = contextes.get(sender.id);
  return noterNotifications(personne, await demanderNotifications(personne.serveur, personne.jeton, demande));
});
repondre("versions", ({ sender }, note) => listerVersionsNote(contextes.get(sender.id).personne, note));
repondre("version", ({ sender }, demande) => lirePageVersion(contextes.get(sender.id).personne, demande));
repondre("retablir-version", ({ sender }, demande) => retablirVersionNote(contextes.get(sender.id).personne, demande));
repondre("recherche", ({ sender }, recherche) => rechercher(contextes.get(sender.id).personne, recherche));
repondre("historique", ({ sender }) => lireHistorique(sender));
ipcMain.on("parcourir", ({ sender }, sens) => parcourir(sender, sens));
repondre("adresse", ({ sender }, adresse) => ouvrirAdresse(adresse, contextes.get(sender.id).personne));
repondre("adresse-web", (_, adresse) => ouvrirAdresse(adresse));
ipcMain.on("copier", (_, texte) => clipboard.writeText(texte));
// Commandes que la page offre maintenant dans le menu de l'application.
ipcMain.on("commandes", ({ sender }, commandes) => {
  contextes.get(sender.id).commandes = commandes;
  actualiserMenu(sender);
});
// Forme du paragraphe où le clic droit est fait, et lien qui s'y trouve. La page attend cette réponse, pour que le menu ouvert ensuite la connaisse.
ipcMain.on("forme", (evenement, { forme, lien }) => {
  Object.assign(contextes.get(evenement.sender.id), { forme, lien });
  evenement.returnValue = null;
});
// Menu de l'élément où le clic droit est fait dans un texte modifiable, ou null s'il n'en a pas : menu.js l'ajoute à celui du texte.
ipcMain.on("endroit", (evenement, contenu) => {
  contextes.get(evenement.sender.id).endroit = contenu;
  evenement.returnValue = null;
});
repondre("menu", ({ sender }, contenu) => new Promise((resoudre) => { // la réponse part à la fermeture du menu
  afficherMenuPage(sender, contenu, contextes.get(sender.id), resoudre);
}));

// Fichier .md d'une note reliée à la page, désignée par son identifiant.
function trouverFichiers({ sender }, id) {
  const { fichiers } = contextes.get(sender.id).personne;
  return fichiers.estReliee(id, sender.id) ? fichiers : null;
}
repondre("ouvrir", (evenement, id, modifiable, etat) => {
  const { locales } = contextes.get(evenement.sender.id).personne;
  if (locales.lireNom(id)) locales.relever(id);
  return trouverFichiers(evenement, id).ouvrir(id, evenement.sender.id, modifiable, etat);
});
ipcMain.on("ecrire", (evenement, id, contenu, etat) => dansGroupe(contextes.get(evenement.sender.id)?.personne, () => {
  const { personne } = contextes.get(evenement.sender.id);
  const fichiers = trouverFichiers(evenement, id);
  const { locales } = personne;
  const ecrire = () => fichiers.ecrire(id, evenement.sender.id, contenu, etat);
  if (fichiers) locales.lireNom(id) ? locales.suivreSaisie(id, ecrire) : ecrire();
  if (fichiers) personne.entetes.noter(id, contenu);
  if (locales.lireNom(id)) suivreVisibles(personne);
}));
// La page qui met son texte de côté se rouvre elle-même. Les autres pages de la note se rouvrent aussi.
repondre("separer", (evenement, id, contenu) => {
  const fichiers = trouverFichiers(evenement, id);
  fichiers.separer(id, contenu);
  for (const page of fichiers.listerPages(id)) if (page !== evenement.sender.id) webContents.fromId(page)?.reload();
});

// Affiche la page d'un projet, ou celle d'une de ses notes.
const afficherPage = (page, projet, note) => page.loadFile(PROJET, { query: { id: projet, ...(note && { note }) } });

ipcMain.on("ouvrir-ailleurs", ({ sender }, { place, projet, note }) => {
  if (Object.hasOwn(PLACES, place)) ouvrirPage(sender, place, (page) => afficherPage(page, projet, note));
});
ipcMain.on("ouvrir-page", ({ sender }, { place, adresse, auFond }) => {
  const url = URL.parse(adresse, sender.getURL())?.href ?? "";
  if (Object.hasOwn(PLACES, place) && estPageApplication(url)) ouvrirPage(sender, place, (page) => page.loadURL(url), { auFond });
});

// Ouvre la fenêtre d'une personne sur la note demandée au lancement, sur ses derniers onglets, ou sur l'écran d'accueil.
async function ouvrirPersonne(personne) {
  if (!NOTE && rouvrir(personne)) return;
  const page = creerOnglet(creerFenetre(personne));
  if (NOTE) await actualiserProjets(personne); // la liste distingue la note de projet des autres
  const { projet, id, estProjet, erreur } = NOTE ? await trouverNote(personne, NOTE) : {};
  if (erreur) console.error(`Note « ${NOTE} » non ouverte au lancement :`, erreur);
  if (id) afficherPage(page, projet, estProjet ? undefined : id);
  else page.loadFile(ACCUEIL);
}

const JOUR = 24 * 60 * 60_000; // entre deux vérifications des notes supprimées depuis plus de 90 jours
const DELAI_SAUVEGARDE = 60 * 60_000; // l'archive du jour est remplacée chaque heure si une note a changé

// Montre une fenêtre de l'application, ou rouvre celles du groupe affiché si le serveur fonctionnait en arrière-plan.
let estLancee = false;
let estSansFenetre = false; // l'application s'ouvre avec la session, pour le serveur seulement
function ouvrirFenetre() {
  estSansFenetre = false;
  const fenetre = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  if (fenetre) {
    if (fenetre.isMinimized()) fenetre.restore();
    fenetre.focus();
  } else if (estLancee) for (const personne of PERSONNES.filter(({ estAffichee }) => estAffichee)) dansGroupe(personne, () => ouvrirPersonne(personne));
}
// Affiche un groupe, à partir de l'icône.
function ouvrirHeberge(cle) {
  const suivant = PERSONNES.find((personne) => personne.cle === cle);
  const affichee = PERSONNES.find(({ dossier, estAffichee }) => estAffichee && dossier === suivant.dossier);
  const fenetre = listerFenetres(affichee)[0];
  if (fenetre) afficherGroupe(lirePage(fenetre), cle);
  else {
    affichee.estAffichee = false;
    suivant.estAffichee = true;
    groupesAppareil.afficher(suivant.dossier, suivant.serveur);
  }
  ouvrirFenetre();
}
app.on("activate", (_, aFenetre) => { if (estLancee && !aFenetre) ouvrirFenetre(); }); // clic sur l'icône du Dock

// Electron doit finir de démarrer avant d'ouvrir une fenêtre.
app.whenReady().then(async () => {
  if (!app.isPackaged) app.dock?.setIcon(join(import.meta.dirname, "..", "..", "installateur", "icone.png")); // sans installation, macOS affiche l'icône d'Electron. Son nom demeure dans la barre des menus.
  if (app.isPackaged) app.setAsDefaultProtocolClient(new URL(LIEN_APPLICATION).protocol.slice(0, -1));
  estSansFenetre = arrierePlan.lire().actif && (process.argv.includes(ARGUMENT_SESSION) || app.getLoginItemSettings().wasOpenedAtLogin === true);
  suivreAlimentation();
  await groupesAppareil.preparer();
  lireArguments(process.argv);
  await Promise.all(lireDonnees(() => groupesAppareil.listerLocaux()).map(demarrerLocal));
  installerMenu(COMMANDES, raccourcis);
  suivreBarres({ surNouveau: ouvrirVide, surMenu: (fenetre, position) => Menu.getApplicationMenu().popup({ window: fenetre, ...position }), surMenuOnglet: afficherMenuOnglet, surMenuFilet: afficherMenuFilet });
  for (const [rang, profil] of PROFILS.entries()) {
    if (PERSONNES[rang]) ongletsConserves.reprendre(profil.dossier, PERSONNES[rang].cle);
    const autres = lireDonnees(() => groupesAppareil.lister(profil.dossier)).filter(({ serveur }) => !estJoint(profil, serveur));
    PERSONNES.push(...autres.map((acces) => lireDonnees(() => ouvrirPersonneGroupe(profil, acces))));
  }
  for (const profil of PROFILS) {
    const affichee = PERSONNES.find((personne) => personne.dossier === profil.dossier && personne.serveur === groupesAppareil.lireAffiche(profil.dossier)) ?? PERSONNES.find(({ dossier }) => dossier === profil.dossier);
    if (!affichee) {
      ouvrirPremiere(profil);
      continue;
    }
    affichee.estAffichee = true;
    if (!estSansFenetre) dansGroupe(affichee, () => ouvrirPersonne(affichee));
  }
  estLancee = true;
  suivreServeursLocaux();
  arrierePlan.demarrer();
  for (const personne of PERSONNES) dansGroupe(personne, () => suivrePersonne(personne));
  derniereVerification = Date.now();
  powerMonitor.on("resume", verifierAuRetour);
  app.on("browser-window-focus", verifierAuRetour);
});

// L'ordinateur sort de veille, ou la personne revient dans une fenêtre : ce qui a changé sur ses autres appareils arrive sans attendre la prochaine vérification.
const DELAI_RETOUR = 30_000; // passer d'une fenêtre à l'autre ne répète pas la demande
let derniereVerification;
function verifierAuRetour() {
  if (Date.now() - derniereVerification < DELAI_RETOUR) return;
  derniereVerification = Date.now();
  for (const personne of PERSONNES) dansGroupe(personne, () => actualiserProjets(personne));
}

// Tâches répétées d'une personne dans un groupe.
function suivrePersonne(personne) {
  if (!personne.estAffichee || estSansFenetre) actualiserProjets(personne); // les pages du groupe affiché demandent elles-mêmes leur liste
  personne.sauvegarde.sauvegarder();
  personne.copieServeur.copier();
  reglerSauvegardeServeur(personne);
  personne.locales.effacerPerimees();
  const nettoyerVersions = () => personne.locales.versions.nettoyer(personne.locales.commentaires);
  nettoyerVersions();
  personne.locales.terminerPartages();
  personne.minuteries = [
    setInterval(() => actualiserProjets(personne), DELAI_COPIES),
    setInterval(() => actualiserNotifications(personne), DELAI_NOTIFICATIONS),
    setInterval(personne.sauvegarde.sauvegarder, DELAI_SAUVEGARDE),
    setInterval(personne.copieServeur.copier, DELAI_SAUVEGARDE),
    setInterval(personne.locales.effacerPerimees, JOUR),
    setInterval(nettoyerVersions, JOUR),
  ];
}

// La fermeture de la dernière fenêtre ferme aussi l'application, sauf si le serveur fonctionne en arrière-plan. Une autre fenêtre laisse l'importation se poursuivre.
const estDerniere = (fenetre) => BrowserWindow.getAllWindows().every((autre) => autre === fenetre);
async function demanderFermeture() {
  const { response } = await dialog.showMessageBox(...[BrowserWindow.getFocusedWindow()].filter(Boolean), {
    type: "warning", title: "Portulan", message: t("Une importation est en cours."), detail: t("Si vous fermez Portulan, choisissez de nouveau le dossier de notes pour la terminer."),
    buttons: [t("Poursuivre"), t("Fermer")], defaultId: 0, cancelId: 0, noLink: true,
  });
  if (response !== 1) aRelancer = false;
  return response === 1;
}
// À la première fermeture seulement, la personne apprend que le serveur demeure actif. Retourne vrai si la fermeture doit attendre sa réponse.
let estAvisOuvert = false;
function annoncerServeurActif(fenetre) {
  if (quitte || arrierePlan.lire().avisMontre) return false;
  if (!estAvisOuvert) montrerServeurActif(fenetre);
  return true;
}
const EFFET_ICONE = process.platform === "darwin"
  ? t("Une icône dans la barre des menus indique cet état et permet de terminer l'exécution en arrière-plan.")
  : t("Une icône dans la barre d'état système indique cet état et permet de terminer l'exécution en arrière-plan.");
async function montrerServeurActif(fenetre) {
  estAvisOuvert = true;
  await dialog.showMessageBox(fenetre, {
    type: "info", title: "Portulan", message: listerHeberges().length > 1 ? t("Les serveurs des groupes demeureront actifs en arrière-plan.") : t("Le serveur du groupe demeurera actif en arrière-plan."),
    detail: EFFET_ICONE, buttons: ["OK"], noLink: true,
  });
  estAvisOuvert = false;
  arrierePlan.noterAvis();
  if (!fenetre.isDestroyed()) fenetre.close();
}
const retenirFermeture = creerRetenue({ estEnCours: () => PERSONNES.some(({ obsidian }) => obsidian.estEnCours()), demander: demanderFermeture, quitter: () => app.quit() });
function quitter(evenement) {
  if (retenirFermeture()) return void evenement.preventDefault();
  if (!quitte) PERSONNES.forEach(noterOnglets);
  quitte = true;
}
app.on("before-quit", quitter);
// Windows annonce son arrêt, puis Electron ferme aussitôt l'application de force, sans attendre « app.quit » : le texte en attente est écrit dès l'annonce. Une autre application peut encore annuler l'arrêt : rien n'est fermé ici.
app.on("browser-window-created", (_, fenetre) => {
  fenetre.on("query-session-end", () => {
    for (const page of webContents.getAllWebContents()) page.send("fin-session");
    serveursLocaux.ecrire();
  });
  fenetre.on("session-end", () => {
    miseAJour.reporter();
    app.quit();
  });
});

// Une fenêtre noire ou figée vient souvent d'un programme d'Electron qui s'est arrêté.
app.on("render-process-gone", (_, page, { reason }) => console.error("Page arrêtée :", reason));
app.on("child-process-gone", (_, { type, reason }) => { if (reason !== "clean-exit") console.error("Programme d'Electron arrêté :", type, reason); });

// Les fenêtres sont fermées : les serveurs de cet appareil écrivent leurs dernières modifications, puis l'application s'arrête.
app.on("will-quit", async (evenement) => {
  if (aRelancer) app.relaunch({ args: [...process.argv.slice(1).filter((texte) => texte !== ARGUMENT_SESSION && !texte.startsWith(LIEN_APPLICATION)), ...(lienRepris ? [lienRepris] : [])] }); // avec une fenêtre
  aRelancer = false;
  if (serveursLocaux.estVide() && activations.estVide()) return;
  evenement.preventDefault();
  await activations.annulerTout(); // une adresse en cours d'activation ne demeure pas ouverte
  await serveursLocaux.fermer();
  app.quit();
});

// Quitte l'application quand toutes les fenêtres sont fermées, y compris sur macOS, sauf si le serveur fonctionne en arrière-plan.
// Une fenêtre attend la fermeture de ses pages, ce qui interrompt « app.quit » : il est repris ici.
app.on("window-all-closed", () => { if (quitte || !arrierePlan.lire().actif) app.quit(); });
